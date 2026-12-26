import { z } from 'zod';
import { VAULT_DOCUMENT_CATEGORIES } from './documentVault.js';

export const ALLOWED_PROFILE_KEYS = [
  'firstName',
  'middleName',
  'lastName',
  'fullName',
  'dateOfBirth',
  'gender',
  'nationality',
  'cnic',
  'passportNumber',
  'maritalStatus',
  'email',
  'phone',
  'alternatePhone',
  'country',
  'city',
  'postalAddress',
  'postalCode',
  'education.institution',
  'education.degreeProgram',
  'education.fieldOfStudy',
  'education.startDate',
  'education.completionDate',
  'education.gradeValue',
  'education.gradeScale',
  'education.achievements',
  'experience.jobTitle',
  'experience.organization',
  'experience.startDate',
  'experience.endDate',
  'experience.responsibilities',
  'emergencyContact.name',
  'emergencyContact.relationship',
  'emergencyContact.phone',
  'emergencyContact.email',
  'reference.name',
  'reference.title',
  'reference.organization',
  'reference.email',
  'reference.phone',
] as const;

export type AllowedProfileKey = (typeof ALLOWED_PROFILE_KEYS)[number];

export const SENSITIVE_PROFILE_KEYS = new Set<string>([
  'dateOfBirth',
  'cnic',
  'passportNumber',
]);

export const DetectedOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
});

export const DetectedFormFieldSchema = z.object({
  fieldId: z.string().min(1).max(120),
  label: z.string().max(300).default(''),
  placeholder: z.string().max(200).optional().default(''),
  helpText: z.string().max(400).optional().default(''),
  name: z.string().max(160).optional().default(''),
  idAttr: z.string().max(160).optional().default(''),
  tagName: z.enum(['input', 'textarea', 'select']),
  inputType: z.string().max(40).default('text'),
  required: z.boolean().default(false),
  options: z.array(DetectedOptionSchema).max(200).optional().default([]),
  maxLength: z.number().int().positive().nullable().optional(),
  accept: z.string().max(200).nullable().optional(),
  hasExistingValue: z.boolean().default(false),
  framePath: z.string().max(100).optional().default('main'),
});

export type DetectedFormField = z.infer<typeof DetectedFormFieldSchema>;

export const AnalyzePagePayloadSchema = z.object({
  targetUrl: z.string().url(),
  pageTitle: z.string().max(300).optional().default(''),
  stepNumber: z.number().int().min(1).max(50).optional().default(1),
  fields: z.array(DetectedFormFieldSchema).max(250),
  unsupportedControls: z.array(z.string().max(200)).max(100).optional().default([]),
});

export type AnalyzePagePayload = z.infer<typeof AnalyzePagePayloadSchema>;

export const GeminiFieldMatchItemSchema = z.object({
  fieldId: z.string().min(1),
  profileKey: z.string().nullable(),
  documentCategory: z.string().nullable(),
  confidence: z.enum(['high', 'medium', 'low']),
  reason: z.string().max(300),
});

export const GeminiFieldMatchResponseSchema = z.object({
  matches: z.array(GeminiFieldMatchItemSchema),
});

export type GeminiFieldMatchItem = z.infer<typeof GeminiFieldMatchItemSchema>;

export const ReviewCategoryGroupSchema = z.enum([
  'verified',
  'needs_review',
  'missing',
  'documents',
]);

export type ReviewCategoryGroup = z.infer<typeof ReviewCategoryGroupSchema>;

export const AutofillSessionStatusSchema = z.enum([
  'analyzing',
  'awaiting_review',
  'filling',
  'completed',
  'partially_completed',
  'failed',
  'cancelled',
]);

export type AutofillSessionStatus = z.infer<typeof AutofillSessionStatusSchema>;

export const AllowedDocumentCategorySet = new Set<string>(VAULT_DOCUMENT_CATEGORIES);
