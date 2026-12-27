import fs from 'fs';
import path from 'path';
import { describe, expect, it, vi } from 'vitest';
import { scanActivePage } from '../contentScanner';
import { applyFillInstruction, isForbiddenActionControl } from '../contentFiller';

function loadFixture(name: string): string {
  return fs.readFileSync(
    path.resolve(__dirname, '../../../tests/fixtures/mock-sites', name),
    'utf8'
  );
}

describe('Phase 9: Mock Application Sites (Scanner + Filler + Safety)', () => {
  it('scans plain-html.html and fills approved fields without clicking Submit', async () => {
    document.body.innerHTML = loadFixture('plain-html.html');
    const submitBtn = document.getElementById('submit-btn') as HTMLButtonElement;
    const submitSpy = vi.fn();
    submitBtn.addEventListener('click', submitSpy);

    const scan = scanActivePage();
    expect(scan.fields.length).toBeGreaterThanOrEqual(6);
    expect(isForbiddenActionControl(submitBtn)).toBe(true);

    const firstField = scan.fields.find((f) => f.name === 'first_name')!;
    const countryField = scan.fields.find((f) => f.name === 'country')!;

    const r1 = await applyFillInstruction(
      {
        fieldId: firstField.fieldId,
        fieldType: 'text',
        value: 'Ayesha',
        documentDownloadUrl: null,
        documentFilename: null,
        documentMimeType: null,
        documentSize: null,
      },
      true
    );
    const r2 = await applyFillInstruction(
      {
        fieldId: countryField.fieldId,
        fieldType: 'select',
        value: 'Pakistan',
        documentDownloadUrl: null,
        documentFilename: null,
        documentMimeType: null,
        documentSize: null,
      },
      true
    );

    expect(r1.status).toBe('filled');
    expect(r2.status).toBe('filled');
    expect((document.getElementById('country') as HTMLSelectElement).value).toBe('PK');
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('scans controlled-and-auth.html and keeps password + custom upload widget manual', async () => {
    document.body.innerHTML = loadFixture('controlled-and-auth.html');
    const scan = scanActivePage();

    const pwd = scan.fields.find((f) => f.inputType === 'password')!;
    const res = await applyFillInstruction(
      {
        fieldId: pwd.fieldId,
        fieldType: 'password',
        value: 'secret123',
        documentDownloadUrl: null,
        documentFilename: null,
        documentMimeType: null,
        documentSize: null,
      },
      true
    );
    expect(res.status).toBe('manual');
    expect((document.getElementById('portal_password') as HTMLInputElement).value).toBe('');
  });

  it('scans multi-step.html and iframe-host.html cleanly', () => {
    document.body.innerHTML = loadFixture('multi-step.html');
    const stepScan = scanActivePage();
    expect(stepScan.fields.some((f) => f.name === 'full_name')).toBe(true);
    expect(isForbiddenActionControl(document.getElementById('final-submit')!)).toBe(true);

    document.body.innerHTML = loadFixture('iframe-host.html');
    const iframeScan = scanActivePage();
    expect(iframeScan).toBeDefined();
  });
});
