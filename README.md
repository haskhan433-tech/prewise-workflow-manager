# Prewise Request Workflow Manager

A full-stack workflow demo for creating, submitting, reviewing, and tracking business requests. Built with Next.js App Router, TypeScript, Zod, and Tailwind CSS.

## What it demonstrates

- Creator and Reviewer actions with a centralized backend transition table.
- Server-side input validation and structured `400`, `401`, `403`, `404`, `409`, `502`, and `503` errors.
- Ownership checks: Creators can edit or cancel only their own requests; reviewers can approve or reject submitted requests.
- A status history with actor, role, timestamp, and optional decision note.
- Optional Supabase/PostgreSQL persistence. By default, it runs with seeded in-memory demo data.
- Optional Gemini structured extraction for turning rough notes into a validated request draft. Extraction is a helper; the user reviews and edits the fields before creating a request.
- Responsive dashboard, status filters, sample personas, and visible API actions for a walkthrough.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The app starts in memory-demo mode without external services.

To use persistent storage, create a Supabase project, run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor, and configure `STORAGE_DRIVER=supabase` along with the server-side Supabase values from `.env.example`. Never expose the service-role key with a `NEXT_PUBLIC_` variable or commit it.

To enable extraction, set `GEMINI_API_KEY` on the server. `GEMINI_MODEL` is optional and defaults to `gemini-2.5-flash`. The extraction feature sends the notes to Google Gemini. Do not paste personal, confidential, or production data into this demo.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `STORAGE_DRIVER` | No | Defaults to memory; set to `supabase` to opt into persistence. |
| `SUPABASE_URL` | No | Supabase project URL; enables PostgreSQL persistence when used with the service-role key. |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Server-only key used by the API routes to access the `workflow_requests` table. |
| `GEMINI_API_KEY` | No | Server-only Gemini API key for structured request extraction. |
| `GEMINI_MODEL` | No | Gemini model name; defaults to `gemini-2.5-flash`. |

By default, the dashboard reports **In-memory demo** and state resets when the server restarts or scales. Supabase is used only when explicitly selected and configured. If the Gemini key is absent, users can still create requests manually and extraction is clearly disabled.

## Workflow rules

| From | To | Actor | Rule |
| --- | --- | --- | --- |
| Draft | Submitted | Creator | Submit own request for review |
| Draft | Cancelled | Creator | Cancel own request before approval |
| Submitted | Approved | Reviewer | Approve submitted request |
| Submitted | Rejected | Reviewer | Reject submitted request |
| Submitted | Cancelled | Creator | Withdraw own request before approval |

Approved, Rejected, and Cancelled are terminal. Illegal transitions return `409 Conflict`; a valid transition attempted by the wrong role returns `403 Forbidden`.

## API

Mutating workflow endpoints accept `x-user-id: creator-1`, `creator-2`, or `reviewer-1` for the assessment demo:

- `GET /api/health` reports the active storage and extraction configuration.
- `GET /api/users` lists the sample personas.
- `GET /api/requests?status=Submitted` retrieves and filters requests.
- `POST /api/requests` creates a validated Draft.
- `GET /api/requests/:id` retrieves one request.
- `PATCH /api/requests/:id` edits a Creator's own Draft.
- `POST /api/requests/:id/transition` validates a workflow transition.
- `POST /api/extract` converts rough notes into schema-validated JSON using Gemini.

### Demo identity limitation

The actor selector and `x-user-id` header are assessment personas, **not real authentication**. Anyone who can reach the demo can select a sample identity, so this is not suitable for confidential data or production use. A production rollout would replace the demo registry with authenticated users and enforce role/ownership from verified server-side sessions.

## Deployment

This is a server-rendered Next.js app, so deploy it as a Node web service rather than a static export.

For Render, connect the public GitHub repository as a Web Service and use:

- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Health check path: `/api/health`

Set the Supabase and Gemini values in the host's environment settings if you want persistence and AI extraction. Keep all keys server-only. Free web services can sleep and in-memory demo data resets on restart; configure Supabase before relying on persistent request data.

## Design decisions

- The PRD allows an in-memory store and says local setup should not require extra infrastructure. The repository defaults to memory, while the optional Supabase adapter uses the same request shape when explicitly selected and configured.
- Workflow transition rules are centralized in `src/lib/workflow.ts` and called from the service layer, not just hidden in the UI.
- Gemini output is requested in JSON form and parsed again with Zod before it reaches the client. The client never receives the API key.
- Demo personas make the role flows easy to show; they are explicitly documented as a simulation rather than authentication.
- Generated request descriptions remain editable and are shown for human review before saving.
