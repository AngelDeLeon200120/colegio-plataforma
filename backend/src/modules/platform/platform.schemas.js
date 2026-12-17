import { z } from 'zod';

const id = z.coerce.number().int().positive();
const name = z.string().trim().min(1, 'Obligatorio').max(80);
const email = z.string().trim().toLowerCase().email('Correo inválido').max(190);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha AAAA-MM-DD');
const plan = z.enum(['STANDARD', 'PREMIUM']);

export const SCHOOL_LOGO_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
export const SCHOOL_LOGO_MAX_BYTES = 2 * 1024 * 1024;

const RESERVED_SLUGS = ['plataforma', 'www', 'api', 'admin', 'app', 'login'];

export const idParams = z.object({ id });
export const schoolAdminParams = z.object({ id, userId: id });

export const loginBody = z.object({
  email,
  password: z.string().min(1, 'Indica tu contraseña').max(200),
});

export const createSchoolBody = z
  .object({
    name: z.string().trim().min(3, 'Mínimo 3 caracteres').max(150),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, 'Mínimo 2 caracteres')
      .max(60)
      .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, 'Solo letras minúsculas, números y guiones (sin espacios ni tildes)')
      .refine((slug) => !RESERVED_SLUGS.includes(slug), 'Ese código está reservado'),
    plan,
    timezone: z.string().trim().min(3).max(40).default('America/Guatemala'),
    year: z.object({
      name: z.string().trim().min(1).max(20),
      startsOn: isoDate,
      endsOn: isoDate,
    }),
    admin: z.object({ firstName: name, lastName: name, email }),
  })
  .refine((body) => body.year.endsOn > body.year.startsOn, { path: ['year', 'endsOn'], message: 'Debe ser posterior al inicio' });

export const updateSchoolBody = z
  .object({ name: z.string().trim().min(3, 'Mínimo 3 caracteres').max(150), plan, status: z.enum(['ACTIVE', 'SUSPENDED']) })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'No hay cambios');

export const confirmPasswordBody = z.object({
  password: z.string().min(1, 'Indica tu contraseña').max(200),
});

export const changePasswordBody = z.object({
  currentPassword: z.string().min(1, 'Indica tu contraseña actual').max(200),
  newPassword: z.string().min(6, 'Mínimo 6 caracteres').max(200),
});

export const createAdminBody = z.object({ firstName: name, lastName: name, email });
