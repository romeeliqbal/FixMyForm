import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { generateApplicationDraft } from '../services/pdf/pdfGenerator.js';
import type { ExtractedField, ExtractedRequirement } from '@fixmyform/shared';

describe('PDF Draft Generator', () => {
  const fields: ExtractedField[] = [
    {
      id: 'full_name',
      label: 'Full Name',
      type: 'text',
      required: true,
      section: 'personal',
      page: 1,
      instructions: null,
      explanation: { en: 'Full name', ur: 'پورا نام' },
      confidence: 0.99,
      answer: 'Bilal Ahmed',
      status: 'answered',
    },
  ];
  const requirements: ExtractedRequirement[] = [
    {
      id: 'cnic',
      name: 'CNIC Copy',
      required: true,
      evidence: 'Copy of CNIC required',
      page: 1,
      status: 'provided',
    },
  ];

  it('fills interactive AcroForm PDF fields (Approach A)', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    const form = doc.getForm();
    const nameField = form.createTextField('full_name');
    nameField.addToPage(page, { x: 50, y: 300, width: 200, height: 24 });
    const pdfBytes = await doc.save();

    const result = await generateApplicationDraft({
      applicationTitle: 'Test Scholarship',
      originalBuffer: Buffer.from(pdfBytes),
      originalMimeType: 'application/pdf',
      documentKind: 'interactive_pdf',
      fields,
      requirements,
    });

    expect(result.exportType).toBe('filled_pdf');
    expect(result.filledFieldCount).toBe(1);

    const loaded = await PDFDocument.load(result.buffer);
    expect(loaded.getForm().getTextField('full_name').getText()).toBe('Bilal Ahmed');
  });

  it('generates structured Answer & Checklist PDF for flat/scanned forms (Approach B)', async () => {
    const result = await generateApplicationDraft({
      applicationTitle: 'Scanned University Form',
      originalBuffer: null,
      originalMimeType: 'image/jpeg',
      documentKind: 'image',
      fields,
      requirements,
    });

    expect(result.exportType).toBe('answer_document');
    expect(result.buffer.subarray(0, 4).toString()).toBe('%PDF');
  });
});
