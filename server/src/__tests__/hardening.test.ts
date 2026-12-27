import { describe, expect, it } from 'vitest';
import { env } from '../config/env.js';
import { validateApplicationUrl } from '../utils/urlValidator.js';
import { isSafetyBlockedField } from '../services/autofill/fieldMatcher.js';

describe('Phase 9: Security Hardening', () => {
  it('blocks localhost in production mode while allowing it only in dev/test', () => {
    const originalEnv = env.NODE_ENV;
    try {
      env.NODE_ENV = 'production';
      expect(validateApplicationUrl('http://localhost:5173/mock').valid).toBe(false);
      expect(validateApplicationUrl('http://127.0.0.1:8080/form').valid).toBe(false);

      env.NODE_ENV = 'test';
      expect(validateApplicationUrl('http://localhost:5173/mock').valid).toBe(true);
    } finally {
      env.NODE_ENV = originalEnv;
    }
  });

  it('flags HTTP URLs as insecure while rejecting non-HTTP protocols', () => {
    const httpRes = validateApplicationUrl('http://admissions.example.edu/apply');
    expect(httpRes.valid).toBe(true);
    expect(httpRes.isInsecureHttp).toBe(true);

    expect(validateApplicationUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateApplicationUrl('chrome-extension://abc/popup.html').valid).toBe(false);
  });

  it('blocks CAPTCHA, OTP, credit card, CVV, and consent fields from autofill', () => {
    const makeField = (label: string, inputType = 'text') => ({
      fieldId: 'f',
      label,
      placeholder: '',
      helpText: '',
      name: '',
      idAttr: '',
      tagName: 'input' as const,
      inputType,
      required: true,
      options: [],
      hasExistingValue: false,
      framePath: 'main',
    });

    expect(isSafetyBlockedField(makeField('Enter CAPTCHA')).blocked).toBe(true);
    expect(isSafetyBlockedField(makeField('One-Time OTP Code')).blocked).toBe(true);
    expect(isSafetyBlockedField(makeField('Credit Card Number')).blocked).toBe(true);
    expect(isSafetyBlockedField(makeField('CVV')).blocked).toBe(true);
    expect(isSafetyBlockedField(makeField('I certify that all info is true', 'checkbox')).blocked).toBe(true);
  });
});
