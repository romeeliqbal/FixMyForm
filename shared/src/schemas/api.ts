import { z } from 'zod';

export const ApplicationStatusSchema = z.enum([
  'draft',
  'uploaded',
  'analyzing',
  'in_progress',
  'ready_for_review',
  'completed',
]);

export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

export const CreateApplicationSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(160),
  documentType: z.string().trim().max(80).optional(),
});

export type CreateApplicationInput = z.infer<typeof CreateApplicationSchema>;

export const UpdateAnswerSchema = z.object({
  answerValue: z.string().nullable(),
  verificationStatus: z
    .enum(['unanswered', 'answered', 'needs_review', 'verified'])
    .optional(),
});

export type UpdateAnswerInput = z.infer<typeof UpdateAnswerSchema>;

export const UpdateRequirementStatusSchema = z.object({
  status: z.enum(['not_provided', 'provided', 'verified', 'not_applicable']),
});

export const ExplainFieldSchema = z.object({
  fieldLabel: z.string().min(1),
  instructions: z.string().nullable().optional(),
  language: z.enum(['en']).default('en'),
});

export type ExplainFieldInput = z.infer<typeof ExplainFieldSchema>;
