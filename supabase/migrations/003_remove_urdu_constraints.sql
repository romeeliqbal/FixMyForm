-- Migration 003: Remove Urdu-only constraints non-destructively (English-only UI/API)
-- Preserves any existing stored data without dropping columns or deleting rows.

ALTER TABLE public.extracted_fields
  ALTER COLUMN explanation_ur DROP NOT NULL;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_preferred_language_check;

ALTER TABLE public.profiles
  ALTER COLUMN preferred_language SET DEFAULT 'en';
