import { z } from 'zod';

export const VAULT_DOCUMENT_CATEGORIES = [
  'profile_photo',
  'cnic_passport',
  'cv',
  'certificate',
  'transcript',
  'experience_letter',
  'recommendation_letter',
  'other',
] as const;

export type VaultDocumentCategory = (typeof VAULT_DOCUMENT_CATEGORIES)[number];

export const VAULT_DOCUMENT_CATEGORY_LABELS: Record<VaultDocumentCategory, string> = {
  profile_photo: 'Profile Photo',
  cnic_passport: 'CNIC / Passport Scan',
  cv: 'CV / Resume',
  certificate: 'Certificate',
  transcript: 'Academic Transcript',
  experience_letter: 'Experience Letter',
  recommendation_letter: 'Recommendation Letter',
  other: 'Other Document',
};

export const VaultDocumentCategorySchema = z.enum(VAULT_DOCUMENT_CATEGORIES);

export const VaultDocumentMetadataSchema = z
  .object({
    issuer: z.string().trim().max(120).optional(),
    issueDate: z.string().trim().max(30).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .default({});

export const UpdateVaultDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Document title is required').max(160).optional(),
  category: VaultDocumentCategorySchema.optional(),
  metadata: VaultDocumentMetadataSchema.optional(),
});

export type UpdateVaultDocumentInput = z.infer<typeof UpdateVaultDocumentSchema>;
