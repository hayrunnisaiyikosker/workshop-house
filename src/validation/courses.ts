import { z } from 'zod';

export const courseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Course title must be at least 3 characters long')
    .max(200, 'Course title cannot exceed 200 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Course description must be at least 10 characters long')
    .max(2000, 'Course description cannot exceed 2000 characters'),
  price_try: z.coerce
    .number({ message: 'Enter a price, or 0 for a free course' })
    .min(0, 'Price cannot be negative')
    .max(100000, 'Price is too high')
    .default(0),
});

export type CourseInput = z.infer<typeof courseSchema>;
