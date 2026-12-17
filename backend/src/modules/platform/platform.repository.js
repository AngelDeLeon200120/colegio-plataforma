import { pool } from '../../config/database.js';

const toAdmin = (row) =>
  row && {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    status: row.status,
    tokenVersion: row.token_version,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
  };

const toSchool = (row) => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  plan: row.plan,
  status: row.status,
  timezone: row.timezone,
  logoFileId: row.logo_file_id ?? null,
  createdAt: row.created_at,
  counts: { admins: Number(row.admins), teachers: Number(row.teachers), students: Number(row.students) },
});

const ACTIVITY_TABLES = [
  'grade_score_changes',
  'grade_scores',
  'grade_imports',
  'grade_items',
  'submission_reviews',
  'submission_attempt_files',
  'submission_attempts',
  'submissions',
  'activity_files',
  'activities',
  'attendance_records',
  'conduct_followups',
  'conduct_reports',
  'meeting_invitees',
  'meetings',
  'calendar_events',
  'message_reads',
  'message_attachments',
  'messages',
  'message_threads',
  'notifications',
  'post_reactions',
  'post_comments',
  'posts',
  'staff_chat_attachments',
  'staff_chat_reads',
  'staff_chat_messages',
  'payment_allocations',
  'payments',
  'charges',
];

const SCHOOL_COLUMNS = `s.id, s.name, s.slug, s.plan, s.status, s.timezone, s.logo_file_id, s.created_at,
  (SELECT COUNT(*) FROM users u WHERE u.school_id = s.id AND u.role = 'ADMIN' AND u.deleted_at IS NULL) AS admins,
  (SELECT COUNT(*) FROM users u WHERE u.school_id = s.id AND u.role = 'TEACHER' AND u.deleted_at IS NULL) AS teachers,
  (SELECT COUNT(*) FROM students st WHERE st.school_id = s.id) AS students`;

export class PlatformRepository {
  constructor(db = pool) {
    this.db = db;
  }

  withConnection(connection) {
    return new PlatformRepository(connection);
  }

  async rows(sql, params = []) {
    const [rows] = await this.db.execute(sql, params);
    return rows;
  }

  async findAdminByEmail(email) {
    const [row] = await this.rows('SELECT * FROM platform_admins WHERE email = ?', [email]);
    return row ? { ...toAdmin(row), passwordHash: row.password_hash } : null;
  }

  async findAdmin(id) {
    const [row] = await this.rows('SELECT * FROM platform_admins WHERE id = ?', [id]);
    return toAdmin(row) ?? null;
  }

  async listAdmins() {
    return (await this.rows('SELECT * FROM platform_admins ORDER BY first_name, last_name')).map(toAdmin);
  }

  async insertAdmin({ email, passwordHash, firstName, lastName, createdBy = null }) {
    const [result] = await this.db.execute('INSERT INTO platform_admins (email, password_hash, first_name, last_name, created_by) VALUES (?, ?, ?, ?, ?)', [
      email,
      passwordHash,
      firstName,
      lastName,
      createdBy,
    ]);
    return result.insertId;
  }

  async setPassword(id, passwordHash) {
    await this.db.execute('UPDATE platform_admins SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [passwordHash, id]);
  }

  async revokeOtherSessions(adminId, keepTokenHash) {
    await this.db.execute('UPDATE platform_sessions SET revoked_at = UTC_TIMESTAMP() WHERE admin_id = ? AND token_hash <> ? AND revoked_at IS NULL', [
      adminId,
      keepTokenHash ?? '',
    ]);
  }

  async touchLastLogin(id) {
    await this.db.execute('UPDATE platform_admins SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [id]);
  }

  async insertSession({ adminId, tokenHash, expiresAt, ip, userAgent }) {
    await this.db.execute('INSERT INTO platform_sessions (admin_id, token_hash, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)', [
      adminId,
      tokenHash,
      expiresAt,
      ip,
      userAgent,
    ]);
  }

  async findSession(tokenHash) {
    const [row] = await this.rows(
      'SELECT id, admin_id, expires_at, revoked_at, expires_at > UTC_TIMESTAMP() AS alive FROM platform_sessions WHERE token_hash = ?',
      [tokenHash],
    );
    return row && { id: row.id, adminId: row.admin_id, revoked: Boolean(row.revoked_at), alive: Boolean(row.alive) };
  }

  async revokeSession(tokenHash) {
    await this.db.execute('UPDATE platform_sessions SET revoked_at = UTC_TIMESTAMP() WHERE token_hash = ? AND revoked_at IS NULL', [tokenHash]);
  }

  async listSchools() {
    return (await this.rows(`SELECT ${SCHOOL_COLUMNS} FROM schools s ORDER BY s.name`)).map(toSchool);
  }

  async findSchool(id) {
    const [row] = await this.rows(`SELECT ${SCHOOL_COLUMNS} FROM schools s WHERE s.id = ?`, [id]);
    return row ? toSchool(row) : null;
  }

  async insertSchool({ name, slug, plan, timezone }) {
    const [result] = await this.db.execute("INSERT INTO schools (name, slug, plan, timezone, status) VALUES (?, ?, ?, ?, 'ACTIVE')", [
      name,
      slug,
      plan,
      timezone,
    ]);
    return result.insertId;
  }

  async insertActiveYear(schoolId, { name, startsOn, endsOn }) {
    await this.db.execute("INSERT INTO academic_years (school_id, name, starts_on, ends_on, status) VALUES (?, ?, ?, ?, 'ACTIVE')", [
      schoolId,
      name,
      startsOn,
      endsOn,
    ]);
  }

  async updateSchool(id, { name, plan, status }) {
    const changes = Object.entries({ name, plan, status }).filter(([, value]) => value);
    if (!changes.length) return;
    await this.db.execute(`UPDATE schools SET ${changes.map(([column]) => `${column} = ?`).join(', ')} WHERE id = ?`, [
      ...changes.map(([, value]) => value),
      id,
    ]);
  }

  async setSchoolLogo(schoolId, fileId) {
    await this.db.execute(
      `UPDATE files f JOIN schools s ON s.id = f.school_id AND s.logo_file_id = f.id
          SET f.deleted_at = CURRENT_TIMESTAMP
        WHERE s.id = ? AND f.deleted_at IS NULL`,
      [schoolId],
    );
    await this.db.execute('UPDATE schools SET logo_file_id = ? WHERE id = ?', [fileId, schoolId]);
  }

  async resetSchoolSettings(schoolId) {
    const [row] = await this.rows('SELECT settings FROM schools WHERE id = ?', [schoolId]);
    const deleted = {};
    for (const table of ACTIVITY_TABLES) {
      const [result] = await this.db.execute(`DELETE FROM ${table} WHERE school_id = ?`, [schoolId]);
      if (result.affectedRows) deleted[table] = result.affectedRows;
    }
    await this.db.execute('UPDATE schools SET logo_file_id = NULL, settings = NULL WHERE id = ?', [schoolId]);
    const [files] = await this.db.execute('UPDATE files SET deleted_at = CURRENT_TIMESTAMP WHERE school_id = ? AND deleted_at IS NULL', [schoolId]);
    if (files.affectedRows) deleted.files = files.affectedRows;
    return { settings: typeof row?.settings === 'string' ? JSON.parse(row.settings) : (row?.settings ?? null), deleted };
  }

  async listSchoolAdmins(schoolId) {
    const rows = await this.rows(
      `SELECT id, email, first_name, last_name, status, last_login_at FROM users
        WHERE school_id = ? AND role = 'ADMIN' AND deleted_at IS NULL ORDER BY first_name, last_name`,
      [schoolId],
    );
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      status: row.status,
      lastLoginAt: row.last_login_at,
    }));
  }

  async audit(adminId, action, schoolId = null, details = null) {
    await this.db.execute('INSERT INTO platform_audit (admin_id, action, school_id, details) VALUES (?, ?, ?, ?)', [
      adminId,
      action,
      schoolId,
      details && JSON.stringify(details),
    ]);
  }
}

export const platformRepository = new PlatformRepository();
