import { z } from 'zod';
import { generateStructuredJson } from './geminiClient.js';
import { consistencyCheckResponseSchema } from './responseSchemas.js';
import { CONSISTENCY_CHECK_SYSTEM_INSTRUCTION } from './promptTemplates.js';

const GeminiConsistencyOutputSchema = z.object({
  issues: z.array(
    z.object({
      fieldId: z.string().nullable().optional(),
      fieldLabel: z.string().nullable().optional(),
      message: z.string(),
      suggestion: z.string(),
    })
  ),
});

export async function checkSemanticConsistencyWithGemini(
  answeredFields: Array<{ id: string; label: string; type: string; answer: string }>
) {
  if (answeredFields.length < 2) {
    return [];
  }

  const prompt = `Review these answered form fields for clear factual inconsistencies:\n${JSON.stringify(
    answeredFields,
    null,
    2
  )}`;

  const raw = await generateStructuredJson<unknown>({
    contents: prompt,
    systemInstruction: CONSISTENCY_CHECK_SYSTEM_INSTRUCTION,
    responseSchema: consistencyCheckResponseSchema,
    timeoutMs: 30_000,
  });

  const parsed = GeminiConsistencyOutputSchema.safeParse(raw);
  if (!parsed.success) {
    return [];
  }
  return parsed.data.issues;
}
