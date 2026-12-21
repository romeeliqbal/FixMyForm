import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.GEMINI_API_KEY',
      '*.SUPABASE_SERVICE_ROLE_KEY',
      '*.apiKey',
    ],
    censor: '[REDACTED]',
  },
});
