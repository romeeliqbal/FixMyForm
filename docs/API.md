# REST API Reference

Web endpoints authenticate with a Supabase Auth JWT (`Authorization: Bearer <jwt>`). Extension endpoints accept a revocable extension bearer token (`Authorization: Bearer fmf_ext_<token>`).

## Health
- `GET /api/health`

## Personal Information Vault
- `GET /api/vault/profile` — Get masked profile, education, employment, and completeness.
- `PUT /api/vault/profile` — Update profile fields (encrypts DOB, CNIC, passport at rest).
- `POST /api/vault/profile/reveal` — Explicitly decrypt and return sensitive fields for editing.
- `POST /api/vault/education`, `PUT /api/vault/education/:id`, `DELETE /api/vault/education/:id`
- `POST /api/vault/experience`, `PUT /api/vault/experience/:id`, `DELETE /api/vault/experience/:id`

## Document Vault
- `GET /api/vault/documents` — List documents with short-lived signed preview URLs.
- `POST /api/vault/documents` — Upload PDF/JPG/JPEG/PNG (validated by size + magic-byte signature).
- `PUT /api/vault/documents/:id` — Rename, recategorize, or update metadata.
- `POST /api/vault/documents/:id/replace` — Replace underlying file securely.
- `GET /api/vault/documents/:id/download` — Get a 5-minute signed download URL.
- `DELETE /api/vault/documents/:id` — Delete document from storage and database.

## Chrome Extension Pairing
- `POST /api/extension/pair-code` — Generate a 5-minute single-use pairing code (web auth).
- `POST /api/extension/pair` — Exchange single-use pairing code for a revocable extension token.
- `GET /api/extension/pairings`, `POST /api/extension/revoke/:id` — List/revoke pairings (web auth).
- `GET /api/extension/status`, `POST /api/extension/unpair` — Check status or self-unpair (extension auth).

## Autofill, Review & History
- `POST /api/autofill/validate-url` — Validate HTTP/HTTPS URL (blocks private IPs & browser internals; never fetches the URL).
- `POST /api/autofill/analyze` — Match detected form fields deterministically + via sanitized Gemini metadata matching.
- `GET /api/autofill/sessions/:id` — Fetch session and grouped review items.
- `POST /api/autofill/sessions/:id/approve` — Enforce origin + step match, log approval, and return approved fill instructions.
- `POST /api/autofill/sessions/:id/complete` — Record fill completion summary.
- `POST /api/autofill/sessions/:id/cancel` — Cancel session.
- `GET /api/autofill/history`, `DELETE /api/autofill/history/:id` — View or delete autofill history.
- `GET /api/dashboard/summary` — Profile completeness, document count, recent sessions & activity.

## Legacy PDF Form Analyzer
- `POST/GET /api/applications`, `GET/DELETE /api/applications/:id`
- `POST /api/documents/upload`, `GET/DELETE /api/documents/:id`
- `POST /api/applications/:id/analyze`, `GET /api/jobs/:jobId`, `GET /api/applications/:id/fields`, `GET /api/applications/:id/requirements`
- `PUT /api/applications/:id/answers/:fieldId`, `POST /api/applications/:id/validate`, `GET /api/applications/:id/readiness`
- `POST /api/applications/:id/generate`, `GET /api/applications/:id/exports`
