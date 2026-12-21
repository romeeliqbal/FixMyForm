import { z } from 'zod';

export const ValidationIssueCategorySchema = z.enum([
  'missing_information',
  'invalid_information',
  'potential_inconsistency',
  'needs_human_verification',
]);

export type ValidationIssueCategory = z.infer<typeof ValidationIssueCategorySchema>;

export const ValidationIssueSchema = z.object({
  id: z.string(),
  category: ValidationIssueCategorySchema,
  severity: z.enum(['error', 'warning', 'info']),
  fieldId: z.string().optional(),
  fieldLabel: z.string().optional(),
  requirementId: z.string().optional(),
  message: z.string(),
  suggestion: z.string().optional(),
});

export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;

export const ReadinessBreakdownSchema = z.object({
  requiredFields: z.object({
    completed: z.number(),
    total: z.number(),
    score: z.number(),
    maxScore: z.number(),
  }),
  formatAndConsistency: z.object({
    passed: z.number(),
    total: z.number(),
    score: z.number(),
    maxScore: z.number(),
  }),
  requiredDocuments: z.object({
    provided: z.number(),
    total: z.number(),
    score: z.number(),
    maxScore: z.number(),
  }),
  declarations: z.object({
    confirmed: z.number(),
    total: z.number(),
    score: z.number(),
    maxScore: z.number(),
  }),
});

export type ReadinessBreakdown = z.infer<typeof ReadinessBreakdownSchema>;

export const ReadinessReportSchema = z.object({
  completenessPercentage: z.number().min(0).max(100),
  breakdown: ReadinessBreakdownSchema,
  completedItems: z.array(z.string()),
  missingItems: z.array(z.string()),
  warnings: z.array(ValidationIssueSchema),
  needsReviewItems: z.array(ValidationIssueSchema),
  disclaimer: z.string(),
});

export type ReadinessReport = z.infer<typeof ReadinessReportSchema>;
