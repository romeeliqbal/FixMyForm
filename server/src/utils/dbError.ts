import { logger } from '../config/logger.js';
import { AppError } from '../middleware/errorHandler.js';

interface PostgrestLikeError {
  code?: string;
  message: string;
  hint?: string | null;
  details?: string | null;
}

/**
 * Maps Supabase/PostgREST errors to safe HTTP errors with structured server logging.
 * Never logs JWTs, API keys, or user secrets.
 */
export function mapDatabaseError(
  error: PostgrestLikeError,
  context: string
): AppError {
  logger.error(
    {
      context,
      pgCode: error.code,
      message: error.message,
      hint: error.hint,
    },
    'Supabase database query failed'
  );

  if (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    error.message.includes('Could not find the table') ||
    error.message.includes('does not exist')
  ) {
    return new AppError(
      503,
      'DATABASE_SCHEMA_NOT_INITIALIZED',
      'Database tables are not initialized. Run supabase/migrations/001_initial_schema.sql in your Supabase SQL Editor.'
    );
  }

  if (
    error.code === '42501' ||
    error.message.toLowerCase().includes('permission denied')
  ) {
    return new AppError(
      503,
      'DATABASE_PERMISSIONS_MISSING',
      'Database role privileges are missing. Run supabase/migrations/002_grant_table_privileges.sql in your Supabase SQL Editor.'
    );
  }

  return new AppError(500, 'DB_ERROR', error.message || 'Database operation failed.');
}
