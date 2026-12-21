# Setup & Deployment Guide

## 1. Prerequisites

- Node.js 22+ (tested on Node v24.18.0)
- npm 10+
- A Supabase project
- A Google Gemini API key

## 2. Environment Variables

### Backend (`server/.env`)

Copy `.env.example` to `server/.env` and fill in your credentials:

```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
SUPABASE_STORAGE_BUCKET=fixmyform-documents
MAX_FILE_SIZE_MB=15
```

### Frontend (`client/.env`)

Create `client/.env` (only public Supabase keys — **never** put `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `client/.env`):

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_API_URL=/api
```

## 3. Supabase Database & Storage Setup

1. Open your Supabase project's **SQL Editor**.
2. Run the migration script in `supabase/migrations/001_initial_schema.sql`.
3. This creates:
   - Tables: `profiles`, `applications`, `documents`, `extracted_fields`, `answers`, `requirements`, `analysis_jobs`, `exports`
   - Row Level Security (RLS) policies on every table
   - Auto-profile creation trigger on `auth.users`
   - Private storage bucket `fixmyform-documents` with user-scoped RLS policies

## 4. Running Locally

```bash
npm install
npm run build -w shared
npm run dev
```

## 5. Production Deployment

- **Frontend (Vercel):** Deploy `client/` with `vercel.json`. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_URL` (pointing to your deployed backend `/api` URL).
- **Backend (Render / Railway):** Deploy `server/` using `render.yaml` or `npm run build && npm run start -w server`. Set all backend environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLIENT_URL`).
