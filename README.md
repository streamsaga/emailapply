# ApplyFlow

**Apply Smarter. Connect Faster.**

A full-stack Gmail-powered personalized job application automation platform, organized into cleanly separated deployable folders.

## Repository Structure

```text
EmailproJ/
├── frontend/     # React + Vite + TypeScript SaaS app (deploy on Vercel)
├── server/       # Express API + BullMQ email worker (deploy on Render)
├── supabase/     # PostgreSQL migrations & Row Level Security (RLS)
├── render.yaml   # Render blueprint (API web service + background worker)
└── README.md
```

## Environment Setup

Copy the example files and fill in your real credentials (**never commit `.env` files**):

```bash
cp frontend/.env.example frontend/.env
cp server/.env.example server/.env
```

- **Frontend (`frontend/.env`):** `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- **Backend & Worker (`server/.env`):** `PORT`, `NODE_ENV`, `CLIENT_URL`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `TOKEN_ENCRYPTION_KEY`, `REDIS_URL`.

## Database Migration

Apply [supabase/migrations/0001_initial_schema.sql](supabase/migrations/0001_initial_schema.sql) in your Supabase SQL Editor or via `supabase db push`.

## Local Development

```bash
# Terminal 1 — Frontend
cd frontend
npm install
npm run dev

# Terminal 2 — Backend API
cd server
npm install
npm run dev

# Terminal 3 — Email Worker (requires Redis + Supabase)
cd server
npm run worker:dev
```

## Automated Tests

Tests strictly mock Gmail/external APIs and never send real emails:

```bash
cd server
npm test
```

## Production Deployment

- **Frontend (Vercel):** Import the repo, set **Root Directory** to `frontend` (uses `frontend/vercel.json`, build: `npm run build`, output: `dist`), and configure `VITE_*` env vars.
- **Backend API & Email Worker (Render):** Deploy using [render.yaml](render.yaml) (`rootDir: server` for both `applyflow-api` and `applyflow-email-worker`, health check at `/health`).
- **Database & Storage:** Supabase PostgreSQL + private `resumes` bucket.
- **Queue:** Managed Redis (`REDIS_URL`).

## Security Highlights

- Gmail refresh/access tokens encrypted at rest with **AES-256-GCM**.
- OAuth `state` signed with **HMAC-SHA256** and time-limited for CSRF protection.
- Direct client access to `gmail_accounts` blocked via RLS; backend enforces Supabase JWT auth and `user_id` ownership checks.
- MIME builder forbids CC/BCC and multiple recipients per message.
- Unknown send outcomes are **never blindly retried**.
