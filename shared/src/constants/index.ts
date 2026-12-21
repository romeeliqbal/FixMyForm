export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'] as const;

export const MAX_FILE_SIZE_MB = 15;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export const SUPPORTED_LANGUAGES = ['en', 'ur'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, { name: string; nativeName: string; dir: 'ltr' | 'rtl' }> = {
  en: { name: 'English', nativeName: 'English', dir: 'ltr' },
  ur: { name: 'Urdu', nativeName: 'اردو', dir: 'rtl' },
};

export const JOB_STAGES = [
  'queued',
  'uploading',
  'preparing_document',
  'extracting_content',
  'analyzing_with_gemini',
  'saving_results',
  'completed',
  'failed',
] as const;

export type JobStage = (typeof JOB_STAGES)[number];

export const JOB_STAGE_LABELS: Record<JobStage, string> = {
  queued: 'Queued for analysis',
  uploading: 'Uploading document',
  preparing_document: 'Preparing document',
  extracting_content: 'Extracting content',
  analyzing_with_gemini: 'Analyzing with Gemini',
  saving_results: 'Saving results',
  completed: 'Completed',
  failed: 'Failed',
};

export const READINESS_WEIGHTS = {
  requiredFields: 40,
  formatAndConsistency: 25,
  requiredDocuments: 25,
  declarations: 10,
} as const;

export const COMPLETENESS_DISCLAIMER =
  'Completeness indicates whether the information and checklist items have been provided. It does not predict admission, scholarship approval, or eligibility.';
