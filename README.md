# Prewise Request Approval Workflow Manager

Full-stack role-based request approval application built with **Next.js (App Router)**, **TypeScript**, **Zod**, and **Tailwind CSS** to satisfy every requirement in `Full_Stack_Assignment_PRD.docx`.

## Architecture & Separation of Concerns

- **`src/lib/types.ts`**: Shared TypeScript domain interfaces (`User`, `WorkflowRequest`, `Role`, `RequestStatus`).
- **`src/lib/workflow.ts`**: Centralized state machine (`validateStatusTransition`, `getPermittedActionsForRole`, `getAllowedTargets`) that owns both allowed state edges and required actor roles (`Creator` vs `Reviewer`).
- **`src/lib/schemas.ts`**: Strict Zod `.strict()` payload schemas rejecting missing fields, short inputs, unknown fields, and unauthorized status overrides at creation time.
- **`src/lib/users.ts`**: Server-side user registry (`creator-1`, `creator-2`, `reviewer-1`) resolving `x-user-id` headers and rejecting role spoofing (`401 Unauthorized`).
- **`src/lib/store.ts`**: Zero-infrastructure repository backed by `globalThis` singleton in-memory storage, pre-seeded with realistic requests across workflow states.
- **`src/lib/requestService.ts`**: Business logic layer enforcing RBAC, draft editing rules, workflow transitions, and immutable audit history records.
- **`src/app/api/**`**: Thin App Router API handlers (`GET/POST /api/requests`, `GET/PATCH /api/requests/[id]`, `POST /api/requests/[id]/transition`, `GET /api/users`, `GET /api/health`) returning structured HTTP `200`, `201`, `400`, `401`, `403`, `404`, and `409` responses.
- **`src/components/WorkflowConsole.tsx`**: Responsive UI with role switcher, status filtering, draft creation & inline editing, transition actions, audit timeline, and a Live Backend API Inspection Log to prove guardrail enforcement directly in the browser.

## Status Workflow Rules

| From | Target | Allowed Role | Behavior |
| :--- | :--- | :--- | :--- |
| `Draft` | `Submitted` | `Creator` | Moves request to pending review |
| `Draft` | `Cancelled` | `Creator` | Cancels draft before submission |
| `Submitted` | `Approved` | `Reviewer` | Approves submitted request (terminal) |
| `Submitted` | `Rejected` | `Reviewer` | Rejects submitted request (terminal) |
| `Submitted` | `Cancelled` | `Creator` | Withdraws request prior to approval |

`Approved`, `Rejected`, and `Cancelled` are terminal states. Attempting to cancel an `Approved` request returns HTTP `409 Conflict` (`INVALID_TRANSITION`). Attempting a cross-role action (such as `Creator` approving or `Reviewer` creating/cancelling) returns HTTP `403 Forbidden`.

## Local Setup

```bash
npm install
npm test
npm run typecheck
npm run build
npm start
```

Open `http://localhost:3000`. No external database or environment variables are required to run locally.

## API Contract Quick Reference

Include `x-user-id` (`creator-1`, `creator-2`, or `reviewer-1`) on mutating endpoints:

- `GET /api/requests?status=Submitted`
- `POST /api/requests` `{ "title": "...", "description": "..." }`
- `PATCH /api/requests/:id` `{ "title": "..." }` (Creator, `Draft` only)
- `POST /api/requests/:id/transition` `{ "targetStatus": "Submitted", "note": "..." }`

## Assumptions & Design Decisions

1. **In-Memory Storage Without External Infrastructure:** Per PRD Sections 8 and 9, state uses a `globalThis`-pinned in-memory repository so reviewers can run `npm run dev` immediately without Postgres/Docker setup, while isolating persistence behind `requestStore` so swapping to Supabase/PostgreSQL requires touching only one module.
2. **Server-Side Identity Resolution:** Demo RBAC uses `x-user-id` resolved against `DEMO_USERS` rather than trusting client-supplied role strings; claiming a mismatched `x-user-role` fails with `401 Unauthorized`.
3. **Cancellation Before Approval:** `Draft` and `Submitted` requests can move to `Cancelled` by a `Creator`. Once a `Reviewer` marks a request `Approved` or `Rejected`, it becomes immutable to protect audit integrity.
4. **Test Coverage:** Automated Vitest tests (`test/workflow.test.ts`) verify all four PRD User Stories, Zod input rejection, header spoofing, role permissions, invalid state transitions, and HTTP error classes.
