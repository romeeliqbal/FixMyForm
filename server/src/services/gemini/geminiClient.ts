import { GoogleGenAI, type GenerateContentConfig, type Part } from '@google/genai';
import { env, isGeminiConfigured } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { GeminiServiceError, mapGeminiError } from './geminiErrors.js';

let client: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured on the backend. Add your Gemini API key to server/.env.',
      'GEMINI_NOT_CONFIGURED',
      503,
      false
    );
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return client;
}

const DEFAULT_TIMEOUT_MS = 90_000;
const MAX_RETRIES = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface GenerateJsonOptions {
  contents: string | Part[];
  systemInstruction?: string;
  responseSchema?: GenerateContentConfig['responseSchema'];
  timeoutMs?: number;
}

export async function generateStructuredJson<T>(
  options: GenerateJsonOptions
): Promise<T> {
  const ai = getGeminiClient();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let lastError: GeminiServiceError | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const responsePromise = ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: options.contents,
        config: {
          systemInstruction: options.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: options.responseSchema,
          temperature: 0.1,
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Gemini request timeout')), timeoutMs);
      });

      const response = await Promise.race([responsePromise, timeoutPromise]);
      const text = response.text;

      if (!text || text.trim().length === 0) {
        throw new GeminiServiceError(
          'Gemini returned an empty response.',
          'GEMINI_EMPTY_RESPONSE',
          502,
          true
        );
      }

      const parsed = JSON.parse(text) as T;
      return parsed;
    } catch (err) {
      const mapped = mapGeminiError(err);
      lastError = mapped;
      logger.warn(
        { attempt, code: mapped.code, isRetryable: mapped.isRetryable },
        'Gemini generateContent attempt failed'
      );

      if (!mapped.isRetryable || attempt === MAX_RETRIES) {
        throw mapped;
      }

      const backoffMs = 1000 * Math.pow(2, attempt);
      await sleep(backoffMs);
    }
  }

  throw lastError ?? new GeminiServiceError('Gemini request failed.', 'GEMINI_ERROR');
}
