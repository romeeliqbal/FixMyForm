# Setup & Deployment Guide

## 1. Prerequisites

- Node.js 22+ (tested on Node v24.18.0)
- npm 10+
- Desktop Google Chrome (for the Manifest V3 extension)
- A Supabase project
- A Google Gemini API key (Free Tier supported via `gemini-3.5-flash-lite`)

## 2. Environment Variables

### Backend (`server/.env`)

Copy `.env.example` to `server/.env` and configure:

```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_STORAGE_BUCKET=fixmyform-documents
MAX_FILE_SIZE_MB=15
VAULT_ENCRYPTION_KEY=
EXTENSION_ID=
```

- Generate `VAULT_ENCRYPTION_KEY` (64-char hex): `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

### Frontend (`client/.env`)

Copy `client/.env.example` to `client/.env` (publishable keys only — **never** place secret keys in `client/.env`):

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_API_URL=/api
```

## 3. Supabase Database Migrations

Run the following SQL files in order inside your Supabase **SQL Editor**:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_grant_table_privileges.sql`
3. `supabase/migrations/003_remove_urdu_constraints.sql`
4. `supabase/migrations/004_personal_info_vault.sql`
5. `supabase/migrations/005_document_vault.sql`
6. `supabase/migrations/006_extension_pairing_and_autofill.sql`

## 4. Running Locally & Loading the Extension

```bash
npm install
npm run build -w shared
npm run build -w extension
npm run dev
```

Load `extension/dist/` via `chrome://extensions` → **Developer mode** → **Load unpacked**, then pair using a single-use code generated on `/settings`.
