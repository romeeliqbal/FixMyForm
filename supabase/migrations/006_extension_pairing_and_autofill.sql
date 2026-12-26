-- Migration 006: Extension Pairing, Autofill Sessions, Field Mappings, and Activity Logs
-- Preserves RLS and never stores sensitive field values, CNICs, signed URLs, or raw tokens.

-- 1. Extension Pairings (short-lived single-use codes & revocable limited-scope tokens)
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

-- 2. Autofill Sessions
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

-- 3. Autofill Field Mappings (metadata only — never stores raw sensitive field values)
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

DROP TRIGGER IF EXISTS set_autofill_field_mappings_updated_at ON public.autofill_field_mappings;
CREATE TRIGGER set_autofill_field_mappings_updated_at
  BEFORE UPDATE ON public.autofill_field_mappings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. Activity Logs (non-sensitive event summaries only)
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.autofill_sessions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON public.activity_logs(user_id, created_at DESC);

-- Enable RLS
ALTER TABLE public.extension_pairings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autofill_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autofill_field_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view own extension_pairings" ON public.extension_pairings
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own extension_pairings" ON public.extension_pairings
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own extension_pairings" ON public.extension_pairings
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own extension_pairings" ON public.extension_pairings
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view own autofill_sessions" ON public.autofill_sessions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own autofill_sessions" ON public.autofill_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own autofill_sessions" ON public.autofill_sessions
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own autofill_sessions" ON public.autofill_sessions
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view own autofill_field_mappings" ON public.autofill_field_mappings
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own autofill_field_mappings" ON public.autofill_field_mappings
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own autofill_field_mappings" ON public.autofill_field_mappings
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own autofill_field_mappings" ON public.autofill_field_mappings
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view own activity_logs" ON public.activity_logs
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own activity_logs" ON public.activity_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.extension_pairings,
  public.autofill_sessions,
  public.autofill_field_mappings
TO authenticated;

GRANT SELECT, INSERT ON TABLE public.activity_logs TO authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.extension_pairings,
  public.autofill_sessions,
  public.autofill_field_mappings,
  public.activity_logs
TO service_role;

REVOKE ALL ON TABLE
  public.extension_pairings,
  public.autofill_sessions,
  public.autofill_field_mappings,
  public.activity_logs
FROM anon;
