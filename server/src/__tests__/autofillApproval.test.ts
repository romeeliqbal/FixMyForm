import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { assertSessionApprovalInvariant } from '../controllers/autofillController.js';

describe('Phase 6: Review & Approval Safety Invariants', () => {
  const app = createApp();

  it('rejects session approval when destination domain/origin changes', () => {
    expect(() =>
      assertSessionApprovalInvariant({
        sessionOrigin: 'https://portal.university.edu',
        sessionStep: 1,
        approvedOrigin: 'https://phishing.other-site.com',
        stepNumber: 1,
      })
    ).toThrow(/Destination domain changed/);
  });

  it('rejects session approval when form step number changes', () => {
    expect(() =>
      assertSessionApprovalInvariant({
        sessionOrigin: 'https://portal.university.edu',
        sessionStep: 1,
        approvedOrigin: 'https://portal.university.edu',
        stepNumber: 2,
      })
    ).toThrow(/Form step changed/);
  });

  it('allows approval only when origin and step match exactly', () => {
    expect(() =>
      assertSessionApprovalInvariant({
        sessionOrigin: 'https://portal.university.edu',
        sessionStep: 1,
        approvedOrigin: 'https://portal.university.edu',
        stepNumber: 1,
      })
    ).not.toThrow();
  });

  it('blocks unauthenticated callers from viewing, approving, or cancelling sessions', async () => {
    const r1 = await request(app).get('/api/autofill/sessions/sess-1');
    const r2 = await request(app).post('/api/autofill/sessions/sess-1/approve').send({});
    const r3 = await request(app).post('/api/autofill/sessions/sess-1/cancel');
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });
});
