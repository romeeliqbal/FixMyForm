# Architecture Overview

## Monorepo Structure

- `shared/`: Zod schemas, TypeScript types, and constants shared between `client` and `server`.
- `server/`: Express REST API, Supabase integration, Multer upload validation, PDF/image processing (`pdfjs-dist`, `pdf-lib`, `sharp`), Gemini AI services (`@google/genai`), deterministic readiness engine, and PDF draft generator.
- `client/`: React + Vite SPA with Tailwind CSS, PDF.js previewer, Guided Assistant (English/Urdu), Review & Completeness dashboard, and Supabase Auth.
- `supabase/migrations/`: PostgreSQL schema, triggers, RLS policies, and private storage bucket configuration.

## Document Processing Pipeline

1. **Upload & Validation:** Client validates file type (PDF, JPG, JPEG, PNG) and size (<= 15 MB). Server re-validates MIME type, file size, and magic-byte signatures (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`) before storing in the private Supabase bucket under `<userId>/<applicationId>/<uuid><ext>`.
2. **Classification:** `documentProcessor.ts` inspects the file to classify it as `interactive_pdf` (AcroForm fields detected), `flat_pdf` (extractable text), `scanned_pdf` (low/no text), or `image` (normalized with Sharp).
3. **Async Gemini Analysis:** `POST /api/applications/:id/analyze` creates an `analysis_jobs` record and runs asynchronously through observable stages (`preparing_document` -> `extracting_content` -> `analyzing_with_gemini` -> `saving_results` -> `completed` / `failed`).
4. **Structured Validation:** Gemini returns JSON constrained by `responseSchema` and validated at runtime with `DocumentAnalysisSchema` (Zod) before persistence.
5. **Deterministic Readiness Engine:** `readinessEngine.ts` computes completeness deterministically:
   - Required fields completed: 40%
   - Format & consistency checks: 25%
   - Required supporting documents: 25%
   - Declarations & confirmations: 10%
6. **PDF Draft Generation:**
   - **Approach A (Interactive PDF):** Fills supported AcroForm fields in the original PDF using `pdf-lib`.
   - **Approach B (Flat/Scanned/Image):** Generates a clean, multi-page Answer & Checklist PDF with original page references.
