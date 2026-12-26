-- Migration 004: Personal Information Vault (profiles expansion, education_records, employment_records)
-- Preserves existing data and enforces Row Level Security (RLS) on all tables.

-- 1. Expand public.profiles with personal, contact, additional, and encrypted sensitive fields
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

-- 2. Education Records (multiple per user)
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

-- 3. Employment / Professional Records (multiple per user)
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

-- 4. Enable RLS
ALTER TABLE public.education_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employment_records ENABLE ROW LEVEL SECURITY;

-- Education RLS Policies
CREATE POLICY "Users can view own education_records" ON public.education_records
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own education_records" ON public.education_records
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own education_records" ON public.education_records
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own education_records" ON public.education_records
  FOR DELETE USING (auth.uid() = user_id);

-- Employment RLS Policies
CREATE POLICY "Users can view own employment_records" ON public.employment_records
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own employment_records" ON public.employment_records
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own employment_records" ON public.employment_records
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own employment_records" ON public.employment_records
  FOR DELETE USING (auth.uid() = user_id);

-- Allow authenticated users to insert their own profile row if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users can insert own profile'
  ) THEN
    CREATE POLICY "Users can insert own profile" ON public.profiles
      FOR INSERT WITH CHECK (auth.uid() = id);
  END IF;
END $$;

-- 5. PostgreSQL Grants (preserving RLS and keeping anon restricted)
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.education_records,
  public.employment_records
TO authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.education_records,
  public.employment_records
TO service_role;

REVOKE ALL ON TABLE
  public.education_records,
  public.employment_records
FROM anon;
