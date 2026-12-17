import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../../core/errors/AppError.js';
import { getDummyHash, hashPassword, verifyPassword } from '../../core/security/password.js';
import { platformRepository } from './platform.repository.js';

export const PLATFORM_AUDIENCE = 'platform';
export const PLATFORM_COOKIE = 'prt';
const SESSION_HOURS = 12;

export const platformCookieOptions = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: 'strict',
  path: '/api/v1/platform/auth',
};

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

const toSessionAdmin = (admin) => ({ id: admin.id, email: admin.email, firstName: admin.firstName, lastName: admin.lastName });

function signToken(admin) {
  return jwt.sign({ tv: admin.tokenVersion }, env.JWT_ACCESS_SECRET, {
    subject: String(admin.id),
    audience: PLATFORM_AUDIENCE,
    expiresIn: env.JWT_ACCESS_TTL,
    algorithm: 'HS256',
  });
}

async function openSession(admin, meta) {
  const refreshToken = randomBytes(48).toString('base64url');
  await platformRepository.insertSession({
    adminId: admin.id,
    tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + SESSION_HOURS * 3_600_000),
    ip: meta.ip ?? null,
    userAgent: meta.userAgent?.slice(0, 255) ?? null,
  });
  return { refreshToken, maxAge: SESSION_HOURS * 3_600_000, session: { accessToken: signToken(admin), admin: toSessionAdmin(admin) } };
}

export const platformAuth = {
  async login({ email, password }, meta) {
    const admin = await platformRepository.findAdminByEmail(email);
    const valid = await verifyPassword(password, admin?.passwordHash ?? (await getDummyHash()));
    if (!admin || !valid) throw AppError.unauthorized('INVALID_CREDENTIALS', 'Correo o contraseña incorrectos');
    if (admin.status !== 'ACTIVE') throw new AppError(403, 'ACCOUNT_DISABLED', 'Tu cuenta de la plataforma no está activa');
    await platformRepository.touchLastLogin(admin.id);
    return openSession(admin, meta);
  },

  async refresh(refreshToken) {
    if (!refreshToken) throw AppError.unauthorized('REFRESH_MISSING', 'No hay una sesión iniciada');
    const stored = await platformRepository.findSession(sha256(refreshToken));
    if (!stored || stored.revoked || !stored.alive) throw AppError.unauthorized('SESSION_REVOKED', 'La sesión terminó. Inicia sesión de nuevo.');
    const admin = await platformRepository.findAdmin(stored.adminId);
    if (!admin || admin.status !== 'ACTIVE') {
      await platformRepository.revokeSession(sha256(refreshToken));
      throw AppError.unauthorized('SESSION_REVOKED', 'Tu sesión ya no es válida.');
    }
    return { accessToken: signToken(admin), admin: toSessionAdmin(admin) };
  },

  async changePassword(admin, refreshToken, { currentPassword, newPassword }) {
    const stored = await platformRepository.findAdminByEmail(admin.email);
    if (!stored || !(await verifyPassword(currentPassword, stored.passwordHash))) {
      throw AppError.unprocessable('WRONG_PASSWORD', 'La contraseña actual no es correcta', [{ field: 'currentPassword', issue: 'Incorrecta' }]);
    }
    await platformRepository.setPassword(admin.id, await hashPassword(newPassword));
    await platformRepository.revokeOtherSessions(admin.id, refreshToken ? sha256(refreshToken) : null);
    await platformRepository.audit(admin.id, 'PLATFORM_PASSWORD_CHANGED');
    return { accessToken: signToken(await platformRepository.findAdmin(admin.id)), admin: toSessionAdmin(admin) };
  },

  async confirmPassword(admin, password) {
    const stored = await platformRepository.findAdminByEmail(admin.email);
    if (!stored || !(await verifyPassword(password, stored.passwordHash))) {
      throw AppError.unprocessable('WRONG_PASSWORD', 'La contraseña no es correcta', [{ field: 'password', issue: 'Incorrecta' }]);
    }
  },

  async logout(refreshToken) {
    if (refreshToken) await platformRepository.revokeSession(sha256(refreshToken));
  },
};

export async function authenticatePlatform(req, res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw AppError.unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], audience: PLATFORM_AUDIENCE });
  } catch (err) {
    throw err.name === 'TokenExpiredError'
      ? AppError.unauthorized('TOKEN_EXPIRED', 'La sesión expiró')
      : AppError.unauthorized('INVALID_TOKEN', 'Token inválido');
  }

  const admin = await platformRepository.findAdmin(Number(payload.sub));
  if (!admin || admin.status !== 'ACTIVE' || admin.tokenVersion !== payload.tv) {
    throw AppError.unauthorized('SESSION_REVOKED', 'Tu sesión ya no es válida. Inicia sesión de nuevo.');
  }
  req.platformAdmin = admin;
  next();
}
