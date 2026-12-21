import { z } from 'zod';
import { generateStructuredJson } from './geminiClient.js';
import { fieldExplanationResponseSchema } from './responseSchemas.js';
import { FIELD_EXPLANATION_SYSTEM_INSTRUCTION } from './promptTemplates.js';

const FieldExplanationResultSchema = z.object({
  explanation: z.string(),
  whatIsNeeded: z.string(),
  neutralExample: z.string().nullable().optional(),
});

export type FieldExplanationResult = z.infer<typeof FieldExplanationResultSchema>;

// In-memory cache keyed by label + instructions + language to avoid duplicate Gemini calls
const explanationCache = new Map<string, FieldExplanationResult>();

export async function explainFieldWithGemini(input: {
  fieldLabel: string;
  instructions?: string | null;
  language: 'en' | 'ur';
}): Promise<FieldExplanationResult> {
  const cacheKey = `${input.language}::${input.fieldLabel}::${input.instructions ?? ''}`;
  const cached = explanationCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const prompt = `
Explain this application form field clearly:
- Field Label: "${input.fieldLabel}"
- Original Instructions: "${input.instructions ?? 'None provided'}"
- Target Language: ${input.language === 'ur' ? 'Urdu (ur)' : 'English (en)'}
`.trim();

  const raw = await generateStructuredJson<unknown>({
    contents: prompt,
    systemInstruction: FIELD_EXPLANATION_SYSTEM_INSTRUCTION,
    responseSchema: fieldExplanationResponseSchema,
    timeoutMs: 30_000,
  });

  const parsed = FieldExplanationResultSchema.parse(raw);
  explanationCache.set(cacheKey, parsed);
  return parsed;
}
