import { AppError } from '../../core/errors/AppError.js';
import { withTransaction } from '../../core/db/transaction.js';
import { matchesSignature } from '../../core/security/fileSignature.js';
import { emitToUsers } from '../../realtime/emitter.js';
import { filesService } from '../files/files.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { messagesRepository } from './messages.repository.js';

const STAFF_ROLES = ['TEACHER', 'ADMIN'];

export const TOPIC_LABELS = { TAREAS: 'Tareas', AUSENCIA: 'Ausencia' };
export const REASON_LABELS = {
  LLEGA_TARDE: 'Llega tarde',
  SIN_UNIFORME: 'No llegó con uniforme',
  VACACIONES: 'Está de vacaciones',
  FALLECIMIENTO: 'Fallecimiento',
  ENFERMEDAD: 'Enfermo',
};

const topicLabel = (thread) => (thread.reason ? `${TOPIC_LABELS.AUSENCIA} · ${REASON_LABELS[thread.reason]}` : TOPIC_LABELS[thread.topic]);

// Los avisos a toda una sección son del personal: las familias los leen pero no responden en grupo
const canReply = (user, thread) => thread.scope === 'STUDENT' || STAFF_ROLES.includes(user.role);

/**
 * Avisa a todos los que ven el hilo (menos a quien escribió) dentro de la transacción,
 * y después del COMMIT publica las notificaciones y refresca las bandejas abiertas.
 */
async function staffAudience(repo, thread) {
  if (thread.audience === 'ADMIN') return repo.findAdminIds();
  if (thread.audience === 'TEACHER') return [...new Set([thread.recipientId, ...(await repo.findAdminIds())])];
  return repo.findStaffUserIds(thread.sectionId);
}

async function storeAttachments(user, files) {
  const invalid = files.filter((file) => !matchesSignature(file));
  if (invalid.length) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', `El contenido no coincide con su extensión: ${invalid.map((file) => file.originalname).join(', ')}`);
  }
  const fileIds = [];
  for (const file of files) fileIds.push(await filesService.store(user, file, 'MESSAGE'));
  return fileIds;
}

const previewOf = (body, fileCount) => body || (fileCount === 1 ? 'Envió un archivo' : `Envió ${fileCount} archivos`);

async function notifyMessage(connection, afterCommit, { thread, messageId, author, body }) {
  const repo = messagesRepository.withConnection(connection);
  const staffIds = await staffAudience(repo, thread);
  const families = await repo.findFamilyRecipients({ studentId: thread.studentId, sectionId: thread.sectionId });

  const base = {
    type: 'MESSAGE',
    priority: thread.reason === 'FALLECIMIENTO' ? 'HIGH' : 'NORMAL',
    title: `${topicLabel(thread)}: ${thread.subject}`.slice(0, 200),
    body: `${author.firstName}: ${body}`.slice(0, 1000),
    entityType: 'message_thread',
    entityId: thread.id,
    actionUrl: `/messages/${thread.id}`,
    dedupeKey: `message:${messageId}`,
  };

  const notifications = await notificationsService.createForUsers(
    connection,
    staffIds.filter((id) => id !== author.id),
    base,
  );
  for (const { userId, studentId, kind } of families) {
    if (userId === author.id) continue;
    notifications.push(...(await notificationsService.createForUsers(connection, [userId], kind === 'PARENT' ? { ...base, studentId } : base)));
  }

  const audience = [...new Set([author.id, ...staffIds, ...families.map((family) => family.userId)])];
  afterCommit(() => {
    notificationsService.publish(notifications);
    emitToUsers(audience, 'message:new', { threadId: thread.id, messageId });
  });
}

async function loadThread(user, threadId) {
  const thread = await messagesRepository.findVisibleThread(user, threadId);
  if (!thread) throw AppError.notFound('Conversación no encontrada');
  return thread;
}

export const messagesService = {
  async list(user, filters) {
    const [threads, unreadCount] = await Promise.all([messagesRepository.listThreads(user, filters), messagesRepository.countUnreadThreads(user)]);
    return { threads, unreadCount };
  },

  async unreadCount(user) {
    return { count: await messagesRepository.countUnreadThreads(user) };
  },

  async get(user, threadId) {
    const thread = await loadThread(user, threadId);
    const list = await messagesRepository.listMessages(thread.id);
    const attachments = await messagesRepository.listAttachments(list.map((message) => message.id));
    const messages = list.map((message) => ({ ...message, attachments: attachments[message.id] ?? [] }));
    await messagesRepository.markRead(thread.id, user.id);
    emitToUsers([user.id], 'message:read', { threadId: thread.id });
    return { thread: { ...thread, canReply: canReply(user, thread) }, messages };
  },

  /** A quién puede escribir esta persona: secciones y estudiantes (personal) o sus estudiantes (familia y estudiante). */
  async recipients(user) {
    if (STAFF_ROLES.includes(user.role)) {
      const sectionIds = user.role === 'TEACHER' ? await messagesRepository.findTeacherSectionIds(user.id) : null;
      const sections = await messagesRepository.listActiveSections(sectionIds);
      const students = await messagesRepository.listStudentsInSections(sections.map((section) => section.id));
      return { canMessageSection: true, sections, students };
    }
    const students = await messagesRepository.listOwnStudents(user);
    const teachers = await messagesRepository.listSectionTeachers([...new Set(students.map((student) => student.sectionId))]);
    return {
      canMessageSection: false,
      sections: [],
      students: students.map((student) => ({
        ...student,
        teachers: teachers.filter((teacher) => teacher.sectionId === student.sectionId).map(({ sectionId, ...teacher }) => teacher),
      })),
    };
  },

  async create(user, data, files = []) {
    let sectionId;
    let studentId = null;
    let audience = 'SECTION_STAFF';
    let recipientId = null;
    if (!data.body && !files.length) throw AppError.validation([{ field: 'body', issue: 'Escribe el mensaje' }]);

    if (data.scope === 'STUDENT') {
      const student = await messagesRepository.findStudentForUser(user, data.studentId);
      if (!student) throw AppError.notFound('Estudiante no encontrado o sin inscripción activa');
      studentId = student.id;
      sectionId = student.sectionId;
      if (!STAFF_ROLES.includes(user.role)) {
        if (!data.to) throw AppError.validation([{ field: 'to', issue: 'Elige a quién le escribes' }]);
        audience = data.to;
        if (data.to === 'TEACHER') {
          const teachers = await messagesRepository.listSectionTeachers([sectionId]);
          if (!teachers.some((teacher) => teacher.id === data.teacherId)) throw AppError.notFound('Ese maestro no le da clase a este estudiante');
          recipientId = data.teacherId;
        }
      }
    } else {
      if (!STAFF_ROLES.includes(user.role)) throw AppError.forbidden('Solo el personal del colegio envía avisos a toda una sección');
      const allowed = user.role === 'TEACHER' ? await messagesRepository.findTeacherSectionIds(user.id) : null;
      const [section] = await messagesRepository.listActiveSections([data.sectionId]);
      if (!section || (allowed && !allowed.includes(section.id))) throw AppError.notFound('Sección no encontrada');
      sectionId = section.id;
    }

    const author = await messagesRepository.findAuthor(user.id);
    const fileIds = await storeAttachments(user, files);
    const threadId = await withTransaction(async (connection, afterCommit) => {
      const repo = messagesRepository.withConnection(connection);
      const id = await repo.createThread({ ...data, studentId, sectionId, audience, recipientId, createdBy: user.id });
      const messageId = await repo.insertMessage(id, user.id, data.body);
      await repo.insertAttachments(messageId, fileIds);
      await repo.markRead(id, user.id);
      const thread = { id, scope: data.scope, topic: data.topic, reason: data.reason, subject: data.subject, studentId, sectionId, audience, recipientId };
      await notifyMessage(connection, afterCommit, { thread, messageId, author, body: previewOf(data.body, fileIds.length) });
      return id;
    });
    return messagesService.get(user, threadId);
  },

  async reply(user, threadId, body, files = []) {
    const thread = await loadThread(user, threadId);
    if (!canReply(user, thread)) throw AppError.forbidden('Este aviso es para toda la sección: escribe un mensaje nuevo sobre tu estudiante');
    if (!body && !files.length) throw AppError.validation([{ field: 'body', issue: 'Escribe un mensaje o adjunta un archivo' }]);

    const author = await messagesRepository.findAuthor(user.id);
    const fileIds = await storeAttachments(user, files);
    const messageId = await withTransaction(async (connection, afterCommit) => {
      const repo = messagesRepository.withConnection(connection);
      const id = await repo.insertMessage(thread.id, user.id, body);
      await repo.insertAttachments(id, fileIds);
      await repo.markRead(thread.id, user.id);
      await notifyMessage(connection, afterCommit, {
        thread: { ...thread, studentId: thread.student?.id ?? null, sectionId: thread.section.id, recipientId: thread.recipient?.id ?? null },
        messageId: id,
        author,
        body: previewOf(body, fileIds.length),
      });
      return id;
    });
    const attachments = await messagesRepository.listAttachments([messageId]);
    return {
      id: messageId,
      body,
      createdAt: new Date().toISOString(),
      author: { id: user.id, ...author, role: user.role },
      attachments: attachments[messageId] ?? [],
    };
  },
};
