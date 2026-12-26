import { z } from 'zod';

export const FieldTypeSchema = z.enum([
  'text',
  'textarea',
  'date',
  'number',
  'email',
  'phone',
  'select',
  'checkbox',
  'declaration',
]);

export type FieldType = z.infer<typeof FieldTypeSchema>;

export const FieldStatusSchema = z.enum([
  'unanswered',
  'answered',
  'needs_review',
  'verified',
]);

export type FieldStatus = z.infer<typeof FieldStatusSchema>;

const PositivePageSchema = z
  .number()
  .transform((n) => Math.max(1, Math.round(n)));

const ConfidenceSchema = z
  .number()
  .transform((n) => {
    const normalized = n > 1 && n <= 100 ? n / 100 : n;
    return Math.min(1, Math.max(0, Number(normalized.toFixed(2))));
  });

export const SectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  page: PositivePageSchema,
});

export type FormSection = z.infer<typeof SectionSchema>;

export const ExplanationSchema = z.object({
  en: z.string().min(1),
  ur: z.string().min(1),
});

export const ExtractedFieldSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  type: FieldTypeSchema,
  required: z.boolean(),
  section: z.string().min(1),
  page: PositivePageSchema,
  instructions: z.string().nullish().transform((v) => v ?? null),
  explanation: ExplanationSchema,
  options: z
    .array(z.string())
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  confidence: ConfidenceSchema,
  answer: z.string().nullish().transform((v) => v ?? null),
  status: FieldStatusSchema.default('unanswered'),
});

export type ExtractedField = z.infer<typeof ExtractedFieldSchema>;

export const RequirementStatusSchema = z.enum([
  'not_provided',
  'provided',
  'verified',
  'not_applicable',
]);

export type RequirementStatus = z.infer<typeof RequirementStatusSchema>;

export const RequirementSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  required: z.boolean(),
  evidence: z.string().default(''),
  page: PositivePageSchema,
  status: RequirementStatusSchema.default('not_provided'),
});

export type ExtractedRequirement = z.infer<typeof RequirementSchema>;

export const DeadlineSchema = z.object({
  label: z.string().min(1),
  date: z.string().min(1),
  page: PositivePageSchema,
  evidence: z
    .string()
    .nullish()
    .transform((v) => v ?? undefined),
});

export type ExtractedDeadline = z.infer<typeof DeadlineSchema>;

export const DocumentAnalysisSchema = z.object({
  documentType: z.string().min(1),
  documentTitle: z.string().min(1),
  language: z.string().min(1),
  summary: z.string().min(1),
  sections: z.array(SectionSchema).default([]),
  fields: z.array(ExtractedFieldSchema).default([]),
  requirements: z.array(RequirementSchema).default([]),
  deadlines: z.array(DeadlineSchema).default([]),
  warnings: z.array(z.string()).default([]),
});

export type DocumentAnalysis = z.infer<typeof DocumentAnalysisSchema>;
