import { z } from 'zod';
import { REQUEST_STATUSES } from './types';

export const createRequestSchema = z
  .object({
    title: z
      .string({ required_error: 'Title is required.' })
      .trim()
      .min(3, 'Title must be at least 3 characters.')
      .max(120, 'Title cannot exceed 120 characters.'),
    description: z
      .string({ required_error: 'Description is required.' })
      .trim()
      .min(10, 'Description must be at least 10 characters.')
      .max(2000, 'Description cannot exceed 2000 characters.'),
  })
  .strict();

export const updateDraftSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Title must be at least 3 characters.')
      .max(120, 'Title cannot exceed 120 characters.')
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters.')
      .max(2000, 'Description cannot exceed 2000 characters.')
      .optional(),
  })
  .strict()
  .refine((v) => v.title !== undefined || v.description !== undefined, {
    message: 'Provide at least title or description to update.',
  });

export const transitionRequestSchema = z
  .object({
    targetStatus: z.enum(REQUEST_STATUSES, {
      errorMap: () => ({
        message: `targetStatus must be one of: ${REQUEST_STATUSES.join(', ')}.`,
      }),
    }),
    note: z
      .string()
      .trim()
      .max(500, 'Transition note cannot exceed 500 characters.')
      .optional(),
  })
  .strict();

export const listRequestsQuerySchema = z.object({
  status: z.enum(REQUEST_STATUSES).optional(),
  createdBy: z.string().trim().min(1).optional(),
});
