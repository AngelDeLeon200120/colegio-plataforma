import { z } from 'zod';

const id = z.coerce.number().int().positive();
// Llegan como texto en el multipart: se convierten aquí
const booleanField = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => value === true || value === 'true');
const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || null);

export const ACTIVITY_TYPES = ['TASK', 'PROJECT', 'EXAM', 'READING', 'PRACTICE'];

export const activityParams = z.object({ activityId: id });
export const resourceParams = z.object({ activityId: id, fileId: id });
export const courseParams = z.object({ courseId: id });

export const listQuery = z.object({
  courseId: id.optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED']).optional(),
});

export const createBody = z.object({
  title: z.string().trim().min(3, 'El título debe tener al menos 3 caracteres').max(200),
  description: optionalText(5000),
  type: z.enum(ACTIVITY_TYPES).default('TASK'),
  unitId: id.optional(), // por defecto, la unidad activa
  dueAt: z.coerce.date().optional(),
  maxScore: z.coerce.number().positive().max(999.99).optional(),
  allowLate: booleanField.default(true),
  publish: booleanField.default(false),
  // Con peso: crea la columna ligada en el cuadro de notas (requiere maxScore)
  gradeWeight: z.coerce.number().min(0).max(100).optional(),
});

export const duplicateBody = z.object({
  courseIds: z
    .array(id)
    .min(1, 'Elige al menos una sección')
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length, 'Hay secciones repetidas'),
  dueAt: z.coerce.date().nullable().optional(),
  publish: z.boolean().default(false),
});

// Con notas en su columna del cuadro, eliminar exige confirmarlo
export const removeQuery = z.object({
  force: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export const updateBody = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(5000).nullable(),
    dueAt: z.coerce.date().nullable(),
    allowLate: z.boolean(),
    maxScore: z.number().positive().max(999.99).nullable(),
    inGradebook: z.boolean(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'No hay cambios');
