import type { Part } from '@google/genai';
import { DocumentAnalysisSchema, type DocumentAnalysis } from '@fixmyform/shared';
import { generateStructuredJson } from './geminiClient.js';
import { documentAnalysisResponseSchema } from './responseSchemas.js';
import {
  buildDocumentAnalysisPrompt,
  DOCUMENT_ANALYSIS_SYSTEM_INSTRUCTION,
} from './promptTemplates.js';
import { logger } from '../../config/logger.js';
import { GeminiServiceError } from './geminiErrors.js';

export interface AnalyzeDocumentInput {
  fileBuffer: Buffer;
  mimeType: string;
  extractedText?: string;
  pageImages?: Buffer[];
  acroFormFieldNames?: string[];
  pageCount: number;
  preferredLanguage?: string;
}

export async function analyzeDocumentWithGemini(
  input: AnalyzeDocumentInput
): Promise<DocumentAnalysis> {
  const promptText = buildDocumentAnalysisPrompt({
    extractedText: input.extractedText,
    acroFormFieldNames: input.acroFormFieldNames,
    pageCount: input.pageCount,
    preferredLanguage: input.preferredLanguage ?? 'en',
  });

  const parts: Part[] = [{ text: promptText }];

  if (input.pageImages && input.pageImages.length > 0) {
    for (const imgBuffer of input.pageImages) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: imgBuffer.toString('base64'),
        },
      });
    }
  } else if (
    input.mimeType === 'application/pdf' ||
    input.mimeType === 'image/jpeg' ||
    input.mimeType === 'image/png'
  ) {
    parts.push({
      inlineData: {
        mimeType: input.mimeType,
        data: input.fileBuffer.toString('base64'),
      },
    });
  }

  const rawJson = await generateStructuredJson<unknown>({
    contents: parts,
    systemInstruction: DOCUMENT_ANALYSIS_SYSTEM_INSTRUCTION,
    responseSchema: documentAnalysisResponseSchema,
  });

  const validated = DocumentAnalysisSchema.safeParse(rawJson);
  if (!validated.success) {
    const issuesSummary = validated.error.issues.slice(0, 10).map((issue) => ({
      path: issue.path.join('.') || '(root)',
      code: issue.code,
      message: issue.message,
    }));

    logger.warn(
      { issues: issuesSummary, totalIssues: validated.error.issues.length },
      'Gemini document analysis response failed Zod schema validation'
    );

    const first = issuesSummary[0];
    const detail = first ? ` at "${first.path}": ${first.message}` : '';
    throw new GeminiServiceError(
      `AI response validation failed${detail}. Please retry analysis.`,
      'GEMINI_SCHEMA_MISMATCH',
      502,
      true
    );
  }

  // Ensure unique IDs and safe defaults
  const seenFieldIds = new Set<string>();
  const normalizedFields = validated.data.fields.map((field, index) => {
    let uniqueId = field.id.trim() || `field_${index + 1}`;
    if (seenFieldIds.has(uniqueId)) {
      uniqueId = `${uniqueId}_${index + 1}`;
    }
    seenFieldIds.add(uniqueId);
    return {
      ...field,
      id: uniqueId,
      answer: null,
      status: 'unanswered' as const,
      page: Math.min(Math.max(1, field.page), Math.max(1, input.pageCount)),
    };
  });

  const seenReqIds = new Set<string>();
  const normalizedRequirements = validated.data.requirements.map((req, index) => {
    let uniqueId = req.id.trim() || `req_${index + 1}`;
    if (seenReqIds.has(uniqueId)) {
      uniqueId = `${uniqueId}_${index + 1}`;
    }
    seenReqIds.add(uniqueId);
    return {
      ...req,
      id: uniqueId,
      status: 'not_provided' as const,
      page: Math.min(Math.max(1, req.page), Math.max(1, input.pageCount)),
    };
  });

  return {
    ...validated.data,
    fields: normalizedFields,
    requirements: normalizedRequirements,
  };
}
