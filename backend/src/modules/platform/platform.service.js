import { withTransaction } from '../../core/db/transaction.js';
import { AppError } from '../../core/errors/AppError.js';
import { runWithTenant } from '../../core/middleware/tenantContext.js';
import { forgetSchoolPlan } from '../../core/plan.js';
import { generateTemporaryPassword, hashPassword } from '../../core/security/password.js';
import { matchesSignature } from '../../core/security/fileSignature.js';
import { createAccount } from '../admin/users.service.js';
import { adminUsersRepository } from '../admin/users.repository.js';
import { adminUsersService } from '../admin/users.service.js';
import { filesService } from '../files/files.service.js';
import { platformAuth } from './platform.auth.js';
import { platformRepository } from './platform.repository.js';

const asPlatform = (schoolId, work) => runWithTenant({ schoolId, userId: null, role: 'PLATFORM' }, work);

async function loadSchool(id) {
  const school = await platformRepository.findSchool(id);
  if (!school) throw AppError.notFound('Colegio no encontrado');
  return school;
}

export const platformService = {
  listSchools: () => platformRepository.listSchools(),

  async createSchool(actor, { name, slug, plan, timezone, year, admin }) {
    const { schoolId, temporaryPassword } = await withTransaction(async (connection) => {
      const repo = platformRepository.withConnection(connection);
      let id;
      try {
        id = await repo.insertSchool({ name, slug, plan, timezone });
      } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') throw AppError.conflict('SLUG_TAKEN', `Ya existe un colegio con el código "${slug}"`);
        throw err;
      }
      await repo.insertActiveYear(id, year);
      const account = await asPlatform(id, () => createAccount({ role: 'ADMIN', ...admin }, adminUsersRepository.withConnection(connection)));
      await repo.audit(actor.id, 'SCHOOL_CREATED', id, { slug, plan, adminEmail: admin.email });
      return { schoolId: id, temporaryPassword: account.temporaryPassword };
    });
    return { school: await platformRepository.findSchool(schoolId), admin: { email: admin.email, temporaryPassword } };
  },

  async updateSchool(actor, id, changes) {
    const school = await loadSchool(id);
    await platformRepository.updateSchool(id, changes);
    forgetSchoolPlan(id);
    const details = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, { from: school[key], to: value }]));
    await platformRepository.audit(actor.id, 'SCHOOL_UPDATED', id, details);
    return platformRepository.findSchool(id);
  },

  async setSchoolLogo(actor, id, file) {
    if (!file) throw AppError.unprocessable('LOGO_REQUIRED', 'Selecciona una imagen');
    if (!matchesSignature(file)) throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'La imagen no es válida. Usa PNG, JPG o WEBP.');
    await loadSchool(id);
    const [owner] = await platformRepository.listSchoolAdmins(id);
    if (!owner) throw AppError.unprocessable('NO_SCHOOL_ADMIN', 'El colegio no tiene administrador');
    const fileId = await asPlatform(id, () => filesService.store({ id: owner.id, schoolId: id }, file, 'SCHOOL_LOGO'));
    await platformRepository.setSchoolLogo(id, fileId);
    await platformRepository.audit(actor.id, 'SCHOOL_LOGO_SET', id, { fileId, name: file.originalname.slice(0, 120), size: file.size });
    return { logoFileId: fileId };
  },

  async removeSchoolLogo(actor, id) {
    const school = await loadSchool(id);
    if (!school.logoFileId) return { logoFileId: null };
    await platformRepository.setSchoolLogo(id, null);
    await platformRepository.audit(actor.id, 'SCHOOL_LOGO_REMOVED', id, { fileId: school.logoFileId });
    return { logoFileId: null };
  },

  async resetSchoolSettings(actor, id, password) {
    const school = await loadSchool(id);
    await platformAuth.confirmPassword(actor, password);
    const { settings, deleted } = await withTransaction((connection) => platformRepository.withConnection(connection).resetSchoolSettings(id));
    await platformRepository.audit(actor.id, 'SCHOOL_RESET', id, { logoFileId: school.logoFileId, settings, deleted });
    return platformRepository.findSchool(id);
  },

  async openSchoolLogo(id) {
    const school = await loadSchool(id);
    if (!school.logoFileId) throw AppError.notFound('El colegio no tiene logo');
    return filesService.openStored(id, school.logoFileId);
  },

  async listSchoolAdmins(id) {
    await loadSchool(id);
    return platformRepository.listSchoolAdmins(id);
  },

  async resetSchoolAdmin(actor, id, userId) {
    await loadSchool(id);
    const admins = await platformRepository.listSchoolAdmins(id);
    const admin = admins.find((item) => item.id === userId);
    if (!admin) throw AppError.notFound('Administrador no encontrado en este colegio');
    const result = await asPlatform(id, () => adminUsersService.resetPassword(userId));
    await platformRepository.audit(actor.id, 'SCHOOL_ADMIN_RESET', id, { userId, email: admin.email });
    return { email: admin.email, temporaryPassword: result.temporaryPassword };
  },

  listAdmins: () => platformRepository.listAdmins(),

  async createAdmin(actor, { firstName, lastName, email }) {
    const temporaryPassword = generateTemporaryPassword(12);
    let id;
    try {
      id = await platformRepository.insertAdmin({ email, firstName, lastName, passwordHash: await hashPassword(temporaryPassword), createdBy: actor.id });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw AppError.conflict('EMAIL_TAKEN', 'Ya existe un super admin con ese correo');
      throw err;
    }
    await platformRepository.audit(actor.id, 'PLATFORM_ADMIN_CREATED', null, { email });
    return { admin: await platformRepository.findAdmin(id), temporaryPassword };
  },

  async resetAdmin(actor, id) {
    if (id === actor.id) throw AppError.unprocessable('OWN_ACCOUNT', 'Para tu propia cuenta usa "Mi contraseña"');
    const admin = await platformRepository.findAdmin(id);
    if (!admin) throw AppError.notFound('Super admin no encontrado');
    const temporaryPassword = generateTemporaryPassword(12);
    await platformRepository.setPassword(id, await hashPassword(temporaryPassword));
    await platformRepository.revokeOtherSessions(id, null);
    await platformRepository.audit(actor.id, 'PLATFORM_ADMIN_RESET', null, { adminId: id, email: admin.email });
    return { admin, temporaryPassword };
  },
};
