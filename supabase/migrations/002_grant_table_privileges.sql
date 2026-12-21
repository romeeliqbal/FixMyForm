-- Migration 002: Grant PostgreSQL table & schema privileges to authenticated and service_role
-- Preserves Row Level Security (RLS) on all tables and keeps anon restricted.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- Service role (backend privileged operations, background analysis jobs, JWT verification)
GRANT ALL PRIVILEGES ON TABLE
  public.profiles,
  public.applications,
  public.documents,
  public.extracted_fields,
  public.answers,
  public.requirements,
  public.analysis_jobs,
  public.exports
TO service_role;

-- Authenticated role (user-scoped client using Bearer JWT; constrained by RLS policies)
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.applications,
  public.documents,
  public.extracted_fields,
  public.answers,
  public.requirements,
  public.analysis_jobs,
  public.exports
TO authenticated;

-- Sequences (if any are added in future migrations)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

-- Ensure unauthenticated anon role has no direct table privileges
REVOKE ALL ON TABLE
  public.profiles,
  public.applications,
  public.documents,
  public.extracted_fields,
  public.answers,
  public.requirements,
  public.analysis_jobs,
  public.exports
FROM anon;
