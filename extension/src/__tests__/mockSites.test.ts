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

  it('skips password fields during scanning so credentials are never read', () => {
    document.body.innerHTML = loadFixture('controlled-and-auth.html');
    const scan = scanActivePage();

    expect(scan.fields.some((f) => f.inputType === 'password')).toBe(false);
    expect(scan.fields.some((f) => f.name === 'fullName')).toBe(true);
  });

  it('executes scanActivePage cleanly in an isolated serialized function scope (no external closures)', () => {
    document.body.innerHTML = `
      <div>
        <label for="dyn_email">Email</label>
        <input id="dyn_email" name="email" type="email" required />
      </div>
    `;

    // Simulate chrome.scripting.executeScript({ func: scanActivePage }) serialization
    const serializedFn = new Function(`return (${scanActivePage.toString()})();`);
    const scan = serializedFn();
    expect(scan.fields).toHaveLength(1);
    expect(scan.fields[0].label).toBe('Email');
    expect(scan.fields[0].inputType).toBe('email');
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
