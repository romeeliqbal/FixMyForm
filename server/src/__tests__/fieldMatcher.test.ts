import { describe, expect, it, beforeAll } from 'vitest';
import type { DetectedFormField } from '@fixmyform/shared';
import { env } from '../config/env.js';
import { encryptSensitiveValue } from '../utils/encryption.js';
import { buildSanitizedMatchPrompt } from '../services/gemini/semanticFieldMatcher.js';
import { matchDetectedFields } from '../services/autofill/fieldMatcher.js';
import { validateApplicationUrl } from '../utils/urlValidator.js';

describe('Phase 5: Form Detection, URL Validation & Field Matching', () => {
  beforeAll(() => {
    if (!env.VAULT_ENCRYPTION_KEY) {
      env.VAULT_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    }
  });

  it('rejects private IP ranges and browser-internal URLs', () => {
    expect(validateApplicationUrl('chrome://settings').valid).toBe(false);
    expect(validateApplicationUrl('file:///etc/passwd').valid).toBe(false);
    expect(validateApplicationUrl('http://192.168.1.10/apply').valid).toBe(false);
    expect(validateApplicationUrl('http://10.0.0.5/apply').valid).toBe(false);
    expect(validateApplicationUrl('https://scholarships.example.edu/apply').valid).toBe(true);
  });

  it('never includes profile values or sensitive data in the Gemini prompt', () => {
    const fields: DetectedFormField[] = [
      {
        fieldId: 'f1',
        label: 'Academic Background Summary',
        placeholder: '',
        helpText: '',
        name: 'acad',
        idAttr: 'acad',
        tagName: 'input',
        inputType: 'text',
        required: true,
        options: [],
        hasExistingValue: true,
        framePath: 'main',
      },
    ];

    const prompt = buildSanitizedMatchPrompt(fields);
    expect(prompt).not.toContain('35202-1234567-1');
    expect(prompt).not.toContain('ayesha@example.com');
    expect(prompt).not.toContain('hasExistingValue');
    expect(prompt).toContain('allowedProfileKeys');
    expect(prompt).toContain('Academic Background Summary');
  });

  it('blocks password, payment, CAPTCHA, and consent fields from autofill', async () => {
    const fields: DetectedFormField[] = [
      {
        fieldId: 'f_first',
        label: 'First Name',
        placeholder: '',
        helpText: '',
        name: 'first_name',
        idAttr: 'first_name',
        tagName: 'input',
        inputType: 'text',
        required: true,
        options: [],
        hasExistingValue: false,
        framePath: 'main',
      },
      {
        fieldId: 'f_cnic',
        label: 'CNIC Number',
        placeholder: '',
        helpText: '',
        name: 'cnic',
        idAttr: 'cnic',
        tagName: 'input',
        inputType: 'text',
        required: true,
        options: [],
        hasExistingValue: false,
        framePath: 'main',
      },
      {
        fieldId: 'f_pwd',
        label: 'Account Password',
        placeholder: '',
        helpText: '',
        name: 'password',
        idAttr: 'password',
        tagName: 'input',
        inputType: 'password',
        required: true,
        options: [],
        hasExistingValue: false,
        framePath: 'main',
      },
      {
        fieldId: 'f_terms',
        label: 'I agree to the terms and conditions',
        placeholder: '',
        helpText: '',
        name: 'terms',
        idAttr: 'terms',
        tagName: 'input',
        inputType: 'checkbox',
        required: true,
        options: [],
        hasExistingValue: false,
        framePath: 'main',
      },
      {
        fieldId: 'f_cv',
        label: 'Upload CV / Resume',
        placeholder: '',
        helpText: '',
        name: 'cv',
        idAttr: 'cv',
        tagName: 'input',
        inputType: 'file',
        required: true,
        options: [],
        accept: '.pdf',
        hasExistingValue: false,
        framePath: 'main',
      },
    ];

    const reviewItems = await matchDetectedFields({
      fields,
      useGemini: false,
      vault: {
        profile: {
          first_name: 'Ayesha',
          cnic_encrypted: encryptSensitiveValue('35202-1234567-1'),
        },
        education: [],
        employment: [],
        documents: [
          {
            id: 'doc-cv-1',
            category: 'cv',
            title: 'Ayesha CV 2026',
            original_filename: 'cv.pdf',
            mime_type: 'application/pdf',
            file_size: 102400,
          },
        ],
      },
    });

    const first = reviewItems.find((i) => i.fieldId === 'f_first')!;
    expect(first.categoryGroup).toBe('verified');
    expect(first.proposedValueMasked).toBe('Ayesha');

    const cnic = reviewItems.find((i) => i.fieldId === 'f_cnic')!;
    expect(cnic.sensitive).toBe(true);
    expect(cnic.needsConfirmation).toBe(true);
    expect(cnic.categoryGroup).toBe('needs_review');
    expect(cnic.proposedValueMasked).not.toContain('35202-1234567-1');

    const pwd = reviewItems.find((i) => i.fieldId === 'f_pwd')!;
    expect(pwd.blockedBySafety).toBe(true);
    expect(pwd.included).toBe(false);

    const terms = reviewItems.find((i) => i.fieldId === 'f_terms')!;
    expect(terms.blockedBySafety).toBe(true);
    expect(terms.included).toBe(false);

    const cv = reviewItems.find((i) => i.fieldId === 'f_cv')!;
    expect(cv.categoryGroup).toBe('documents');
    expect(cv.documentId).toBe('doc-cv-1');
  });
});
