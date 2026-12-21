import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';
import { logger } from '../../config/logger.js';

export type DocumentKind = 'interactive_pdf' | 'flat_pdf' | 'scanned_pdf' | 'image';

export interface ProcessedDocument {
  kind: DocumentKind;
  pageCount: number;
  extractedText: string;
  acroFormFieldNames: string[];
  normalizedBuffer: Buffer;
  normalizedMimeType: string;
}

export async function processDocumentBuffer(
  buffer: Buffer,
  mimeType: string
): Promise<ProcessedDocument> {
  if (mimeType === 'image/jpeg' || mimeType === 'image/png') {
    const normalizedBuffer = await sharp(buffer)
      .rotate()
      .resize({ width: 2000, withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();

    return {
      kind: 'image',
      pageCount: 1,
      extractedText: '',
      acroFormFieldNames: [],
      normalizedBuffer,
      normalizedMimeType: 'image/jpeg',
    };
  }

  // PDF Processing
  let acroFormFieldNames: string[] = [];
  let pageCount = 1;

  try {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    pageCount = pdfDoc.getPageCount();
    const form = pdfDoc.getForm();
    const fields = form.getFields();
    acroFormFieldNames = fields.map((f) => f.getName()).filter(Boolean);
  } catch (err) {
    logger.warn({ err }, 'pdf-lib failed to inspect PDF form fields');
  }

  let extractedText = '';
  let totalCharacters = 0;

  try {
    const uint8 = new Uint8Array(buffer);
    const loadingTask = pdfjsLib.getDocument({
      data: uint8,
      useSystemFonts: true,
      disableFontFace: true,
    });
    const pdf = await loadingTask.promise;
    pageCount = pdf.numPages;

    const pageTexts: string[] = [];
    const maxPagesToExtract = Math.min(pageCount, 30);

    for (let pageNum = 1; pageNum <= maxPagesToExtract; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const strings = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean);
      const pageText = strings.join(' ').trim();
      totalCharacters += pageText.length;
      if (pageText.length > 0) {
        pageTexts.push(`[Page ${pageNum}]\n${pageText}`);
      }
    }

    extractedText = pageTexts.join('\n\n');
  } catch (err) {
    logger.warn({ err }, 'pdfjs-dist failed to extract PDF text');
  }

  let kind: DocumentKind = 'flat_pdf';
  if (acroFormFieldNames.length > 0) {
    kind = 'interactive_pdf';
  } else if (totalCharacters < 40) {
    kind = 'scanned_pdf';
  }

  return {
    kind,
    pageCount,
    extractedText,
    acroFormFieldNames,
    normalizedBuffer: buffer,
    normalizedMimeType: 'application/pdf',
  };
}
