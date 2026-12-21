import { Type, type Schema } from '@google/genai';

export const documentAnalysisResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    documentType: {
      type: Type.STRING,
      description:
        'Normalized document category such as scholarship_application, university_admission, financial_aid, job_application, or other_official_form.',
    },
    documentTitle: {
      type: Type.STRING,
      description: 'Title of the form as written on the document.',
    },
    language: {
      type: Type.STRING,
      description: 'Primary language of the original document (e.g., English, Urdu).',
    },
    summary: {
      type: Type.STRING,
      description: 'Plain-language summary of what this form is for.',
    },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          page: { type: Type.INTEGER },
        },
        required: ['id', 'title', 'page'],
      },
    },
    fields: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          type: {
            type: Type.STRING,
            enum: [
              'text',
              'textarea',
              'date',
              'number',
              'email',
              'phone',
              'select',
              'checkbox',
              'declaration',
            ],
          },
          required: { type: Type.BOOLEAN },
          section: { type: Type.STRING },
          page: { type: Type.INTEGER },
          instructions: { type: Type.STRING, nullable: true },
          explanation: {
            type: Type.OBJECT,
            properties: {
              en: { type: Type.STRING },
              ur: { type: Type.STRING },
            },
            required: ['en', 'ur'],
          },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            nullable: true,
          },
          confidence: { type: Type.NUMBER },
        },
        required: [
          'id',
          'label',
          'type',
          'required',
          'section',
          'page',
          'explanation',
          'confidence',
        ],
      },
    },
    requirements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          required: { type: Type.BOOLEAN },
          evidence: { type: Type.STRING },
          page: { type: Type.INTEGER },
        },
        required: ['id', 'name', 'required', 'evidence', 'page'],
      },
    },
    deadlines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          date: { type: Type.STRING },
          page: { type: Type.INTEGER },
          evidence: { type: Type.STRING, nullable: true },
        },
        required: ['label', 'date', 'page'],
      },
    },
    warnings: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'documentType',
    'documentTitle',
    'language',
    'summary',
    'sections',
    'fields',
    'requirements',
    'deadlines',
    'warnings',
  ],
};

export const fieldExplanationResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    explanation: { type: Type.STRING },
    whatIsNeeded: { type: Type.STRING },
    neutralExample: { type: Type.STRING, nullable: true },
  },
  required: ['explanation', 'whatIsNeeded'],
};

export const consistencyCheckResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fieldId: { type: Type.STRING, nullable: true },
          fieldLabel: { type: Type.STRING, nullable: true },
          message: { type: Type.STRING },
          suggestion: { type: Type.STRING },
        },
        required: ['message', 'suggestion'],
      },
    },
  },
  required: ['issues'],
};
