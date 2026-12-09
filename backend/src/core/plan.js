import { pool } from '../config/database.js';
import { AppError } from './errors/AppError.js';
import { getTenant } from './middleware/tenantContext.js';

const TTL_MS = 30_000;
const cache = new Map();

export async function schoolPlan(schoolId = getTenant().schoolId) {
  const cached = cache.get(schoolId);
  if (cached && cached.expires > Date.now()) return cached.plan;
  const [rows] = await pool.execute('SELECT plan FROM schools WHERE id = ?', [schoolId]);
  const plan = rows[0]?.plan ?? 'STANDARD';
  cache.set(schoolId, { plan, expires: Date.now() + TTL_MS });
  return plan;
}

export function forgetSchoolPlan(schoolId) {
  cache.delete(schoolId);
}

export const isPremiumSchool =async (schoolId) => (await schoolPlan(schoolId)) === 'PREMIUM';

export const PREMIUM_PATHS = [
  '/attendance',
  '/courses/:courseId/attendance',
  '/conduct',
  '/me/conduct',
  '/staff-chat',
  '/meetings',
  '/courses/:courseId/meetings',
  '/calendar',
  '/finance',
  '/me/finance',
  '/courses/:courseId/gradebook/payment-status',
];

export async function requirePremium(req, res, next) {
  if (await isPremiumSchool(req.user.schoolId)) return next();
  throw new AppError(403, 'PLAN_PREMIUM_REQUIRED', 'Disponible en el plan Premium');
}
