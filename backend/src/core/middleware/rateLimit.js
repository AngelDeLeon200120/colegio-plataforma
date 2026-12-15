import { rateLimit } from 'express-rate-limit';
import { env } from '../../config/env.js';
import { AppError } from '../errors/AppError.js';

const tooMany = (req, res, next) =>
  next(new AppError(429, 'RATE_LIMITED', 'Demasiadas solicitudes, intenta de nuevo en un momento'));

export const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  skip: (req) => env.rateLimitExemptIps.has(req.ip),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany,
});

export const schoolLookLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany,
});

export const platformLoginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany,
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany,
});
