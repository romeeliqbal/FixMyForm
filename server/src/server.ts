import { env, validateRequiredEnvOrExit } from './config/env.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';

validateRequiredEnvOrExit();

const app = createApp();

app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, model: env.GEMINI_MODEL },
    'FixMyForm backend server listening'
  );
});
