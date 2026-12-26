import { describe, expect, it } from 'vitest';
import {
  DocumentAnalysisSchema,
  CreateApplicationSchema,
  UpdateAnswerSchema,
} from '../index.js';

describe('Shared Zod Schemas', () => {
  it('validates a structured DocumentAnalysis payload', () => {
    const sample = {
      documentType: 'scholarship_application',
      documentTitle: 'National Merit Scholarship',
      language: 'English',
      summary: 'Scholarship application for undergraduate students.',
      sections: [{ id: 'personal_info', title: 'Personal Information', page: 1 }],
      fields: [
        {
          id: 'full_name',
          label: 'Full Name',
          type: 'text',
          required: true,
          section: 'personal_info',
          page: 1,
          instructions: 'Write your full legal name.',
          explanation: {
            en: 'Write your full name as shown on your ID.',
            ur: 'اپنا پورا نام لکھیں جیسا کہ آپ کے شناختی کارڈ پر ہے۔',
          },
          confidence: 0.96,
          options: null,
          answer: null,
          status: 'unanswered',
        },
      ],
      requirements: [
        {
          id: 'income_cert',
          name: 'Income Certificate',
          required: true,
          evidence: 'Attach attested income certificate.',
          page: 2,
          status: 'not_provided',
        },
      ],
      deadlines: [
        { label: 'Submission Deadline', date: '2026-10-15', page: 1, evidence: null },
      ],
      warnings: [],
    };

    const result = DocumentAnalysisSchema.safeParse(sample);
    expect(result.success).toBe(true);
  });

  it('rejects invalid CreateApplicationSchema title', () => {
    const result = CreateApplicationSchema.safeParse({ title: 'A' });
    expect(result.success).toBe(false);
  });

  it('allows nullable answerValue in UpdateAnswerSchema', () => {
    const result = UpdateAnswerSchema.safeParse({ answerValue: null });
    expect(result.success).toBe(true);
  });
});
