import { describe, expect, it } from 'vitest';
import type { ExtractedField, ExtractedRequirement } from '@fixmyform/shared';
import { evaluateApplicationReadiness } from '../services/validation/readinessEngine.js';

const baseFields: ExtractedField[] = [
  {
    id: 'full_name',
    label: 'Full Name',
    type: 'text',
    required: true,
    section: 'personal_info',
    page: 1,
    instructions: null,
    explanation: { en: 'Enter full name', ur: 'پورا نام درج کریں' },
    confidence: 0.95,
    answer: 'Ayesha Khan',
    status: 'answered',
  },
  {
    id: 'email',
    label: 'Email Address',
    type: 'email',
    required: true,
    section: 'personal_info',
    page: 1,
    instructions: null,
    explanation: { en: 'Enter email', ur: 'ای میل درج کریں' },
    confidence: 0.95,
    answer: 'invalid-email',
    status: 'answered',
  },
  {
    id: 'dob',
    label: 'Date of Birth',
    type: 'date',
    required: true,
    section: 'personal_info',
    page: 1,
    instructions: null,
    explanation: { en: 'Enter DOB', ur: 'تاریخ پیدائش درج کریں' },
    confidence: 0.95,
    answer: null,
    status: 'unanswered',
  },
];

const baseReqs: ExtractedRequirement[] = [
  {
    id: 'transcript',
    name: 'Academic Transcript',
    required: true,
    evidence: 'Official transcript required on page 2',
    page: 2,
    status: 'not_provided',
  },
];

describe('evaluateApplicationReadiness', () => {
  it('detects missing required fields, invalid email, and missing documents', () => {
    const report = evaluateApplicationReadiness({
      fields: baseFields,
      requirements: baseReqs,
    });

    expect(report.completenessPercentage).toBeLessThan(100);
    expect(report.warnings.some((w) => w.category === 'missing_information')).toBe(true);
    expect(report.warnings.some((w) => w.category === 'invalid_information')).toBe(true);
    expect(report.disclaimer).toContain('does not predict admission');
  });

  it('returns 100% when all required fields, formats, and documents are valid', () => {
    const completeFields: ExtractedField[] = [
      { ...baseFields[0], answer: 'Ayesha Khan' },
      { ...baseFields[1], answer: 'ayesha@example.com' },
      { ...baseFields[2], answer: '2004-05-14' },
    ];
    const completeReqs: ExtractedRequirement[] = [
      { ...baseReqs[0], status: 'provided' },
    ];

    const report = evaluateApplicationReadiness({
      fields: completeFields,
      requirements: completeReqs,
    });

    expect(report.completenessPercentage).toBe(100);
    expect(report.warnings).toHaveLength(0);
  });
});
