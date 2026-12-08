import { AppError } from '../../core/errors/AppError.js';
import { withTransaction } from '../../core/db/transaction.js';
import { matchesSignature } from '../../core/security/fileSignature.js';
import { formatLocalDateTime } from '../../core/utils/dates.js';
import { emitToRoom, emitToUsers } from '../../realtime/emitter.js';
import { rooms } from '../../realtime/rooms.js';
import { assertCourseStaff } from '../academic/academic.access.js';
import { academicRepository } from '../academic/academic.repository.js';
import { filesService } from '../files/files.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { activitiesRepository } from './activities.repository.js';

export const MAX_RESOURCES = 5;

const assertStaff =(user, teacherId) => assertCourseStaff(user, teacherId, 'Solo el docente del curso puede gestionar sus actividades');

async function loadActivity(user, activityId) {
  const activity = await activitiesRepository.findForStaff(activityId);
  if (!activity) throw AppError.notFound('Actividad no encontrada');
  assertStaff(user, activity.teacherId);
  return activity;
}

function assertUnitOpen(unit) {
  if (unit.status === 'CLOSED') {
    throw AppError.unprocessable('UNIT_CLOSED', `${unit.name} está cerrada: no se pueden crear ni publicar actividades en ella`);
  }
}

/** Las hojas del cuadro de notas abiertas recargan sus columnas. */
function emitColumnsChanged(courseId, unitId, user) {
  emitToRoom(rooms.courseStaff(courseId), 'gradebook:items_changed', { courseId, unitId, updatedBy: user.id });
}

/**
 * Elimina la actividad y su columna del cuadro de notas. Con notas en la columna pide confirmarlo (force).
 * En una unidad cerrada el cuadro es de solo lectura: la columna y sus notas se conservan.
 */
async function removeWithColumn(user, activity, force) {
  const isDraft = activity.status === 'DRAFT';
  return withTransaction(async (connection, afterCommit) => {
    const repo = activitiesRepository.withConnection(connection);
    const linked = await repo.lockLinkedGradeItems(activity.id);
    const keepColumn = activity.unit.status === 'CLOSED';

    if (linked.count > 0 && keepColumn && isDraft) {
      throw AppError.unprocessable('UNIT_CLOSED', `${activity.unit.name} está cerrada: no se puede quitar su columna del cuadro de notas`);
    }
    if (linked.count > 0 && !keepColumn) {
      if (linked.filled > 0 && !force) {
        throw new AppError(
          409,
          'HAS_SCORES',
          `Su columna del cuadro de notas tiene ${linked.filled} nota(s). Confirma para eliminarla junto con sus notas.`,
          { filled: linked.filled },
        );
      }
      await repo.deleteLinkedGradeItems(activity.id);
      afterCommit(() => emitColumnsChanged(activity.course.id, activity.unit.id, user));
    }

    // Si la actividad cambió mientras tanto se deshace todo, también la columna
    const removed = isDraft ? await repo.deleteDraft(activity.id) : await repo.softDelete(activity.id);
    if (!removed) throw AppError.conflict('ACTIVITY_CHANGED', 'La actividad cambió mientras la eliminabas. Vuelve a intentarlo.');

    const audience = isDraft ? [] : [...(await repo.findStudentUserIds(activity.course.id)), ...(await repo.findGuardiansOfCourse(activity.course.id)).map((g) => g.guardianId)];
    afterCommit(() => {
      const event = { activityId: activity.id, courseId: activity.course.id };
      emitToRoom(rooms.courseStaff(activity.course.id), 'activity:removed', event);
      if (audience.length) emitToUsers([...new Set(audience)], 'activity:removed', event);
    });
  });
}

const publicActivity = ({ teacherId, ...activity }) => activity;

/**
 * Publica dentro de la transacción del llamador: crea una entrega PENDING por estudiante
 * inscrito (para la agenda y los recordatorios) y avisa a la sección después del COMMIT.
 */
async function publishInTransaction(connection, afterCommit, activity) {
  const repo = activitiesRepository.withConnection(connection);
  if (!(await repo.setStatus(activity.id, 'DRAFT', 'PUBLISHED'))) {
    throw AppError.unprocessable('INVALID_TRANSITION', 'Solo se publican actividades en borrador');
  }
  const created = await repo.createPendingSubmissions(activity.id, activity.course.id, activity.dueAt);

  const studentIds = await repo.findStudentUserIds(activity.course.id);
  const guardians = await repo.findGuardiansOfCourse(activity.course.id);
  const timezone = await academicRepository.findSchoolTimezone();
  const due = activity.dueAt ? ` · vence el ${formatLocalDateTime(activity.dueAt, timezone)}` : '';
  const base = { type: 'ACTIVITY_PUBLISHED', priority: 'NORMAL', entityType: 'activity', entityId: activity.id };

  const notifications = await notificationsService.createForUsers(connection, studentIds, {
    ...base,
    title: `Nueva actividad: ${activity.title}`.slice(0, 200),
    body: `${activity.course.subject}${due}`,
    actionUrl: `/my/activities/${activity.id}`,
    dedupeKey: `published:${activity.id}`,
  });

  // Familias: un aviso por cada hijo o hija en la sección (con su nombre y enlace a su vista)
  for (const { guardianId, studentId, studentName } of guardians) {
    notifications.push(
      ...(await notificationsService.createForUsers(connection, [guardianId], {
        ...base,
        studentId,
        title: `Nueva actividad para ${studentName}: ${activity.title}`.slice(0, 200),
        body: `${activity.course.subject}${due}`,
        actionUrl: `/my/activities/${activity.id}?student=${studentId}`,
        dedupeKey: `published:${activity.id}:${studentId}`,
      })),
    );
  }

  const guardianIds = [...new Set(guardians.map((guardian) => guardian.guardianId))];
  afterCommit(() => {
    notificationsService.publish(notifications);
    emitToUsers([...studentIds, ...guardianIds], 'activity:published', { activityId: activity.id, courseId: activity.course.id });
  });
  return created;
}

export const activitiesService = {
  async list(user, { courseId, status }) {
    // Docente: solo sus cursos. Administración: todos.
    const teacherId = user.role === 'TEACHER' ? user.id : null;
    return activitiesRepository.listForStaff({ teacherId, courseId, status });
  },

  async create(user, courseId, body, files = []) {
    const course = await academicRepository.findCourse(courseId);
    if (!course) throw AppError.notFound('Curso no encontrado');
    assertStaff(user, course.teacherId);

    const unitId = body.unitId ?? (await activitiesRepository.findActiveUnitForCourse(course.id));
    if (!unitId) throw AppError.unprocessable('NO_ACTIVE_UNIT', 'No hay una unidad activa; elige una unidad');
    const unit = await academicRepository.findUnit(unitId);
    if (!unit || unit.academicYearId !== course.academicYearId) throw AppError.notFound('Unidad no encontrada');
    assertUnitOpen(unit);

    if (body.gradeWeight !== undefined && !body.maxScore) {
      throw AppError.validation([{ field: 'maxScore', issue: 'Indica los puntos para sumarla al cuadro de notas' }]);
    }

    const invalid = files.filter((file) => !matchesSignature(file));
    if (invalid.length) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', `El contenido no coincide con su extensión: ${invalid.map((f) => f.originalname).join(', ')}`);
    }
    // Disco antes de la transacción (no es transaccional); ver nota en homework.service
    const fileIds = [];
    for (const file of files) fileIds.push(await filesService.store(user, file, 'ACTIVITY_RESOURCE'));

    const id = await withTransaction(async (connection, afterCommit) => {
      const repo = activitiesRepository.withConnection(connection);
      const activityId = await repo.insert({
        courseId: course.id,
        unitId: unit.id,
        createdBy: user.id,
        title: body.title,
        description: body.description,
        type: body.type,
        allowLate: body.allowLate,
        maxScore: body.maxScore ?? null,
        dueAt: body.dueAt ?? null,
      });
      await repo.linkResources(activityId, fileIds);
      if (body.gradeWeight !== undefined) {
        await repo.insertLinkedGradeItem({
          activityId,
          courseId: course.id,
          unitId: unit.id,
          name: body.title,
          maxScore: body.maxScore,
          weight: body.gradeWeight,
          createdBy: user.id,
        });
        // El cuadro de notas abierto muestra la columna nueva sin recargar
        afterCommit(() => emitColumnsChanged(course.id, unit.id, user));
      }

      if (body.publish) {
        const activity = await repo.findForStaff(activityId);
        await publishInTransaction(connection, afterCommit, activity);
      }
      return activityId;
    });

    return publicActivity(await activitiesRepository.findForStaff(id));
  },

  async update(user, activityId, { inGradebook, ...changes }, { force = false } = {}) {
    const activity = await loadActivity(user, activityId);

    await withTransaction(async (connection, afterCommit) => {
      const repo = activitiesRepository.withConnection(connection);
      await repo.update(activity.id, changes);
      if (changes.dueAt !== undefined && activity.status === 'PUBLISHED') await repo.rescheduleReminders(activity.id, changes.dueAt);
      if (inGradebook === undefined) return;

      const linked = await repo.lockLinkedGradeItems(activity.id);
      if (inGradebook && !linked.count) {
        if (activity.unit.status === 'CLOSED') {
          throw AppError.unprocessable('UNIT_CLOSED', `${activity.unit.name} está cerrada: no se puede agregar su columna al cuadro de notas`);
        }
        const maxScore = changes.maxScore !== undefined ? changes.maxScore : activity.maxScore;
        if (!maxScore) throw AppError.validation([{ field: 'maxScore', issue: 'Indica los puntos para sumarla al cuadro de notas' }]);
        await repo.insertLinkedGradeItem({
          activityId: activity.id,
          courseId: activity.course.id,
          unitId: activity.unit.id,
          name: changes.title ?? activity.title,
          maxScore,
          weight: Math.min(maxScore, 100),
          createdBy: user.id,
        });
        await repo.copyApprovedScores(activity.id, user.id);
        afterCommit(() => emitColumnsChanged(activity.course.id, activity.unit.id, user));
      } else if (!inGradebook && linked.count) {
        if (activity.unit.status === 'CLOSED') {
          throw AppError.unprocessable('UNIT_CLOSED', `${activity.unit.name} está cerrada: no se puede quitar su columna del cuadro de notas`);
        }
        if (linked.filled > 0 && !force) {
          throw new AppError(409, 'HAS_SCORES', `Su columna del cuadro de notas tiene ${linked.filled} nota(s). Confirma para quitarla junto con sus notas.`, {
            filled: linked.filled,
          });
        }
        await repo.deleteLinkedGradeItems(activity.id);
        afterCommit(() => emitColumnsChanged(activity.course.id, activity.unit.id, user));
      }
    });
    return publicActivity(await activitiesRepository.findForStaff(activity.id));
  },

  async listResources(user, activityId) {
    const activity = await loadActivity(user, activityId);
    return activitiesRepository.listResources(activity.id);
  },

  async addResources(user, activityId, files = []) {
    const activity = await loadActivity(user, activityId);
    if (!files.length) throw AppError.validation([{ field: 'files', issue: 'Adjunta al menos un archivo' }]);
    const current = await activitiesRepository.listResources(activity.id);
    if (current.length + files.length > MAX_RESOURCES) {
      throw AppError.validation([{ field: 'files', issue: `Una actividad admite hasta ${MAX_RESOURCES} archivos de material` }]);
    }
    const invalid = files.filter((file) => !matchesSignature(file));
    if (invalid.length) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', `El contenido no coincide con su extensión: ${invalid.map((f) => f.originalname).join(', ')}`);
    }
    const fileIds = [];
    for (const file of files) fileIds.push(await filesService.store(user, file, 'ACTIVITY_RESOURCE'));
    await activitiesRepository.linkResources(activity.id, fileIds);
    return activitiesRepository.listResources(activity.id);
  },

  async removeResource(user, activityId, fileId) {
    const activity = await loadActivity(user, activityId);
    const removed = await activitiesRepository.unlinkResource(activity.id, fileId);
    if (!removed) throw AppError.notFound('Archivo no encontrado en esta actividad');
  },

  async duplicate(user, activityId, { courseIds, dueAt, publish }) {
    const source = await loadActivity(user, activityId);
    if (courseIds.includes(source.course.id)) {
      throw AppError.validation([{ field: 'courseIds', issue: 'Elige otra sección: la actividad ya está en este curso' }]);
    }

    const targets = [];
    for (const courseId of courseIds) {
      const course = await academicRepository.findCourse(courseId);
      if (!course) throw AppError.notFound('Curso no encontrado');
      assertStaff(user, course.teacherId);
      const unitId = await activitiesRepository.findActiveUnitForCourse(course.id);
      if (!unitId) throw AppError.unprocessable('NO_ACTIVE_UNIT', `${course.name} no tiene una unidad activa`);
      const unit = await academicRepository.findUnit(unitId);
      assertUnitOpen(unit);
      targets.push({ course, unit });
    }

    const fileIds = await activitiesRepository.listResourceFileIds(source.id);
    const withColumn = source.inGradebook && source.maxScore > 0;
    const ids = await withTransaction(async (connection, afterCommit) => {
      const repo = activitiesRepository.withConnection(connection);
      const created = [];
      for (const { course, unit } of targets) {
        const id = await repo.insert({
          courseId: course.id,
          unitId: unit.id,
          createdBy: user.id,
          title: source.title,
          description: source.description,
          type: source.type,
          allowLate: source.allowLate,
          maxScore: source.maxScore,
          dueAt: dueAt !== undefined ? dueAt : source.dueAt,
        });
        await repo.linkResources(id, fileIds);
        if (withColumn) {
          await repo.insertLinkedGradeItem({
            activityId: id,
            courseId: course.id,
            unitId: unit.id,
            name: source.title,
            maxScore: source.maxScore,
            weight: Math.min(source.maxScore, 100),
            createdBy: user.id,
          });
          afterCommit(() => emitColumnsChanged(course.id, unit.id, user));
        }
        if (publish) await publishInTransaction(connection, afterCommit, await repo.findForStaff(id));
        created.push(id);
      }
      return created;
    });

    const activities = await Promise.all(ids.map((id) => activitiesRepository.findForStaff(id)));
    return activities.map(publicActivity);
  },

  async publish(user, activityId) {
    const activity = await loadActivity(user, activityId);
    assertUnitOpen(activity.unit);
    const students = await withTransaction((connection, afterCommit) => publishInTransaction(connection, afterCommit, activity));
    return { id: activity.id, status: 'PUBLISHED', students };
  },

  /** Cerrar: deja de recibir entregas y el job apaga sus recordatorios. */
  async close(user, activityId) {
    const activity = await loadActivity(user, activityId);
    if (!(await activitiesRepository.setStatus(activity.id, 'PUBLISHED', 'CLOSED'))) {
      throw AppError.unprocessable('INVALID_TRANSITION', 'Solo se cierran actividades publicadas');
    }
    return { id: activity.id, status: 'CLOSED' };
  },

  /** Reabrir: vuelve a recibir entregas y retoma los recordatorios que el job apagó al cerrarla. */
  async reopen(user, activityId) {
    const activity = await loadActivity(user, activityId);
    assertUnitOpen(activity.unit);
    await withTransaction(async (connection) => {
      const repo = activitiesRepository.withConnection(connection);
      if (!(await repo.setStatus(activity.id, 'CLOSED', 'PUBLISHED'))) {
        throw AppError.unprocessable('INVALID_TRANSITION', 'Solo se reabren actividades cerradas');
      }
      await repo.resumeReminders(activity.id);
    });
    return { id: activity.id, status: 'PUBLISHED' };
  },

  /**
   * Eliminar, en cualquier estado: un borrador se borra del todo; una publicada o cerrada deja de verse para
   * todos (borrado lógico: sus entregas quedan guardadas). Su columna del cuadro se elimina también.
   */
  async remove(user, activityId, { force = false } = {}) {
    const activity = await loadActivity(user, activityId);
    await removeWithColumn(user, activity, force);
  },
};
