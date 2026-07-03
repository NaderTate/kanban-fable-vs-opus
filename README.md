# Opus 4.8 · Kanban

A real‑time collaborative kanban board with accounts, email invitations, roles,
card assignment, comments with @mentions, labels, due dates, filtering, WIP
limits, per‑user undo/redo, an activity feed, and a command palette.

Everything runs self‑contained on one machine — Bun + Express + SQLite on the
backend, React + Vite + Tailwind on the frontend. No external database, no
Docker, no cloud services.

---

## Prerequisites

- **[Bun](https://bun.sh)** ≥ 1.1 (the only package manager/runtime used here).
- A `.env` file at the repo root with SMTP + app settings (see `.env.example`).
  It is already present in this checkout. Bun auto‑loads it; the backend also
  reads the repo‑root `.env` explicitly so it works no matter which directory
  you start it from.

## Install

```bash
# from the repo root
cd backend  && bun install
cd ../frontend && bun install
```

## Run (two terminals)

**Backend** — Express API + WebSocket server on **port 4319**:

```bash
cd backend
bun run src/index.ts        # or: bun run start  (bun run dev for --watch)
# → [kanban] backend listening on http://localhost:4319
```

**Frontend** — Vite dev server on **port 5174**:

```bash
cd frontend
bun run dev
# → http://localhost:5174/
```

Then open **http://localhost:5174** and sign up — the first account is created
through the UI like any other. There are **no seeded accounts or demo logins**.

> **Ports.** The frontend serves on **5174** and the backend on **4319** (Vite
> proxies `/api` and `/ws` to it). 5174 was chosen over Vite's default 5173 so
> this build can run alongside a sibling build already using 5173; `APP_URL` in
> `.env` matches the frontend port so invitation/@mention deep links resolve
> correctly. To run on a different port, set `FRONTEND_PORT` (and update
> `APP_URL` to match) / `BACKEND_PORT`.

## Quality gate

```bash
cd backend  && bunx tsc --noEmit   # clean
cd frontend && bunx tsc --noEmit   # clean
```

---

## Environment (`.env`)

| Key | Purpose |
| --- | --- |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | SMTP credentials for sending mail |
| `EMAIL_FROM` | Sender address for invitations & mention notifications |
| `APP_URL` | Frontend base URL (`http://localhost:5173`) used to build links |
| `BACKEND_PORT` *(optional)* | Backend port (default `4319`) |
| `DB_PATH` *(optional)* | SQLite file path (default `backend/kanban.db`) |

Email is used **only** for board invitations and @mention notifications, exactly
as specified. Nothing else is emailed.

## Clean first run / resetting

The schema is created automatically on boot. To reproduce a completely fresh
first‑run experience, stop the backend and delete the database:

```bash
rm backend/kanban.db backend/kanban.db-wal backend/kanban.db-shm
```

Restart the backend and the schema is recreated empty — sign up, create your
first board from the empty state, and go.

## Rate limits (abuse protection)

Enforced server‑side (so they hold against direct API calls), sliding‑window,
in memory:

- **Failed logins** — 5 per 15 minutes, keyed **per account** *and* **per IP**.
  A 6th attempt returns **HTTP 429** with a generic message that does not reveal
  whether the account exists.
- **Invitation sends** — 20 per hour, keyed **per inviting member** → **429**.

The client surfaces 429 responses as a toast, never a crash.

## Roles

Each board membership carries a role: `owner`, `admin`, `member`, or `viewer`.

| Capability | viewer | member | admin | owner |
| --- | :---: | :---: | :---: | :---: |
| View board & realtime updates | ✓ | ✓ | ✓ | ✓ |
| Create/edit/move cards & columns, assign, apply labels, comment | | ✓ | ✓ | ✓ |
| Invite, kick non‑owners, change roles (below owner), manage labels, set WIP limits | | | ✓ | ✓ |
| Rename / delete the board | | | | ✓ |

The board creator is its **owner** (exactly one; not removable or demotable).
Role changes and kicks apply **live** — a demoted member's windows flip to the
reduced power set within a second, and a kicked member is locked out immediately.
Enforcement is server‑side on every REST and WebSocket path; hidden buttons are
never the access control.

---

## Architecture

The backend is the **single serialization point**. Every mutation is an
authenticated REST call → the server validates auth + membership + role for that
board → writes SQLite synchronously → broadcasts the resulting **authoritative
entity state** (idempotent upsert/delete) over WebSocket to everyone viewing the
board. Clients apply optimistic patches, reconcile against the REST response, and
apply broadcasts idempotently.

- **Convergence (last‑write‑wins)** falls out for free: the server processes
  writes in order and re‑broadcasts canonical state, so every client ends up
  identical.
- **Optimistic UI**: local actions render immediately; on rejection or a dropped
  connection the change rolls back and an error toast appears.
- **Offline**: the WebSocket client detects a lost connection, shows an offline
  indicator, auto‑reconnects with backoff, and re‑subscribes — which replays a
  fresh snapshot for a full resync.
- **Presence**: the WebSocket hub tracks who is viewing each board and broadcasts
  the live set; a heartbeat prunes dead connections.
- **Undo/redo** are per‑user client stacks that dispatch the *inverse* of an
  action back through the normal mutation pipeline, so they persist, sync, and
  converge like any other change — and appear in the activity feed marked
  `undo`/`redo`.

### Stack

- **Backend** — Bun, Express, TypeScript, `bun:sqlite`, `ws`, `nodemailer`,
  `Bun.password` (argon2id) for password hashing, session tokens for auth.
- **Frontend** — React, Vite, TypeScript, Tailwind CSS, `zustand` (store),
  `@dnd-kit` (drag & drop), `sonner` (toasts), `cmdk` (command palette),
  `date-fns`, `lucide-react`.

### Layout

```
backend/src
  index.ts          Express app + HTTP server + WebSocket
  db.ts             SQLite open + idempotent schema migration
  auth.ts           hashing, sessions, requireAuth
  permissions.ts    membership resolution + requireBoard(role)
  ws.ts             WebSocket hub: auth, subscribe, presence, snapshot, broadcast
  serialize.ts      row → DTO + board snapshot
  ratelimit.ts      sliding-window limiters
  email.ts          nodemailer transport + HTML templates
  routes/           auth, boards, columns, cards, assignments, cardLabels,
                    labels, comments, members, invitations, cardActivity
frontend/src
  store.ts          zustand store: auth, board state, optimistic + undo/redo,
                    realtime apply
  lib/              api client, ws client, url sync, positions, mentions, theme…
  components/       board, columns, cards, modal, dialogs, palette, feed…
```

## Design

The interface is built on a deliberate visual identity — a Bricolage Grotesque /
Hanken Grotesk type pairing, an indigo‑violet brand palette, a light/dark themed
token system, per‑user avatar colors, and designed secondary states (empty
board, loading, offline, locked‑out, invite‑accept, toasts, and the HTML
invitation email). The [impeccable](https://impeccable.dev) design skill was used
during the build; `npx impeccable detect frontend/src` reports no anti‑patterns.
