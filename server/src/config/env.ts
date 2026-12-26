import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().default('fixmyform-documents'),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().default(15),
  VAULT_ENCRYPTION_KEY: z.string().optional().default(''),
  EXTENSION_ID: z.string().optional().default(''),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    'Invalid environment configuration for fields:',
    Object.keys(parsed.error.flatten().fieldErrors)
  );
  process.exit(1);
}

export const env = parsed.data;

export const isSupabaseConfigured = (): boolean =>
  Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY);

export const isGeminiConfigured = (): boolean => Boolean(env.GEMINI_API_KEY);

const REQUIRED_RUNTIME_VARS = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'GEMINI_API_KEY',
] as const;

/**
 * Validates required environment variables at server startup.
 * Logs only missing variable names and never displays secret values.
 */
export function validateRequiredEnvOrExit(): void {
  const missing = REQUIRED_RUNTIME_VARS.filter((key) => {
    const val = env[key];
    return typeof val !== 'string' || val.trim().length === 0;
  });

  if (missing.length > 0) {
    console.error(
      `Missing required environment variable(s): ${missing.join(', ')}. Configure them in server/.env.`
    );
    process.exit(1);
  }
}
