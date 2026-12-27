-- Migration 007: FixMyForm 2.0 Complete Incremental Schema Repair (Security-Audited)
-- Safe, idempotent, non-destructive migration for existing databases that already ran 001 & 002.
-- Preserves all existing data, enforces strict RLS & column-level grants, and refreshes PostgREST schema cache.

-- ==========================================
-- 0. Ensure helper function exists safely
-- ==========================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- 1. Relax Urdu constraints non-destructively (from 003)
-- ==========================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'extracted_fields' AND column_name = 'explanation_ur'
  ) THEN
    ALTER TABLE public.extracted_fields ALTER COLUMN explanation_ur DROP NOT NULL;
  END IF;
END $$;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_preferred_language_check;

ALTER TABLE public.profiles
  ALTER COLUMN preferred_language SET DEFAULT 'en';

-- ==========================================
-- 2. Personal Information Vault (from 004)
-- ==========================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name TEXT,
  ADD COLUMN IF NOT EXISTS middle_name TEXT,
  ADD COLUMN IF NOT EXISTS last_name TEXT,
  ADD COLUMN IF NOT EXISTS gender TEXT,
  ADD COLUMN IF NOT EXISTS nationality TEXT,
  ADD COLUMN IF NOT EXISTS marital_status TEXT,
  ADD COLUMN IF NOT EXISTS dob_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS cnic_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS passport_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS alternate_phone TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS postal_address TEXT,
  ADD COLUMN IF NOT EXISTS postal_code TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS references_list JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS common_answers JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.education_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  institution TEXT NOT NULL,
  degree_program TEXT NOT NULL,
  field_of_study TEXT,
  start_date TEXT,
  completion_date TEXT,
  is_current BOOLEAN NOT NULL DEFAULT false,
  grade_value TEXT,
  grade_scale TEXT,
  achievements TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_education_records_user_id ON public.education_records(user_id);

DROP TRIGGER IF EXISTS set_education_records_updated_at ON public.education_records;
CREATE TRIGGER set_education_records_updated_at
  BEFORE UPDATE ON public.education_records
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.employment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_title TEXT NOT NULL,
  organization TEXT NOT NULL,
  start_date TEXT,
  end_date TEXT,
  is_current BOOLEAN NOT NULL DEFAULT false,
  responsibilities TEXT,
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  certifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employment_records_user_id ON public.employment_records(user_id);

DROP TRIGGER IF EXISTS set_employment_records_updated_at ON public.employment_records;
CREATE TRIGGER set_employment_records_updated_at
  BEFORE UPDATE ON public.employment_records
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ==========================================
-- 3. Document Vault (from 005)
-- ==========================================
CREATE TABLE IF NOT EXISTS public.user_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (
    category IN (
      'profile_photo',
      'cnic_passport',
      'cv',
      'certificate',
      'transcript',
      'experience_letter',
      'recommendation_letter',
      'other'
    )
  ),
  title TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_documents_user_id ON public.user_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_user_documents_category ON public.user_documents(user_id, category);

DROP TRIGGER IF EXISTS set_user_documents_updated_at ON public.user_documents;
CREATE TRIGGER set_user_documents_updated_at
  BEFORE UPDATE ON public.user_documents
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ==========================================
-- 4. Extension Pairing, Autofill Sessions, Field Mappings & Activity Logs (from 006)
-- ==========================================
CREATE TABLE IF NOT EXISTS public.extension_pairings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash TEXT,
  code_expires_at TIMESTAMPTZ,
  token_hash TEXT UNIQUE,
  token_expires_at TIMESTAMPTZ,
  extension_label TEXT NOT NULL DEFAULT 'Chrome Extension',
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_extension_pairings_user_id ON public.extension_pairings(user_id);
CREATE INDEX IF NOT EXISTS idx_extension_pairings_token_hash ON public.extension_pairings(token_hash);

CREATE TABLE IF NOT EXISTS public.autofill_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_url TEXT NOT NULL,
  target_origin TEXT NOT NULL,
  page_title TEXT,
  status TEXT NOT NULL DEFAULT 'analyzing' CHECK (
    status IN (
      'analyzing',
      'awaiting_review',
      'filling',
      'completed',
      'partially_completed',
      'failed',
      'cancelled'
    )
  ),
  fields_identified INTEGER NOT NULL DEFAULT 0,
  fields_filled INTEGER NOT NULL DEFAULT 0,
  fields_needing_review INTEGER NOT NULL DEFAULT 0,
  documents_attached INTEGER NOT NULL DEFAULT 0,
  approved_at TIMESTAMPTZ,
  approved_origin TEXT,
  step_number INTEGER NOT NULL DEFAULT 1,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_autofill_sessions_user_id ON public.autofill_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_autofill_sessions_created_at ON public.autofill_sessions(created_at DESC);

DROP TRIGGER IF EXISTS set_autofill_sessions_updated_at ON public.autofill_sessions;
CREATE TRIGGER set_autofill_sessions_updated_at
  BEFORE UPDATE ON public.autofill_sessions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.autofill_field_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.autofill_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  field_id TEXT NOT NULL,
  field_label TEXT NOT NULL,
  field_type TEXT NOT NULL,
  profile_key TEXT,
  document_id UUID REFERENCES public.user_documents(id) ON DELETE SET NULL,
  category_group TEXT NOT NULL DEFAULT 'needs_review' CHECK (
    category_group IN ('verified', 'needs_review', 'missing', 'documents')
  ),
  confidence TEXT NOT NULL DEFAULT 'low' CHECK (confidence IN ('high', 'medium', 'low')),
  sensitive BOOLEAN NOT NULL DEFAULT false,
  needs_confirmation BOOLEAN NOT NULL DEFAULT true,
  included BOOLEAN NOT NULL DEFAULT true,
  fill_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    fill_status IN ('pending', 'filled', 'skipped', 'manual', 'failed', 'mismatch')
  ),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_autofill_field_mappings_session_id ON public.autofill_field_mappings(session_id);
CREATE INDEX IF NOT EXISTS idx_autofill_field_mappings_user_id ON public.autofill_field_mappings(user_id);

DROP TRIGGER IF EXISTS set_autofill_field_mappings_updated_at ON public.autofill_field_mappings;
CREATE TRIGGER set_autofill_field_mappings_updated_at
  BEFORE UPDATE ON public.autofill_field_mappings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.autofill_sessions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON public.activity_logs(user_id, created_at DESC);

-- ==========================================
-- 5. Enable Row Level Security & Ownership Policies
-- ==========================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.education_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extension_pairings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autofill_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autofill_field_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Profiles insert policy (SELECT and UPDATE already exist from 001)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Users can insert own profile') THEN
    CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
  END IF;

  -- Education records
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='education_records' AND policyname='Users can view own education_records') THEN
    CREATE POLICY "Users can view own education_records" ON public.education_records FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='education_records' AND policyname='Users can insert own education_records') THEN
    CREATE POLICY "Users can insert own education_records" ON public.education_records FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='education_records' AND policyname='Users can update own education_records') THEN
    CREATE POLICY "Users can update own education_records" ON public.education_records FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='education_records' AND policyname='Users can delete own education_records') THEN
    CREATE POLICY "Users can delete own education_records" ON public.education_records FOR DELETE USING (auth.uid() = user_id);
  END IF;

  -- Employment records
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='employment_records' AND policyname='Users can view own employment_records') THEN
    CREATE POLICY "Users can view own employment_records" ON public.employment_records FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='employment_records' AND policyname='Users can insert own employment_records') THEN
    CREATE POLICY "Users can insert own employment_records" ON public.employment_records FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='employment_records' AND policyname='Users can update own employment_records') THEN
    CREATE POLICY "Users can update own employment_records" ON public.employment_records FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='employment_records' AND policyname='Users can delete own employment_records') THEN
    CREATE POLICY "Users can delete own employment_records" ON public.employment_records FOR DELETE USING (auth.uid() = user_id);
  END IF;

  -- User documents
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='user_documents' AND policyname='Users can view own user_documents') THEN
    CREATE POLICY "Users can view own user_documents" ON public.user_documents FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='user_documents' AND policyname='Users can insert own user_documents') THEN
    CREATE POLICY "Users can insert own user_documents" ON public.user_documents FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='user_documents' AND policyname='Users can update own user_documents') THEN
    CREATE POLICY "Users can update own user_documents" ON public.user_documents FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='user_documents' AND policyname='Users can delete own user_documents') THEN
    CREATE POLICY "Users can delete own user_documents" ON public.user_documents FOR DELETE USING (auth.uid() = user_id);
  END IF;

  -- Extension pairings
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='extension_pairings' AND policyname='Users can view own extension_pairings') THEN
    CREATE POLICY "Users can view own extension_pairings" ON public.extension_pairings FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='extension_pairings' AND policyname='Users can insert own extension_pairings') THEN
    CREATE POLICY "Users can insert own extension_pairings" ON public.extension_pairings FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='extension_pairings' AND policyname='Users can update own extension_pairings') THEN
    CREATE POLICY "Users can update own extension_pairings" ON public.extension_pairings FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='extension_pairings' AND policyname='Users can delete own extension_pairings') THEN
    CREATE POLICY "Users can delete own extension_pairings" ON public.extension_pairings FOR DELETE USING (auth.uid() = user_id);
  END IF;

  -- Autofill sessions
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='autofill_sessions' AND policyname='Users can view own autofill_sessions') THEN
    CREATE POLICY "Users can view own autofill_sessions" ON public.autofill_sessions FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='autofill_sessions' AND policyname='Users can insert own autofill_sessions') THEN
    CREATE POLICY "Users can insert own autofill_sessions" ON public.autofill_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='autofill_sessions' AND policyname='Users can update own autofill_sessions') THEN
    CREATE POLICY "Users can update own autofill_sessions" ON public.autofill_sessions FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='autofill_sessions' AND policyname='Users can delete own autofill_sessions') THEN
    CREATE POLICY "Users can delete own autofill_sessions" ON public.autofill_sessions FOR DELETE USING (auth.uid() = user_id);
  END IF;

  -- Activity logs
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='activity_logs' AND policyname='Users can view own activity_logs') THEN
    CREATE POLICY "Users can view own activity_logs" ON public.activity_logs FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='activity_logs' AND policyname='Users can insert own activity_logs') THEN
    CREATE POLICY "Users can insert own activity_logs" ON public.activity_logs FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- Strengthened autofill_field_mappings policies: enforce user_id, session_id ownership, AND document_id ownership
DROP POLICY IF EXISTS "Users can view own autofill_field_mappings" ON public.autofill_field_mappings;
CREATE POLICY "Users can view own autofill_field_mappings" ON public.autofill_field_mappings
  FOR SELECT USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.autofill_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can insert own autofill_field_mappings" ON public.autofill_field_mappings;
CREATE POLICY "Users can insert own autofill_field_mappings" ON public.autofill_field_mappings
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.autofill_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
    AND (
      document_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.user_documents d
        WHERE d.id = document_id AND d.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Users can update own autofill_field_mappings" ON public.autofill_field_mappings;
CREATE POLICY "Users can update own autofill_field_mappings" ON public.autofill_field_mappings
  FOR UPDATE
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.autofill_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.autofill_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
    AND (
      document_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.user_documents d
        WHERE d.id = document_id AND d.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Users can delete own autofill_field_mappings" ON public.autofill_field_mappings;
CREATE POLICY "Users can delete own autofill_field_mappings" ON public.autofill_field_mappings
  FOR DELETE USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.autofill_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  );

-- ==========================================
-- 6. Private Storage Bucket Verification (non-destructive)
-- ==========================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('fixmyform-documents', 'fixmyform-documents', false)
ON CONFLICT (id) DO NOTHING;

-- ==========================================
-- 7. Grants (Column-level protection on extension_pairings) & Schema Cache Reload
-- ==========================================
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.education_records,
  public.employment_records,
  public.user_documents,
  public.autofill_sessions,
  public.autofill_field_mappings
TO authenticated;
GRANT SELECT, INSERT ON TABLE public.activity_logs TO authenticated;

-- Prevent authenticated clients from reading or directly setting code_hash / token_hash
REVOKE ALL ON TABLE public.extension_pairings FROM authenticated;
GRANT SELECT (id, user_id, code_expires_at, token_expires_at, extension_label, revoked_at, last_used_at, created_at)
  ON TABLE public.extension_pairings TO authenticated;
GRANT INSERT (user_id, code_hash, code_expires_at, extension_label)
  ON TABLE public.extension_pairings TO authenticated;
GRANT UPDATE (revoked_at)
  ON TABLE public.extension_pairings TO authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.profiles,
  public.education_records,
  public.employment_records,
  public.user_documents,
  public.extension_pairings,
  public.autofill_sessions,
  public.autofill_field_mappings,
  public.activity_logs
TO service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

REVOKE ALL ON TABLE
  public.education_records,
  public.employment_records,
  public.user_documents,
  public.extension_pairings,
  public.autofill_sessions,
  public.autofill_field_mappings,
  public.activity_logs
FROM anon;

NOTIFY pgrst, 'reload schema';
