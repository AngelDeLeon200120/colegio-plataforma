import { BaseRepository } from '../../core/db/BaseRepository.js';
import { courseVisibility } from '../academic/academic.visibility.js';

const MEETING_COLUMNS = `
  m.id, m.audience, m.course_id, m.grade_level_id AS scope_grade_id, m.section_id AS scope_section_id,
  m.title, m.description, m.starts_at, m.duration_minutes, m.code, m.provider, m.external_url, m.status, m.created_at,
  c.teacher_id, sec.id AS section_id, sub.name AS subject_name, sub.color AS subject_color,
  gl.short_name AS grade_name, sec.name AS section_name, t.first_name AS teacher_first_name, t.last_name AS teacher_last_name,
  o.first_name AS organizer_first_name, o.last_name AS organizer_last_name,
  (SELECT COUNT(*) FROM meeting_invitees mi WHERE mi.school_id = m.school_id AND mi.meeting_id = m.id) AS invitee_count`;

const MEETING_JOINS = `
  FROM meetings m
  LEFT JOIN courses c       ON c.school_id = m.school_id AND c.id = m.course_id
  LEFT JOIN subjects sub    ON sub.school_id = c.school_id AND sub.id = c.subject_id
  LEFT JOIN sections sec    ON sec.school_id = m.school_id AND sec.id = COALESCE(c.section_id, m.section_id)
  LEFT JOIN grade_levels gl ON gl.school_id = m.school_id AND gl.id = COALESCE(sec.grade_level_id, m.grade_level_id)
  LEFT JOIN users t         ON t.school_id = c.school_id AND t.id = c.teacher_id
  JOIN users o              ON o.school_id = m.school_id AND o.id = m.created_by`;

const ACTIVE_YEAR = `(SELECT ay.id FROM academic_years ay WHERE ay.school_id = vs.school_id AND ay.status = 'ACTIVE')`;

const MEETING_SCOPE = `(vs.id = m.section_id OR (m.section_id IS NULL AND vs.grade_level_id = m.grade_level_id AND vs.academic_year_id = ${ACTIVE_YEAR}))`;

function scopeFilter({ gradeLevelId, sectionId }) {
  if (sectionId) return { sql: 'vs.id = ?', params: [sectionId] };
  return { sql: `vs.grade_level_id = ? AND vs.academic_year_id = ${ACTIVE_YEAR}`, params: [gradeLevelId] };
}

function meetingVisibility(user) {
  if (user.role === 'ADMIN') return { sql: 'TRUE', params: [] };
  const course = courseVisibility(user);
  if (user.role === 'TEACHER') {
    return {
      sql: `((m.audience = 'COURSE' AND ${course.sql})
          OR (m.audience = 'TEACHERS' AND (
                EXISTS (SELECT 1 FROM meeting_invitees mi WHERE mi.school_id = m.school_id AND mi.meeting_id = m.id AND mi.user_id = ?)
                OR (NOT EXISTS (SELECT 1 FROM meeting_invitees mi WHERE mi.school_id = m.school_id AND mi.meeting_id = m.id)
                    AND (m.grade_level_id IS NULL OR EXISTS (
                      SELECT 1 FROM sections vs
                       WHERE vs.school_id = m.school_id AND ${MEETING_SCOPE}
                         AND (vs.homeroom_teacher_id = ?
                              OR EXISTS (SELECT 1 FROM courses vc WHERE vc.school_id = vs.school_id AND vc.section_id = vs.id AND vc.teacher_id = ? AND vc.is_active = 1))))))))`,
      params: [...course.params, user.id, user.id, user.id],
    };
  }
  return {
    sql: `((m.audience = 'COURSE' AND ${course.sql})
        OR (m.audience = 'STUDENTS' AND EXISTS (
              SELECT 1 FROM sections vs
                JOIN enrollments e ON e.school_id = vs.school_id AND e.section_id = vs.id AND e.status = 'ACTIVE'
                JOIN students st   ON st.school_id = e.school_id AND st.id = e.student_id
               WHERE vs.school_id = m.school_id AND ${MEETING_SCOPE}
                 AND (st.user_id = ? OR EXISTS (SELECT 1 FROM guardian_students gs
                                                 WHERE gs.school_id = st.school_id AND gs.student_id = st.id AND gs.guardian_id = ?)))))`,
    params: [...course.params, user.id, user.id],
  };
}

function audienceName(row) {
  const place = row.section_name ? `${row.grade_name} ${row.section_name}` : row.grade_name ? `${row.grade_name} · todas las secciones` : null;
  if (row.audience === 'STUDENTS') return `Alumnos de ${place}`;
  const invited = Number(row.invitee_count);
  if (invited) return invited === 1 ? '1 maestro invitado' : `${invited} maestros invitados`;
  return place ? `Maestros de ${place}` : 'Todos los maestros';
}

const toMeeting = (row) => {
  const organizer = `${row.organizer_first_name} ${row.organizer_last_name}`;
  const general = row.audience !== 'COURSE';
  const name = general ? audienceName(row) : `${row.grade_name} ${row.section_name} · ${row.subject_name}`;
  return {
    id: row.id,
    audience: row.audience,
    gradeLevelId: row.scope_grade_id,
    sectionId: row.scope_section_id,
    title: row.title,
    description: row.description,
    startsAt: row.starts_at,
    durationMinutes: row.duration_minutes,
    code: row.code,
    provider: row.provider,
    externalUrl: row.external_url,
    status: row.status,
    createdAt: row.created_at,
    teacherId: row.teacher_id,
    organizer,
    inviteeCount: Number(row.invitee_count),
    course: {
      id: row.course_id,
      name,
      subject: general ? name : row.subject_name,
      color: general ? null : row.subject_color,
      sectionId: row.section_id,
      teacher: general ? organizer : `${row.teacher_first_name} ${row.teacher_last_name}`,
    },
  };
};

class MeetingsRepository extends BaseRepository {
  // `schools` es la tabla del tenant (su id ES el school_id): no pasa por el guard de query()
  async findSchoolSlug() {
    const [rows] = await this.db.execute('SELECT slug FROM schools WHERE id = ?', [this.schoolId]);
    return rows[0]?.slug ?? 'colegio';
  }

  /** Reuniones visibles para la persona, filtradas por curso y por rango de fechas (UTC). */
  async listVisible(user, { courseId, from, to, includeCancelled = true }) {
    const visible = meetingVisibility(user);
    const filters = [];
    const params = [];
    if (courseId) {
      filters.push('AND m.course_id = ?');
      params.push(courseId);
    }
    if (from) {
      filters.push('AND DATE_ADD(m.starts_at, INTERVAL m.duration_minutes MINUTE) >= ?');
      params.push(from);
    }
    if (to) {
      filters.push('AND m.starts_at < ?');
      params.push(to);
    }
    if (!includeCancelled) filters.push("AND m.status = 'SCHEDULED'");

    const rows = await this.query(
      `SELECT ${MEETING_COLUMNS} ${MEETING_JOINS}
        WHERE m.school_id = ? AND (m.course_id IS NULL OR c.is_active = 1) AND ${visible.sql} ${filters.join(' ')}
        ORDER BY m.starts_at, m.id
        LIMIT 500`,
      [this.schoolId, ...visible.params, ...params],
    );
    return rows.map(toMeeting);
  }

  async findVisible(user, meetingId) {
    const visible = meetingVisibility(user);
    const row = await this.one(`SELECT ${MEETING_COLUMNS} ${MEETING_JOINS} WHERE m.school_id = ? AND m.id = ? AND ${visible.sql}`, [
      this.schoolId,
      meetingId,
      ...visible.params,
    ]);
    return row && toMeeting(row);
  }

  /**
   * Por código, en todo el colegio: quien tiene el código puede unirse aunque no sea de sus clases
   * (otro docente, un invitado de la comunidad escolar). Nunca cruza a otro colegio.
   */
  async findByCode(code) {
    const row = await this.one(`SELECT ${MEETING_COLUMNS} ${MEETING_JOINS} WHERE m.school_id = ? AND m.code = ?`, [this.schoolId, code]);
    return row && toMeeting(row);
  }

  async codeExists(code) {
    return Boolean(await this.one('SELECT 1 AS found FROM meetings WHERE school_id = ? AND code = ?', [this.schoolId, code]));
  }

  async findGradeLevel(gradeLevelId) {
    return this.one('SELECT id, short_name FROM grade_levels WHERE school_id = ? AND id = ?', [this.schoolId, gradeLevelId]);
  }

  async findActiveSection(sectionId) {
    return this.one(
      `SELECT sec.id, sec.grade_level_id, sec.name
         FROM sections sec
         JOIN academic_years ay ON ay.school_id = sec.school_id AND ay.id = sec.academic_year_id AND ay.status = 'ACTIVE'
        WHERE sec.school_id = ? AND sec.id = ?`,
      [this.schoolId, sectionId],
    );
  }

  async findScopeStudentUserIds(scope) {
    const filter = scopeFilter(scope);
    const rows = await this.query(
      `SELECT DISTINCT st.user_id
         FROM sections vs
         JOIN enrollments e ON e.school_id = vs.school_id AND e.section_id = vs.id AND e.status = 'ACTIVE'
         JOIN students st   ON st.school_id = e.school_id AND st.id = e.student_id AND st.user_id IS NOT NULL
        WHERE vs.school_id = ? AND ${filter.sql}`,
      [this.schoolId, ...filter.params],
    );
    return rows.map((row) => row.user_id);
  }

  /** Familiares (con avisos activados) de los alumnos del grado o la sección. */
  async findScopeGuardians(scope) {
    const filter = scopeFilter(scope);
    const rows = await this.query(
      `SELECT DISTINCT gs.guardian_id, st.id AS student_id
         FROM sections vs
         JOIN enrollments e        ON e.school_id = vs.school_id AND e.section_id = vs.id AND e.status = 'ACTIVE'
         JOIN students st          ON st.school_id = e.school_id AND st.id = e.student_id
         JOIN guardian_students gs ON gs.school_id = st.school_id AND gs.student_id = st.id AND gs.receives_notifications = 1
        WHERE vs.school_id = ? AND ${filter.sql}`,
      [this.schoolId, ...filter.params],
    );
    return rows.map((row) => ({ guardianId: row.guardian_id, studentId: row.student_id }));
  }

  /** Maestros que dan clase o son guías en el grado o la sección; sin grado, todos los maestros activos. */
  async findScopeTeacherIds(scope) {
    if (!scope.gradeLevelId) {
      const rows = await this.query(`SELECT id FROM users WHERE school_id = ? AND role = 'TEACHER' AND status = 'ACTIVE' AND deleted_at IS NULL`, [
        this.schoolId,
      ]);
      return rows.map((row) => row.id);
    }
    const filter = scopeFilter(scope);
    const rows = await this.query(
      `SELECT DISTINCT u.id
         FROM sections vs
         JOIN users u ON u.school_id = vs.school_id AND u.role = 'TEACHER' AND u.status = 'ACTIVE' AND u.deleted_at IS NULL
        WHERE vs.school_id = ? AND ${filter.sql}
          AND (vs.homeroom_teacher_id = u.id
               OR EXISTS (SELECT 1 FROM courses vc WHERE vc.school_id = vs.school_id AND vc.section_id = vs.id AND vc.teacher_id = u.id AND vc.is_active = 1))`,
      [this.schoolId, ...filter.params],
    );
    return rows.map((row) => row.id);
  }

  async findActiveTeachers(userIds) {
    const rows = await this.query(
      `SELECT id FROM users WHERE school_id = ? AND role = 'TEACHER' AND status = 'ACTIVE' AND deleted_at IS NULL AND id IN (${userIds.map(() => '?').join(', ')})`,
      [this.schoolId, ...userIds],
    );
    return rows.map((row) => row.id);
  }

  async findInviteeIds(meetingId) {
    const rows = await this.query('SELECT user_id FROM meeting_invitees WHERE school_id = ? AND meeting_id = ?', [this.schoolId, meetingId]);
    return rows.map((row) => row.user_id);
  }

  async insertInvitees(meetingId, userIds) {
    if (!userIds.length) return;
    await this.query(`INSERT INTO meeting_invitees (school_id, meeting_id, user_id) VALUES ${userIds.map(() => '(?, ?, ?)').join(', ')}`, userIds.flatMap((userId) => [this.schoolId, meetingId, userId]));
  }

  async insert(meeting) {
    const result = await this.query(
      `INSERT INTO meetings (school_id, audience, course_id, grade_level_id, section_id, title, description, starts_at, duration_minutes, code, provider, external_url, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        this.schoolId,
        meeting.audience ?? 'COURSE',
        meeting.courseId ?? null,
        meeting.gradeLevelId ?? null,
        meeting.sectionId ?? null,
        meeting.title,
        meeting.description ?? null,
        meeting.startsAt,
        meeting.durationMinutes,
        meeting.code,
        meeting.provider,
        meeting.provider === 'EXTERNAL' ? meeting.externalUrl : null,
        meeting.createdBy,
      ],
    );
    return result.insertId;
  }

  async update(meetingId, fields) {
    const columns = { title: 'title', description: 'description', startsAt: 'starts_at', durationMinutes: 'duration_minutes', provider: 'provider', externalUrl: 'external_url' };
    const entries = Object.entries(fields).filter(([key, value]) => columns[key] && value !== undefined);
    if (!entries.length) return;
    await this.query(`UPDATE meetings SET ${entries.map(([key]) => `${columns[key]} = ?`).join(', ')} WHERE school_id = ? AND id = ?`, [
      ...entries.map(([, value]) => value),
      this.schoolId,
      meetingId,
    ]);
  }

  async setStatus(meetingId, status) {
    await this.query('UPDATE meetings SET status = ? WHERE school_id = ? AND id = ?', [status, this.schoolId, meetingId]);
  }
}

export const meetingsRepository = new MeetingsRepository();
