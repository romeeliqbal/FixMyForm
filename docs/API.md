# REST API Reference

All endpoints under `/api/*` (except `GET /api/health`) require a valid Supabase Auth JWT in the `Authorization: Bearer <token>` header. Every resource is ownership-verified against `req.user.id`.

## Health

- `GET /api/health` — Returns service health, `geminiConfigured`, and `supabaseConfigured` booleans.

## Profile

- `GET /api/profile` — Get current user's profile and preferred language.
- `PUT /api/profile` — Update `fullName` or `preferredLanguage` (`en` | `ur`).

## Applications

- `POST /api/applications` — Create a new application (`{ title, documentType? }`).
- `GET /api/applications` — List all applications owned by the authenticated user.
- `GET /api/applications/:id` — Get application details, uploaded documents, and latest analysis job.
- `DELETE /api/applications/:id` — Delete an application and its stored files.

## Documents

- `POST /api/documents/upload` — Multipart upload (`file`, `applicationId`). Validates MIME type, size (<= 15 MB), and magic bytes.
- `GET /api/documents/:id` — Get document metadata and a short-lived signed preview URL.
- `DELETE /api/documents/:id` — Delete document from storage and database.

## Analysis & Explanations

- `POST /api/applications/:id/analyze` — Queue an async Gemini analysis job (HTTP 202).
- `GET /api/jobs/:jobId` — Poll analysis job status and stage.
- `GET /api/applications/:id/fields` — Get extracted fields merged with user answers.
- `GET /api/applications/:id/requirements` — Get extracted supporting document requirements.
- `PUT /api/applications/:id/requirements/:reqId` — Update requirement status (`not_provided`, `provided`, `verified`, `not_applicable`).
- `POST /api/fields/explain` — Generate an on-demand plain-language explanation in `en` or `ur`.

## Answers, Validation & Readiness

- `PUT /api/applications/:id/answers/:fieldId` — Save or update an answer and recompute completeness.
- `POST /api/applications/:id/validate` — Run deterministic validation + optional Gemini semantic consistency check.
- `GET /api/applications/:id/readiness` — Get deterministic completeness score, breakdown, warnings, and review items.

## PDF Generation

- `POST /api/applications/:id/generate` — Generate a filled PDF (Approach A) or structured Answer & Checklist PDF (Approach B).
- `GET /api/applications/:id/exports` — List generated drafts with signed download URLs.
