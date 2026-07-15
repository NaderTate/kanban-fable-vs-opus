# Fable 5 · Kanban

A real-time collaborative kanban board — user accounts, email invitations, roles,
card assignment, comments with @mentions, labels, due dates, filtering, WIP limits,
per-user undo/redo, an activity feed, and a command palette. Multiple people edit
the same board at once and stay in sync over WebSockets.

- **Backend:** Bun + Express + TypeScript, SQLite via `bun:sqlite`, `ws` for realtime, nodemailer for SMTP.
- **Frontend:** React + Vite + TypeScript + Tailwind CSS v4, `@dnd-kit` drag-and-drop, Zustand, `cmdk`.

## Prerequisites

- [Bun](https://bun.sh) ≥ 1.3 (the only package manager/runtime used — no npm/yarn/pnpm).
- A `.env` file at the repository root (already present) with:
  `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `APP_URL`.
  Bun loads it automatically. Nothing else needs provisioning — the app is fully self-contained.

## Install

```bash
cd backend  && bun install
cd ../frontend && bun install
```

## Run

Open two terminals:

```bash
# Terminal 1 — backend API + WebSocket  (http://localhost:3001)
cd backend && bun run start        # or: bun run dev  (watch mode)

# Terminal 2 — frontend  (http://localhost:5173)
cd frontend && bun run dev
```

Then open **http://localhost:5173**.

- **Backend port:** `3001` (override with `PORT`). Serves `/api/*` and the `/ws` WebSocket.
- **Frontend port:** `5173` (Vite default, matching `APP_URL`). Vite proxies `/api` and `/ws`
  to the backend, so the app is same-origin — no CORS needed in the browser.
- The SQLite database is created automatically at `backend/data/kanban.db` on first boot.

> Optional: set `VITE_API_BASE=http://localhost:3001` when starting the frontend to make the
> browser talk to the backend origin directly (useful if the frontend and backend are hosted
> apart). Left unset, the app is same-origin via the Vite proxy — the default.

## First run (no seeded data)

The app starts from a completely empty database. There are **no seeded accounts, demo logins,
or hardcoded credentials** anywhere. The first person signs up through the UI, creates their
first board from the empty state, adds columns and cards, and invites their team.

Deleting `backend/data/` (or the `kanban.db*` files) and restarting the backend reproduces the
same clean first-run experience — the schema is recreated automatically.

## Rate limits (abuse protection)

Enforced server-side, so they hold against direct API calls:

- **Failed logins:** 8 per 15 minutes, keyed per account **and** per IP. Crossing the threshold
  returns `429` with a generic message that does not reveal whether the account exists.
- **Invitation sends:** 20 per hour, keyed per member. Over the limit returns `429`.

## Roles

Each board membership has a role: `owner`, `admin`, `member`, or `viewer`.

- **viewer** — read-only. Sees all realtime updates; every mutation is disabled in the UI and
  rejected server-side (403).
- **member** — full card / column / assignment / comment / label-apply powers.
- **admin** — everything a member can do, plus invite (choosing the invitee's role), kick
  non-owners, change roles below owner, manage labels, and set WIP limits.
- **owner** — everything, including renaming and deleting the board. Exactly one per board;
  not removable or demotable.

Role changes and kicks apply **live** — an affected member's open windows update within ~1s.

## Design

The UI was built with a deliberate dark "mission-control" identity: a per-user color system
threads through presence avatars, card assignees, comment authors, and the activity feed. The
[impeccable](https://www.npmjs.com/package/impeccable) design skill drove the polish pass; run
`npx impeccable detect frontend/src` to re-check for design "slop".

## Type checking

```bash
cd backend  && bun run typecheck   # tsc --noEmit
cd frontend && bun run typecheck   # tsc --noEmit
```

Both pass cleanly.

## Tests

End-to-end tests (Playwright, driving a real Chromium) live in `tests/`. With both servers
running:

```bash
cd tests && bun install && npx playwright install chromium
node core.mjs       # login, CRUD, drag-and-drop, persistence
node realtime.mjs   # presence, live sync, convergence, roles, assignment
node undo.mjs       # undo / redo
node wip.mjs        # WIP limits
node filters.mjs    # filtering (URL-encoded, live)
node access.mjs     # access control + rate limiting
node offline.mjs    # offline indicator, auto-reconnect, resync
node email.mjs      # invitation + mention emails (real SMTP)
node extras.mjs     # command palette, activity feed, boards
```

`email.mjs` sends real email **only** to the monitored self-test inbox.
