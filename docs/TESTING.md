# Testing Guide

## Test Suites

- **Shared Unit Tests:** Zod schema validation (`shared/src/__tests__/schemas.test.ts`).
- **Server Unit & Integration Tests:**
  - Deterministic readiness & completeness scoring (`server/src/__tests__/readinessEngine.test.ts`)
  - Magic-byte upload signature verification & Gemini error mapping (`server/src/__tests__/uploadAndErrors.test.ts`)
  - Approach A & Approach B PDF generation (`server/src/__tests__/pdfGenerator.test.ts`)
  - Express API auth, health, and 404 integration tests (`server/src/__tests__/api.integration.test.ts`)
- **Client Component Tests:**
  - GuidedAssistant English/Urdu switching and label rendering (`client/src/__tests__/GuidedAssistant.test.tsx`)
- **Playwright E2E Tests:**
  - Landing page, auth navigation, and protected route redirect (`tests/e2e/app.spec.ts`)

## Running Tests

```bash
# Run all unit and integration tests across workspaces
npm test

# Typecheck all workspaces
npm run typecheck

# Lint client and server
npm run lint

# Run Playwright E2E tests
npx playwright install chromium
npm run test:e2e
```
