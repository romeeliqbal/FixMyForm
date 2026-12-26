import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { UpdateVaultDocumentSchema } from '@fixmyform/shared';
import { verifyFileSignature } from '../middleware/upload.js';

describe('Document Vault', () => {
  it('blocks unauthenticated access to all /api/vault/documents endpoints', async () => {
    const app = createApp();
    const listRes = await request(app).get('/api/vault/documents');
    const uploadRes = await request(app).post('/api/vault/documents');
    const dlRes = await request(app).get('/api/vault/documents/doc-1/download');
    const delRes = await request(app).delete('/api/vault/documents/doc-1');

    expect(listRes.status).toBe(401);
    expect(uploadRes.status).toBe(401);
    expect(dlRes.status).toBe(401);
    expect(delRes.status).toBe(401);
  });

  it('validates update payload and rejects spoofed file signatures', () => {
    const validUpdate = UpdateVaultDocumentSchema.safeParse({
      title: 'Updated Transcript',
      category: 'transcript',
      metadata: { issuer: 'NUST' },
    });
    expect(validUpdate.success).toBe(true);

    const invalidCategory = UpdateVaultDocumentSchema.safeParse({
      category: 'executable_script',
    });
    expect(invalidCategory.success).toBe(false);

    const spoofedPng = Buffer.from('<html>not a png</html>');
    expect(verifyFileSignature(spoofedPng, 'image/png')).toBe(false);
  });
});
