import { describe, expect, it } from 'vitest';
import { verifyFileSignature } from '../middleware/upload.js';
import { mapGeminiError } from '../services/gemini/geminiErrors.js';

describe('Upload magic-byte signature verification', () => {
  it('accepts valid PDF header', () => {
    const buf = Buffer.from('%PDF-1.7\n...');
    expect(verifyFileSignature(buf, 'application/pdf')).toBe(true);
  });

  it('rejects spoofed PDF header', () => {
    const buf = Buffer.from('MZ\x90\x00not a pdf');
    expect(verifyFileSignature(buf, 'application/pdf')).toBe(false);
  });

  it('accepts valid PNG and JPEG headers', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    expect(verifyFileSignature(png, 'image/png')).toBe(true);
    expect(verifyFileSignature(jpg, 'image/jpeg')).toBe(true);
  });
});

describe('Gemini error mapping', () => {
  it('maps rate limit errors as retryable', () => {
    const mapped = mapGeminiError(new Error('429 Too Many Requests'));
    expect(mapped.code).toBe('GEMINI_RATE_LIMITED');
    expect(mapped.isRetryable).toBe(true);
  });

  it('maps API key errors as non-retryable', () => {
    const mapped = mapGeminiError(new Error('API_KEY_INVALID'));
    expect(mapped.code).toBe('GEMINI_AUTH_ERROR');
    expect(mapped.statusCode).toBe(401);
    expect(mapped.isRetryable).toBe(false);
  });

  it('maps 403 free-tier access denied errors', () => {
    const mapped = mapGeminiError(new Error('403 PERMISSION_DENIED: Free tier not enabled'));
    expect(mapped.code).toBe('GEMINI_ACCESS_DENIED');
    expect(mapped.statusCode).toBe(403);
    expect(mapped.isRetryable).toBe(false);
  });

  it('maps 404 model not found errors', () => {
    const mapped = mapGeminiError(new Error('404 NOT_FOUND: models/gemini-3.5-flash-lite is not found'));
    expect(mapped.code).toBe('GEMINI_MODEL_UNAVAILABLE');
    expect(mapped.statusCode).toBe(502);
    expect(mapped.isRetryable).toBe(false);
  });
});
