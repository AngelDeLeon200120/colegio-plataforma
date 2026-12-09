import { randomInt } from 'node:crypto';
import { AppError } from '../../core/errors/AppError.js';
import { withTransaction } from '../../core/db/transaction.js';
import { formatLocalDateTime } from '../../core/utils/dates.js';
import { emitToUsers } from '../../realtime/emitter.js';
import { assertCourseStaff } from '../academic/academic.access.js';
import { academicRepository } from '../academic/academic.repository.js';
import { activitiesRepository } from '../activities/activities.repository.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { meetingsRepository } from './meetings.repository.js';

// Sin letras ni números que se confundan al dictarlos (0/O, 1/I/L)
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const randomChunk = (length) => Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

const slugPart = (text, length) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, length);

/** "MAT-3B-K7Q2X9": materia y sección para reconocerlo + parte aleatoria para que nadie lo adivine. */
function coursePrefix(course) {
  const [sectionName] = course.name.split(' · ');
  return `${slugPart(course.subject, 3) || 'CLS'}-${slugPart(sectionName, 4) || 'SEC'}`;
}

function audiencePrefix(audience, place) {
  return `${audience === 'TEACHERS' ? 'MAE' : 'ALU'}-${(place && slugPart(place, 4)) || 'TODO'}`;
}

async function generateCode(repo, prefix) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = `${prefix}-${randomChunk(6)}`;
    if (!(await repo.codeExists(code))) return code;
  }
  throw new AppError(503, 'CODE_UNAVAILABLE', 'No se pudo generar un código único. Intenta de nuevo.');
}

const STAFF = ['TEACHER', 'ADMIN'];
const canManage = (user, meeting) => user.role === 'ADMIN' || (user.role === 'TEACHER' && meeting.teacherId === user.id);

function present(user, meeting, slug) {
  const { teacherId, ...rest } = meeting;
  const endsAt = new Date(new Date(meeting.startsAt).getTime() + meeting.durationMinutes * 60_000);
  return {
    ...rest,
    endsAt: endsAt.toISOString(),
    joinUrl: meeting.provider === 'EXTERNAL' ? meeting.externalUrl : `https://meet.jit.si/${slug}-${meeting.code}`,
    canManage: canManage(user, meeting),
  };
}

async function loadCourseForStaff(user, courseId) {
  const course = await academicRepository.findCourse(courseId);
  if (!course) throw AppError.notFound('Curso no encontrado');
  assertCourseStaff(user, course.teacherId, 'Solo el docente del curso o la administración pueden programar sus reuniones');
  return course;
}

async function resolveScope(audience, gradeLevelId, sectionId) {
  if (sectionId) {
    const section = await meetingsRepository.findActiveSection(sectionId);
    if (!section || (gradeLevelId && section.grade_level_id !== gradeLevelId)) {
      throw AppError.validation([{ field: 'sectionId', issue: 'La sección no es de ese grado o no está en el ciclo actual' }]);
    }
    const grade = await meetingsRepository.findGradeLevel(section.grade_level_id);
    return { gradeLevelId: section.grade_level_id, sectionId, place: `${grade.short_name}${section.name}` };
  }
  if (!gradeLevelId) {
    if (audience === 'STUDENTS') throw AppError.validation([{ field: 'gradeLevelId', issue: 'Elige el grado' }]);
    return { gradeLevelId: null, sectionId: null, place: null };
  }
  const grade = await meetingsRepository.findGradeLevel(gradeLevelId);
  if (!grade) throw AppError.validation([{ field: 'gradeLevelId', issue: 'Grado no encontrado' }]);
  return { gradeLevelId, sectionId: null, place: grade.short_name };
}

async function resolveTeachers(teacherIds) {
  const unique = [...new Set(teacherIds)];
  const found = await meetingsRepository.findActiveTeachers(unique);
  if (found.length !== unique.length) throw AppError.validation([{ field: 'teacherIds', issue: 'Algún maestro elegido no existe o no está activo' }]);
  return found;
}

async function loadManaged(user, meetingId) {
  const meeting = await meetingsRepository.findVisible(user, meetingId);
  if (!meeting) throw AppError.notFound('Reunión no encontrada');
  if (!canManage(user, meeting)) throw AppError.forbidden('Solo el docente del curso o la administración pueden cambiar esta reunión');
  return meeting;
}

async function findRecipients(connection, meeting) {
  if (meeting.audience === 'COURSE') {
    const repo = activitiesRepository.withConnection(connection);
    return { userIds: await repo.findStudentUserIds(meeting.course.id), guardians: await repo.findGuardiansOfCourse(meeting.course.id) };
  }
  const repo = meetingsRepository.withConnection(connection);
  const scope = { gradeLevelId: meeting.gradeLevelId, sectionId: meeting.sectionId };
  if (meeting.audience === 'TEACHERS') {
    const invited = await repo.findInviteeIds(meeting.id);
    return { userIds: invited.length ? invited : await repo.findScopeTeacherIds(scope), guardians: [] };
  }
  return { userIds: await repo.findScopeStudentUserIds(scope), guardians: await repo.findScopeGuardians(scope) };
}

/** Avisa a quienes van a la reunión: la clase y sus familias, o los alumnos o maestros elegidos (y refresca las listas abiertas). */
async function notifyMeeting(connection, afterCommit, { meeting, user, kind }) {
  const { userIds: studentIds, guardians } = await findRecipients(connection, meeting);
  const timezone = await academicRepository.findSchoolTimezone();
  const when = formatLocalDateTime(meeting.startsAt, timezone);
  const verb = { created: 'Nueva reunión', updated: 'Reunión actualizada', cancelled: 'Reunión cancelada' }[kind];

  const base = {
    type: 'MEETING',
    priority: kind === 'cancelled' ? 'HIGH' : 'NORMAL',
    title: `${verb}: ${meeting.title}`.slice(0, 200),
    body: `${meeting.course.subject} · ${when} · Código ${meeting.code}`.slice(0, 1000),
    entityType: 'meeting',
    entityId: meeting.id,
    actionUrl: `/meetings?focus=${meeting.id}`,
  };
  const stamp = Date.now();
  const notifications = await notificationsService.createForUsers(
    connection,
    studentIds.filter((id) => id !== user.id),
    { ...base, dedupeKey: `meeting:${meeting.id}:${kind}:${stamp}` },
  );
  for (const { guardianId, studentId } of guardians) {
    notifications.push(
      ...(await notificationsService.createForUsers(connection, [guardianId], {
        ...base,
        studentId,
        dedupeKey: `meeting:${meeting.id}:${kind}:${studentId}:${stamp}`,
      })),
    );
  }
  const audience = [...new Set([user.id, meeting.teacherId, ...studentIds, ...guardians.map((guardian) => guardian.guardianId)])];
  afterCommit(() => {
    notificationsService.publish(notifications);
    emitToUsers(audience.filter(Boolean), 'meeting:changed', { meetingId: meeting.id, kind });
  });
}

export const meetingsService = {
  async list(user, filters) {
    const [meetings, slug] = await Promise.all([meetingsRepository.listVisible(user, filters), meetingsRepository.findSchoolSlug()]);
    return { meetings: meetings.map((meeting) => present(user, meeting, slug)), canSchedule: STAFF.includes(user.role) };
  },

  async findByCode(user, code) {
    // Mismo arreglo que la página: guiones de otros teclados y espacios no cuentan
    const clean = code.normalize('NFKC').replace(/[‐-―−﹣－]/g, '-').replace(/\s+/g, '').toUpperCase();
    const meeting = await meetingsRepository.findByCode(clean);
    if (!meeting) throw AppError.notFound('No hay ninguna reunión con ese código. Revisa que esté completo.');
    return present(user, meeting, await meetingsRepository.findSchoolSlug());
  },

  async create(user, courseId, input) {
    const course = await loadCourseForStaff(user, courseId);
    const id = await withTransaction(async (connection, afterCommit) => {
      const repo = meetingsRepository.withConnection(connection);
      const code = await generateCode(repo, coursePrefix(course));
      const meetingId = await repo.insert({ ...input, courseId: course.id, code, createdBy: user.id });
      const meeting = await repo.findVisible(user, meetingId);
      await notifyMeeting(connection, afterCommit, { meeting, user, kind: 'created' });
      return meetingId;
    });
    return present(user, await meetingsRepository.findVisible(user, id), await meetingsRepository.findSchoolSlug());
  },

  async createForAudience(user, { audience, gradeLevelId, sectionId, teacherIds, ...input }) {
    const invited = audience === 'TEACHERS' && teacherIds?.length ? await resolveTeachers(teacherIds) : [];
    const scope = invited.length ? { gradeLevelId: null, sectionId: null, place: 'ELEG' } : await resolveScope(audience, gradeLevelId ?? null, sectionId ?? null);
    const id = await withTransaction(async (connection, afterCommit) => {
      const repo = meetingsRepository.withConnection(connection);
      const code = await generateCode(repo, audiencePrefix(audience, scope.place));
      const meetingId = await repo.insert({ ...input, audience, gradeLevelId: scope.gradeLevelId, sectionId: scope.sectionId, code, createdBy: user.id });
      await repo.insertInvitees(meetingId, invited);
      const meeting = await repo.findVisible(user, meetingId);
      await notifyMeeting(connection, afterCommit, { meeting, user, kind: 'created' });
      return meetingId;
    });
    return present(user, await meetingsRepository.findVisible(user, id), await meetingsRepository.findSchoolSlug());
  },

  async update(user, meetingId, changes) {
    const current = await loadManaged(user, meetingId);
    if (current.status === 'CANCELLED') throw AppError.unprocessable('MEETING_CANCELLED', 'La reunión está cancelada');
    const provider = changes.provider ?? current.provider;
    const externalUrl = provider === 'EXTERNAL' ? (changes.externalUrl ?? current.externalUrl) : null;
    if (provider === 'EXTERNAL' && !externalUrl) {
      throw AppError.validation([{ field: 'externalUrl', issue: 'Pega el enlace de la reunión' }]);
    }

    await withTransaction(async (connection, afterCommit) => {
      const repo = meetingsRepository.withConnection(connection);
      await repo.update(meetingId, { ...changes, provider, externalUrl });
      const meeting = await repo.findVisible(user, meetingId);
      await notifyMeeting(connection, afterCommit, { meeting, user, kind: 'updated' });
    });
    return present(user, await meetingsRepository.findVisible(user, meetingId), await meetingsRepository.findSchoolSlug());
  },

  async cancel(user, meetingId) {
    const current = await loadManaged(user, meetingId);
    if (current.status === 'CANCELLED') return present(user, current, await meetingsRepository.findSchoolSlug());
    await withTransaction(async (connection, afterCommit) => {
      const repo = meetingsRepository.withConnection(connection);
      await repo.setStatus(meetingId, 'CANCELLED');
      await notifyMeeting(connection, afterCommit, { meeting: { ...current, status: 'CANCELLED' }, user, kind: 'cancelled' });
    });
    return present(user, await meetingsRepository.findVisible(user, meetingId), await meetingsRepository.findSchoolSlug());
  },
};
