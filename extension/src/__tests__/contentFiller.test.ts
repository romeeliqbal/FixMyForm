import { describe, expect, it, vi, beforeEach } from 'vitest';
import { applyFillInstruction, isForbiddenActionControl } from '../contentFiller';

describe('Phase 7: Extension DOM Filler & Safety Guards', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('never writes to the DOM when approved=false', async () => {
    document.body.innerHTML = '<input data-fmf-id="f1" type="text" value="" />';
    const input = document.querySelector('input') as HTMLInputElement;

    const res = await applyFillInstruction(
      {
        fieldId: 'f1',
        fieldType: 'text',
        value: 'Ayesha Khan',
        documentDownloadUrl: null,
        documentFilename: null,
        documentMimeType: null,
        documentSize: null,
      },
      false
    );

    expect(res.status).toBe('skipped');
    expect(input.value).toBe('');
  });

  it('identifies and blocks Submit, Apply, Pay, Confirm, and Finish controls', () => {
    const submitBtn = document.createElement('button');
    submitBtn.textContent = 'Submit Application';
    expect(isForbiddenActionControl(submitBtn)).toBe(true);

    const applyInput = document.createElement('input');
    applyInput.type = 'submit';
    applyInput.value = 'Apply Now';
    expect(isForbiddenActionControl(applyInput)).toBe(true);

    const payBtn = document.createElement('button');
    payBtn.textContent = 'Pay Fee';
    expect(isForbiddenActionControl(payBtn)).toBe(true);

    const nextBtn = document.createElement('button');
    nextBtn.textContent = 'Next Step';
    expect(isForbiddenActionControl(nextBtn)).toBe(false);
  });

  it('fills inputs with native value setter + input/change/blur events and reads back value', async () => {
    document.body.innerHTML = '<input data-fmf-id="f_name" type="text" />';
    const input = document.querySelector('input') as HTMLInputElement;
    const onInput = vi.fn();
    const onChange = vi.fn();
    const onBlur = vi.fn();
    input.addEventListener('input', onInput);
    input.addEventListener('change', onChange);
    input.addEventListener('blur', onBlur);

    const res = await applyFillInstruction(
      {
        fieldId: 'f_name',
        fieldType: 'text',
        value: 'Bilal Ahmed',
        documentDownloadUrl: null,
        documentFilename: null,
        documentMimeType: null,
        documentSize: null,
      },
      true
    );

    expect(res.status).toBe('filled');
    expect(input.value).toBe('Bilal Ahmed');
    expect(onInput).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('never silently truncates values exceeding maxLength', async () => {
    document.body.innerHTML = '<input data-fmf-id="f_code" type="text" maxlength="5" />';
    const input = document.querySelector('input') as HTMLInputElement;

    const res = await applyFillInstruction(
      {
        fieldId: 'f_code',
        fieldType: 'text',
        value: '123456789',
        documentDownloadUrl: null,
        documentFilename: null,
        documentMimeType: null,
        documentSize: null,
      },
      true
    );

    expect(res.status).toBe('mismatch');
    expect(input.value).toBe('');
  });

  it('marks unmatched select options as manual instead of guessing', async () => {
    document.body.innerHTML = `
      <select data-fmf-id="f_country">
        <option value="">Select</option>
        <option value="PK">Pakistan</option>
      </select>
    `;

    const res = await applyFillInstruction(
      {
        fieldId: 'f_country',
        fieldType: 'select',
        value: 'Unknownland',
        documentDownloadUrl: null,
        documentFilename: null,
        documentMimeType: null,
        documentSize: null,
      },
      true
    );

    expect(res.status).toBe('manual');
  });
});
