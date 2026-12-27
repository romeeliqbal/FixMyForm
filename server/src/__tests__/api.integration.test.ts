import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { mapDatabaseError } from '../utils/dbError.js';

describe('API Integration Tests', () => {
  const app = createApp();

  it('GET /api/health returns service status without exposing secrets', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('fixmyform-api');
    expect(JSON.stringify(res.body)).not.toContain('GEMINI_API_KEY');
    expect(JSON.stringify(res.body)).not.toContain('AQ.Ab8RN6');
  });

  it('protects /api/applications without Bearer token', async () => {
    const res = await request(app).get('/api/applications');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/non-existent-route');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('maps missing schema table PGRST205 to 503 DATABASE_SCHEMA_NOT_INITIALIZED for initial tables', () => {
    const err = mapDatabaseError(
      {
        code: 'PGRST205',
        message: "Could not find the table 'public.applications' in the schema cache",
      },
      'listApplications'
    );
    expect(err.statusCode).toBe(503);
    expect(err.code).toBe('DATABASE_SCHEMA_NOT_INITIALIZED');
  });

  it('maps missing FixMyForm 2.0 feature tables to DATABASE_FEATURE_MIGRATION_MISSING with exact table name', () => {
    for (const tbl of [
      'public.extension_pairings',
      'public.education_records',
      'public.user_documents',
      'public.autofill_sessions',
    ]) {
      const err = mapDatabaseError(
        {
          code: 'PGRST205',
          message: `Could not find the table '${tbl}' in the schema cache`,
        },
        'testContext'
      );
      expect(err.statusCode).toBe(503);
      expect(err.code).toBe('DATABASE_FEATURE_MIGRATION_MISSING');
      expect(err.message).toContain(tbl);
      expect(err.message).toContain('007_fixmyform_2_complete_schema.sql');
    }
  });
});
