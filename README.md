# ApplyFlow

**Apply Smarter. Connect Faster.**

A Gmail-powered personalized job application automation SaaS web application built with React, Vite, TypeScript, Tailwind CSS v4, Radix UI primitives, Lucide icons, Recharts, and React Router.

## Features

- **Overview Dashboard** — KPI metrics, 14-day Recharts performance chart, Gmail connection & quota widget, quick actions, recent campaigns, and sending activity.
- **Companies CRM** — Search, filtering, sorting, bulk selection/actions, add/edit/delete records, loading skeletons, empty states, and a **5-step CSV Import Wizard** with email syntax validation and deduplication.
- **Email Templates** — Two-column editor with formatting toolbar, dynamic variable insertion (`{{company_name}}`, `{{hr_name}}`, `{{job_position}}`, `{{job_type}}`, `{{sender_name}}`, `{{portfolio_url}}`), missing/unknown variable warnings, and safe live preview.
- **Resume Manager** — Drag-and-drop PDF upload, versioned preview cards, default resume selection, rename/delete dialogs, and inline PDF preview modal.
- **Campaign Creation Wizard** — 6-step builder requiring **explicit user approval** before any email is queued.
- **Sending Queue** — Progress bar, live counters, pause/resume/cancel campaign actions, retry eligible failures, error-detail modal, and simulated dispatch.
- **Replies** — Gmail thread list, filtering, split-pane conversation viewer, status updates, and reply composer.
- **Analytics** — Transparent reporting separating *Accepted by Gmail*, *Delivered (not directly reported)*, *Bounced (DSN detected)*, *Failed*, and *Replied* — zero fabricated open tracking.
- **Settings** — Profile, Gmail OAuth connection card, email signature, default resume, sending preferences, notifications, security, and account management.
- **Light & Dark Themes** — Full light (`#F8FAFC` / `#FFFFFF`) and dark (`#0B0D12` / `#151923`) themes with no-flash initialization and collapsible responsive sidebar navigation.

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Architecture Note

Mock data and simulated OAuth/API calls are isolated in `src/data/mockData.ts` and `src/services/api.ts`, with client-side persistence via `localStorage` in `src/context/AppContext.tsx`. Replace the adapter methods in `src/services/api.ts` with real Google OAuth (`gmail.send`, `gmail.readonly`) and backend endpoints for production.
