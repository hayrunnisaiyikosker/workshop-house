import { z } from 'zod';

export const KINDS = {
  preparation: 'Preparation instructions',
  tools: 'Tools and materials',
  guide: 'Guides',
  document: 'Documents',
  image: 'Reference images',
  video: 'Videos',
  link: 'Useful links',
} as const;
export type Kind = keyof typeof KINDS;

export const materialSchema = z.object({
  kind: z.enum(Object.keys(KINDS) as [Kind, ...Kind[]]),
  title: z.string().trim().min(2, 'Give the material a title').max(150),
  description: z.string().trim().max(2000).default(''),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https:\/\/\S+$/.test(v), 'Links must start with https://')
    .refine((v) => !/^https:\/\/(www\.)?example\.(org|com|net)/i.test(v), 'Use a real link, not a placeholder')
    .default(''),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
});
