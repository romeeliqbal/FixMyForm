import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import {
  COMPLETENESS_DISCLAIMER,
  type ExtractedField,
  type ExtractedRequirement,
} from '@fixmyform/shared';

export interface GeneratedDraftResult {
  buffer: Buffer;
  exportType: 'filled_pdf' | 'answer_document';
  filename: string;
  filledFieldCount: number;
  totalAcroFormFields: number;
  note: string;
}

function normalizeKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Approach A: Fill supported AcroForm fields in an interactive PDF.
 * Approach B: Generate a structured Answer & Checklist PDF when the source is flat/scanned/image.
 */
export async function generateApplicationDraft(params: {
  applicationTitle: string;
  originalBuffer: Buffer | null;
  originalMimeType: string | null;
  documentKind: string;
  fields: ExtractedField[];
  requirements: ExtractedRequirement[];
}): Promise<GeneratedDraftResult> {
  const safeBaseName =
    params.applicationTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'application';

  if (
    params.originalBuffer &&
    params.originalMimeType === 'application/pdf' &&
    params.documentKind === 'interactive_pdf'
  ) {
    try {
      const pdfDoc = await PDFDocument.load(params.originalBuffer, {
        ignoreEncryption: true,
      });
      const form = pdfDoc.getForm();
      const acroFields = form.getFields();

      if (acroFields.length > 0) {
        let filledCount = 0;

        for (const acroField of acroFields) {
          const acroNameNorm = normalizeKey(acroField.getName());
          const matched = params.fields.find(
            (f) =>
              f.answer &&
              (normalizeKey(f.id) === acroNameNorm ||
                normalizeKey(f.label) === acroNameNorm ||
                acroNameNorm.includes(normalizeKey(f.id)))
          );

          if (!matched || !matched.answer) continue;

          try {
            if (acroField instanceof PDFTextField) {
              acroField.setText(matched.answer);
              filledCount++;
            } else if (acroField instanceof PDFCheckBox) {
              const lower = matched.answer.trim().toLowerCase();
              if (lower === 'true' || lower === 'yes' || lower === 'checked') {
                acroField.check();
              } else {
                acroField.uncheck();
              }
              filledCount++;
            } else if (acroField instanceof PDFDropdown) {
              const options = acroField.getOptions();
              const exact = options.find(
                (o) => o.toLowerCase() === matched.answer!.toLowerCase()
              );
              if (exact) {
                acroField.select(exact);
                filledCount++;
              }
            } else if (acroField instanceof PDFRadioGroup) {
              const options = acroField.getOptions();
              const exact = options.find(
                (o) => o.toLowerCase() === matched.answer!.toLowerCase()
              );
              if (exact) {
                acroField.select(exact);
                filledCount++;
              }
            }
          } catch {
            // Skip individual field if PDF encoding rejects value
          }
        }

        if (filledCount > 0) {
          const pdfBytes = await pdfDoc.save();
          return {
            buffer: Buffer.from(pdfBytes),
            exportType: 'filled_pdf',
            filename: `${safeBaseName}-filled.pdf`,
            filledFieldCount: filledCount,
            totalAcroFormFields: acroFields.length,
            note: `Filled ${filledCount} of ${acroFields.length} interactive PDF fields. Please review all pages carefully before submitting.`,
          };
        }
      }
    } catch {
      // Fall through to Approach B
    }
  }

  // Approach B: Generate a clearly formatted Answer & Checklist PDF
  const answerPdfBytes = await buildAnswerDocumentPdf({
    applicationTitle: params.applicationTitle,
    fields: params.fields,
    requirements: params.requirements,
  });

  return {
    buffer: Buffer.from(answerPdfBytes),
    exportType: 'answer_document',
    filename: `${safeBaseName}-answers-draft.pdf`,
    filledFieldCount: 0,
    totalAcroFormFields: 0,
    note: 'Generated a structured Answer & Checklist PDF with page references because the original document is flat, scanned, or an image.',
  };
}

function wrapText(text: string, maxChars: number): string[] {
  const sanitized = text.replace(/[^\x20-\x7E\n]/g, ' ');
  const lines: string[] = [];
  for (const paragraph of sanitized.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      if ((current + ' ' + word).trim().length > maxChars) {
        if (current) lines.push(current);
        current = word;
      } else {
        current = current ? `${current} ${word}` : word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

async function buildAnswerDocumentPdf(params: {
  applicationTitle: string;
  fields: ExtractedField[];
  requirements: ExtractedRequirement[];
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 48;
  const lineHeight = 15;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin + 20) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  // Header
  page.drawText('FixMyForm — Application Answer Draft', {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.145, 0.388, 0.922),
  });
  y -= 22;

  for (const line of wrapText(params.applicationTitle, 72)) {
    page.drawText(line, {
      x: margin,
      y,
      size: 13,
      font: fontBold,
      color: rgb(0.067, 0.094, 0.153),
    });
    y -= 18;
  }

  page.drawText(`Generated: ${new Date().toISOString().split('T')[0]}`, {
    x: margin,
    y,
    size: 9,
    font: fontRegular,
    color: rgb(0.392, 0.455, 0.545),
  });
  y -= 22;

  // Disclaimer box
  for (const line of wrapText(COMPLETENESS_DISCLAIMER, 88)) {
    ensureSpace(14);
    page.drawText(line, {
      x: margin,
      y,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.392, 0.455, 0.545),
    });
    y -= 12;
  }
  y -= 14;

  // Fields Section
  ensureSpace(24);
  page.drawText('Confirmed Form Answers', {
    x: margin,
    y,
    size: 12,
    font: fontBold,
    color: rgb(0.067, 0.094, 0.153),
  });
  y -= 18;

  for (const field of params.fields) {
    ensureSpace(46);
    const labelHeader = `[Page ${field.page}] ${field.label}${field.required ? ' *' : ''}`;
    for (const line of wrapText(labelHeader, 80)) {
      ensureSpace(lineHeight);
      page.drawText(line, {
        x: margin,
        y,
        size: 10,
        font: fontBold,
        color: rgb(0.067, 0.094, 0.153),
      });
      y -= lineHeight;
    }

    const answerText =
      field.answer && field.answer.trim().length > 0
        ? field.answer.trim()
        : '(Not answered)';

    for (const line of wrapText(`Answer: ${answerText}`, 84)) {
      ensureSpace(lineHeight);
      page.drawText(line, {
        x: margin + 10,
        y,
        size: 10,
        font: fontRegular,
        color:
          field.answer && field.answer.trim().length > 0
            ? rgb(0.1, 0.1, 0.1)
            : rgb(0.6, 0.2, 0.2),
      });
      y -= lineHeight;
    }
    y -= 8;
  }

  // Supporting Documents Section
  if (params.requirements.length > 0) {
    y -= 10;
    ensureSpace(30);
    page.drawText('Supporting Documents Checklist', {
      x: margin,
      y,
      size: 12,
      font: fontBold,
      color: rgb(0.067, 0.094, 0.153),
    });
    y -= 18;

    for (const req of params.requirements) {
      ensureSpace(24);
      const statusLabel = req.status.replace(/_/g, ' ').toUpperCase();
      const reqLine = `- [Page ${req.page}] ${req.name} (${req.required ? 'Required' : 'Optional'}) — Status: ${statusLabel}`;
      for (const line of wrapText(reqLine, 84)) {
        ensureSpace(lineHeight);
        page.drawText(line, {
          x: margin,
          y,
          size: 9.5,
          font: fontRegular,
          color: rgb(0.067, 0.094, 0.153),
        });
        y -= lineHeight;
      }
    }
  }

  return pdfDoc.save();
}
