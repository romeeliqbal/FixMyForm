import { logger } from '../config/logger.js';
import { AppError } from '../middleware/errorHandler.js';

interface PostgrestLikeError {
  code?: string;
  message: string;
  hint?: string | null;
  details?: string | null;
}

const INITIAL_SCHEMA_TABLES = new Set([
  'public.profiles',
  'public.applications',
  'public.documents',
  'public.extracted_fields',
  'public.answers',
  'public.requirements',
  'public.analysis_jobs',
  'public.exports',
]);

function extractMissingTable(message: string): string | null {
  const pgrstMatch = message.match(/Could not find the table '([^']+)'/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];

  const pgMatch = message.match(/relation "([^"]+)" does not exist/i);
  if (pgMatch?.[1]) return pgMatch[1];

  return null;
}

/**
 * Maps Supabase/PostgREST errors to safe HTTP errors with structured server logging.
 * Never logs JWTs, API keys, or user secrets.
 */
export function mapDatabaseError(
  error: PostgrestLikeError,
  context: string
): AppError {
  const missingTable = extractMissingTable(error.message);

  logger.error(
    {
      context,
      pgCode: error.code,
      missingTable,
      message: error.message,
      hint: error.hint,
    },
    'Supabase database query failed'
  );

  if (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    missingTable !== null
  ) {
    if (missingTable && !INITIAL_SCHEMA_TABLES.has(missingTable)) {
      return new AppError(
        503,
        'DATABASE_FEATURE_MIGRATION_MISSING',
        `Required table "${missingTable}" is missing from Supabase. Run supabase/migrations/007_fixmyform_2_complete_schema.sql in your Supabase SQL Editor and reload the schema cache.`,
        { missingTable }
      );
    }

    return new AppError(
      503,
      'DATABASE_SCHEMA_NOT_INITIALIZED',
      `Database table "${missingTable ?? 'unknown'}" is missing. Run supabase/migrations/001_initial_schema.sql in your Supabase SQL Editor.`,
      { missingTable }
    );
  }

  if (error.code === '42703' || error.message.includes('does not exist')) {
    return new AppError(
      503,
      'DATABASE_COLUMN_MISSING',
      'Database columns are out of date. Run supabase/migrations/007_fixmyform_2_complete_schema.sql in your Supabase SQL Editor.'
    );
  }

  if (
    error.code === '42501' ||
    error.message.toLowerCase().includes('permission denied')
  ) {
    return new AppError(
      503,
      'DATABASE_PERMISSIONS_MISSING',
      'Database role privileges are missing. Run supabase/migrations/007_fixmyform_2_complete_schema.sql in your Supabase SQL Editor.'
    );
  }

  return new AppError(500, 'DB_ERROR', error.message || 'Database operation failed.');
}
