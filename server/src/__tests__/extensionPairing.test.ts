import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { hashExtensionSecret } from '../middleware/extensionAuth.js';

describe('Extension Pairing & Security', () => {
  const app = createApp();

  it('hashes pairing codes and tokens deterministically with SHA-256', () => {
    const hash1 = hashExtensionSecret('fmf_ext_sample_token');
    const hash2 = hashExtensionSecret('fmf_ext_sample_token');
    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
    expect(hash1).not.toContain('fmf_ext_sample_token');
  });

  it('protects /api/extension/pair-code, /pairings, and /revoke against unauthenticated web callers', async () => {
    const r1 = await request(app).post('/api/extension/pair-code');
    const r2 = await request(app).get('/api/extension/pairings');
    const r3 = await request(app).post('/api/extension/revoke/123');
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('rejects /api/extension/status and /unpair without a valid fmf_ext_ bearer token', async () => {
    const r1 = await request(app).get('/api/extension/status');
    const r2 = await request(app)
      .post('/api/extension/unpair')
      .set('Authorization', 'Bearer invalid_token');
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r2.body.error.code).toBe('EXTENSION_UNAUTHORIZED');
  });
});
