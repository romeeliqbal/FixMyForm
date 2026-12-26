-- Migration 005: Reusable Document Vault (user_documents)
-- Private Supabase Storage only, with RLS and ownership checks.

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

ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own user_documents" ON public.user_documents
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own user_documents" ON public.user_documents
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own user_documents" ON public.user_documents
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own user_documents" ON public.user_documents
  FOR DELETE USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_documents TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.user_documents TO service_role;
REVOKE ALL ON TABLE public.user_documents FROM anon;
