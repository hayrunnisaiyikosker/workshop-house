import { z } from 'zod';

const emptyToUndef = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  });

export const sessionFilterSchema = z.object({
  q: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()).catch(undefined),
  delivery: z.enum(['in_person', 'online']).optional().catch(undefined),
  from: z.preprocess(emptyToUndef, isoDate.optional()).catch(undefined),
  to: z.preprocess(emptyToUndef, isoDate.optional()).catch(undefined),
  free: z.preprocess((v) => (v === '1' ? true : undefined), z.boolean().optional()),
  price: z.enum(['free', 'paid']).optional().catch(undefined),
  min_price: z.preprocess(emptyToUndef, z.coerce.number().min(0).max(100000).optional()).catch(undefined),
  max_price: z.preprocess(emptyToUndef, z.coerce.number().min(0).max(100000).optional()).catch(undefined),
  course: z.preprocess(emptyToUndef, z.string().uuid().optional()).catch(undefined),
  view: z.enum(['cards', 'list']).catch('cards'),
  page: z.coerce.number().int().min(1).catch(1),
});

export type SessionFilters = z.infer<typeof sessionFilterSchema>;