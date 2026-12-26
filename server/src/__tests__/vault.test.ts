import { describe, expect, it, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import {
  decryptSensitiveValue,
  encryptSensitiveValue,
  maskSensitiveValue,
} from '../utils/encryption.js';
import { calculateProfileCompleteness } from '../controllers/vaultController.js';

describe('Personal Information Vault', () => {
  beforeAll(() => {
    if (!env.VAULT_ENCRYPTION_KEY) {
      env.VAULT_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    }
  });

  it('encrypts, decrypts, and masks sensitive values (CNIC, passport, DOB)', () => {
    const cnic = '35202-1234567-1';
    const encrypted = encryptSensitiveValue(cnic);
    expect(encrypted).not.toContain(cnic);
    expect(encrypted.startsWith('enc:v1:')).toBe(true);
    expect(decryptSensitiveValue(encrypted)).toBe(cnic);
    expect(maskSensitiveValue(cnic)).toBe('••••••••••67-1');
  });

  it('calculates profile completeness without forcing optional or sensitive fields', () => {
    const result = calculateProfileCompleteness({
      profile: {
        full_name: 'Ayesha Khan',
        nationality: 'Pakistani',
        email: 'ayesha@example.com',
        phone: '+923001234567',
        country: 'Pakistan',
        city: 'Lahore',
        postal_address: '123 Main St',
        references_list: [],
      },
      educationCount: 1,
      employmentCount: 1,
    });

    expect(result.percentage).toBe(100);
    expect(result.missingSections).toHaveLength(0);
  });

  it('blocks unauthenticated access to all /api/vault endpoints', async () => {
    const app = createApp();
    const res1 = await request(app).get('/api/vault/profile');
    const res2 = await request(app).post('/api/vault/education').send({});
    const res3 = await request(app).post('/api/vault/profile/reveal');
    expect(res1.status).toBe(401);
    expect(res2.status).toBe(401);
    expect(res3.status).toBe(401);
  });
});
