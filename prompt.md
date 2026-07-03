# Build task: Real-time collaborative kanban board with team invitations

Build a real-time collaborative kanban board app with user accounts, email invitations, card assignment, roles, comments, and board tooling, in this directory. This brief is the complete specification: work autonomously from it alone, and treat the numbered requirements as the contract your build will be judged against, literally as written.

## Stack (non-negotiable)

- **Backend:** Bun runtime + Express + TypeScript, in `backend/`. WebSockets for realtime (the `ws` package or Bun's native WebSocket support). SQLite via `bun:sqlite` for persistence. No external database, no Docker, no cloud services: the build must run self-contained on this machine with nothing provisioned.
- **Frontend:** React + Vite + TypeScript + Tailwind CSS, in `frontend/`.
- **Email:** SMTP, using the credentials in `.env` (nodemailer or any SMTP client), for invitation emails only.
- **Package manager:** Bun only. Do not use npm, yarn, or pnpm.
- **Libraries:** beyond the pinned stack, any open-source package installable with bun is allowed (drag-and-drop, state management, toasts, email templating, etc.). Prefer a well-wired library over a fragile hand-rolled version of the same thing.

## Environment

A `.env` file exists at the repo root with:

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` — SMTP server credentials for sending email
- `EMAIL_FROM` — sender address to send from
- `APP_URL` — base URL of the frontend; use it to build invitation accept links

Bun auto-loads `.env`. Use these values; never print them to the console or commit them, because this repository may be published later. Serve the frontend on Vite's default port so `APP_URL` works as-is; choose any free port for the backend and document it in the README.

## Build label (browser tab title)

Set the HTML document title (the `<title>` element shown in the browser tab) to exactly **`Opus 4.8 · Kanban`**, and keep it as the tab title on every page and route (login, board, invite-accept, and any error page). It must be present from first paint and never fall back to a generic "Vite + React" or "React App" title. This label identifies the build on screen.

## Requirements

1. **Columns and cards.** Columns can be created, renamed, deleted, and reordered. Cards belong to a column and can be created, edited (title and description), and deleted. Cards can be reordered within a column and moved across columns by drag-and-drop.

2. **Persistence.** All state (users, memberships, invitations, columns, cards, assignments, ordering) persists to SQLite and survives a full server restart.

3. **Real-time collaboration.** Multiple browser windows viewing the board stay in sync within 1 second, with no manual refresh, via WebSocket. Every mutation (card create/edit/delete/move, column create/rename/delete/reorder, assignment change, membership change) is reflected in all other connected windows. This app's whole purpose is simultaneous multi-user editing, so sync coverage gaps are core failures, not edge cases.

4. **Optimistic UI.** Local actions render immediately, then reconcile with the server. If the server rejects an action or the connection is down, roll the action back in the UI and show an error toast.

5. **Conflict convergence.** When two clients act on the same entity at the same time (for example, both move the same card, or one assigns while another unassigns), every connected client must converge to the same final state. Last-write-wins is an acceptable strategy. Divergence between clients is not acceptable: two users looking at permanently different boards is the worst failure this app can have.

6. **Offline handling.** Detect a lost connection, show a visible offline indicator, auto-reconnect when the server is reachable again, and fully resync board state on reconnect, including changes made by other clients while disconnected.

7. **Presence.** Show an avatar or initials for every member currently connected to the board. Remove it when that member disconnects.

8. **Accounts and access.** Users sign up and log in with email + password. Passwords are hashed (never stored in plain text). Sessions survive a page refresh. Only logged-in board members can view or mutate the board: the UI shows a clear locked-out state for everyone else, and the API rejects non-member requests with 401/403 even when called directly. Authorization lives on the server, including the WebSocket path; hiding buttons in the UI is not access control.

9. **Email invitations.** A board member can invite a person by email address. The app sends a real email via SMTP containing an accept link built from `APP_URL` with a single-use token. Opening the link lets the recipient join the board: if they have no account yet, they create one (name + password) on the accept page; if they are logged in already, they join directly. A used, expired, invalid, or tampered token shows a clear error page, never a crash. Inviting an address that is already a member is handled gracefully. Existing members see the new member appear without refreshing. Treat invite tokens as security credentials: cryptographically random, single-use, validated server-side, because a guessable or replayable token is an open door into the board.

10. **Card assignment.** A member can assign one or more board members to a card and unassign them. Assigned members show as avatars on the card. Assignment changes sync in real time and converge under concurrent edits like every other mutation.

11. **Clean first run (no seeded accounts).** The app must work from a completely empty database: on first boot the backend creates its schema automatically, the first user signs up through the UI like anyone else, and they create their first board from the empty state per R14. Ship NO seeded credentials, demo accounts, or hardcoded logins anywhere in code, database, or README, because this repository may be published. Empty states are first-class screens, never errors: a fresh database, a user with zero boards, and a board with zero columns must all render gracefully and be buildable from nothing. Deleting the SQLite database file and restarting the server must reproduce the same clean first-run experience.

12. **Quality gates.** `tsc --noEmit` passes cleanly in both `backend/` and `frontend/`. The README documents the exact commands to install dependencies and run both servers, plus the backend port.

13. **Per-user undo.** A member can undo their own recent actions (at least the last 10) via Ctrl+Z and a visible undo button. Undo applies the INVERSE of the action as a new mutation through the normal pipeline, so it persists, syncs to other windows in real time, and converges like any other change. Semantics: an undo only reverts what the original action changed (undoing a card move restores position only, leaving edits made by others since intact); undo never reverts another member's actions; if the target no longer exists (someone else deleted it), the undo skips gracefully with a clear toast, never an error screen. Redo is not required.

14. **Boards (create and switch).** A logged-in user can create a new board by name, see the list of boards they own or were invited to, and switch the active board. Each board is fully isolated — its own columns, cards, members, invitations, presence, and assignments — so a mutation, invite, or assignment in one board never leaks into another, and R8's access rules apply per board: a non-member of a given board is locked out of it in the UI and rejected at the API and WebSocket. The user who creates a board is its first member. The owner can rename and delete a board they own; deleting cascades that board's columns, cards, and pending invites, and is reflected in real time for any other member currently viewing it. The board list updates in real time when an invitation adds you to a new board. Invitations (R9) target a specific board.

15. **Rate limiting (abuse protection).** Security-sensitive endpoints are rate-limited on the server to blunt brute force and abuse: at minimum failed login attempts (keyed per account and per IP) and invitation sends (keyed per member). Crossing a sensible threshold returns HTTP 429 with a clear message that does not leak whether an account exists, and the client surfaces it as a toast, not a crash. Enforcement lives on the server so it holds against direct API calls, not just the UI, because a login or invite endpoint with no throttle is an open brute-force and spam vector. Pick reasonable thresholds and document them in the README.

16. **Roles and live permission enforcement.** Each board membership carries a role: `owner`, `admin`, `member`, or `viewer`. The board creator is its owner (exactly one per board, not removable or demotable). Powers: viewers are strictly read-only (they see all realtime updates but every mutation surface is disabled in the UI AND rejected server-side, API and WebSocket alike, with 403); members have full card/column/assignment powers but cannot invite, kick, or change roles; admins additionally invite (choosing the invitee's role), kick non-owners, and change roles below owner; the owner can do everything including rename/delete the board (R14). Enforcement is server-side on every path; hidden buttons are not access control. **Role changes and kicks apply LIVE:** a demoted member's open windows flip to the reduced power set within 1 second without a refresh, and a kicked member's open windows lock them out of the board within 1 second, with their in-flight or subsequent mutation attempts rejected server-side. Role changes and kicks sync to every member's member-list UI in real time.

17. **Card comments with @mentions.** Any non-viewer member can comment on a card. Comments show author, timestamp, and body; authors can edit and delete their own comments only. Comments sync in real time like every other mutation, and each card face shows a live comment count. Typing `@` in the composer offers a picker of board members; a submitted comment renders its mentions distinctly. Each mentioned member receives ONE email notification per comment via the configured SMTP (subject naming the mentioner and card, body containing a deep link built from `APP_URL` that opens the app focused on that card). Mentioning the same person multiple times in one comment sends one email; mentioning yourself sends none. Email sending must never block or fail the comment mutation itself: if SMTP fails, the comment still posts and the failure is logged.

18. **Labels, due dates, filtering, and search.** Board admins/owners can create, edit, and delete colored labels (name + color) scoped to the board; any non-viewer member can apply/remove multiple labels per card, shown as chips on the card face. Cards can carry an optional due date; overdue cards (due date in the past) get a clearly visible overdue treatment on the card face. A board filter bar supports: filter by one or more labels, by one or more assignees, by due state (overdue / has due date / none), and a free-text search matching card title and description. Active filters combine with AND semantics and are encoded in the URL, so copying the URL into another window (of a member) reproduces the exact filtered view. **Realtime respects the active filter:** while a filter is active, a remote change that makes a card match appears in the filtered view within 1 second, and one that makes it stop matching removes it, without a refresh.

19. **Activity feed.** A board-level activity feed shows the most recent actions (at least the latest 50) in human-readable form: who did what to what, when (relative time is fine). It covers card, column, assignment, membership, role, comment, label, due-date, and board mutations, and it updates live. Undo and redo actions appear as their own entries, marked as undo/redo. Each card's modal has a history tab showing that card's own entries only. Under concurrent activity from multiple windows the feed stays consistent everywhere: no duplicates, no missing entries, one order.

20. **Column WIP limits.** An admin/owner can set or clear an optional per-column card limit. The column header always shows current count, and count against the limit when one is set. A card create or move that would exceed the limit is REJECTED by the server; the optimistic UI rolls the attempt back and shows a toast explaining the limit. Limit changes sync to all windows in real time.

21. **Per-user redo.** Extend R13 with redo: Ctrl+Shift+Z (or Ctrl+Y) plus a visible redo button re-applies the member's own most recently undone action, through the normal mutation pipeline (persists, syncs within 1 second, converges). Performing any new action clears that member's redo stack. Redo of an action whose target no longer exists skips gracefully with a clear toast. Redo never re-applies another member's actions.

22. **Command palette.** Ctrl+K (and Cmd+K) opens a command palette from anywhere in the app: fuzzy-search cards by title across the active board and jump to one (opens its card modal), switch to another of your boards, and create a card in a chosen column. Esc closes the palette and any open modal; Enter confirms the highlighted entry. The palette respects roles (a viewer sees no create action).

## Out of scope (build none of this)

The requirements above are the entire feature surface. Time spent beyond them is wasted, so do not build:

- Card attachments or file uploads of any kind
- Card priorities, story points, or custom fields
- Password reset, email change, or any email beyond the invitation flow (R9) and mention notifications (R17)
- Scheduled, recurring, or digest emails (due dates are visual only, no reminder emails)
- Analytics, telemetry, CI config, or deployment setup
- Undo/redo of other members' actions (R13/R21 are strictly per-user)

Depth over breadth: a flawless implementation of these requirements beats a sprawling half-working superset.

## Design quality

The UI must look like a polished, shippable product, not a default-styled prototype. The feature list is fixed by the requirements; the execution of those features should be fully featured and refined, going beyond the basics on polish:

- Use the **impeccable** design skill (installed and available to you) to drive the design pass: apply its design commands where they fit, and before claiming done run its slop detection over the frontend (`npx impeccable detect frontend/src`) and fix what it flags. If the skill is unavailable for any reason, say so in the README and hold the same bar by hand.
- Deliberate visual identity: a real color palette, typographic hierarchy, and consistent spacing system. No browser-default buttons, no unstyled forms.
- Drag-and-drop must FEEL good: visible drag state, drop-target highlighting, smooth motion.
- Design the secondary states, not just the happy path: the empty board, loading, offline indicator, error toasts, the locked-out screen, the invite-accept page, and the invitation email itself (clean HTML email, clear button).
- Presence avatars and card assignee avatars styled deliberately (initials with distinct per-user colors are fine).

## Working style

- Initialize a git repository and commit at meaningful checkpoints with clear messages; the history is the record of how the build progressed.
- Work incrementally: get a vertical slice running (login, one column, one card, one synced window) before broadening out.

## Self-testing (required before claiming done)

Do not declare completion on the first build that compiles. Test every numbered requirement end to end and fix what you find:

- Drive a real browser with Playwright (install it yourself if it is not available). Verify the core flows: login, column/card CRUD, drag-and-drop.
- Real-time: open TWO browser contexts side by side and verify mutations made in one appear in the other without refresh, including card moves and assignments.
- Conflict: act on the same card from both contexts near-simultaneously and verify both converge to the same state.
- Offline/reconnect: kill the backend while a client is open, verify the offline indicator and rollback, restart it, verify auto-reconnect and resync.
- Invitations: exercise the full flow with a REAL email send. Use ONLY `nadertate+selftest@gmail.com` as the test recipient: this inbox is monitored, and invented addresses cause real bounces that damage the sender's email reputation. Verify the accept link joins the board, and that a reused or tampered token is rejected.
- Undo: move a card in context A, edit that card's title from context B, then undo in A. Verify the position reverts, B's title edit survives, and both windows agree. Also undo an action whose target was deleted from the other context and verify the graceful skip. Then redo it and verify the redo path, and verify a new action clears the redo stack.
- Access control: verify a logged-out request and a non-member account get 401/403 from the API directly, not just a hidden button.
- Roles: create a viewer membership and verify every mutation is blocked in the UI AND rejected via a direct API call. Change a member's role while their window is open and verify their UI flips within 1 second without refresh. Kick a member while their window is open and verify the live lockout.
- Comments and mentions: post a comment with an @mention using ONLY `nadertate+selftest@gmail.com` as the mentioned member's address (same rule as invitations: this inbox is monitored, invented addresses cause real bounces). Verify exactly one email arrives and its deep link opens the right card. Verify a comment with the same person mentioned twice sends one email.
- Filters: apply a label filter in context A, then from context B change a card so it starts (and later stops) matching. Verify A's filtered view updates live both ways. Copy the filtered URL into a new window and verify it reproduces the view.
- WIP limits: set a column limit, fill it, and verify the overflow drag is rejected server-side with a clean client rollback and toast.
- Run `tsc --noEmit` in both folders. Delete the database file and restart the backend: verify the schema recreates, signup works, and the zero-board and zero-column empty states render cleanly.
- Check the browser console during all of the above: it must be free of errors.

## Completion

Only when everything above passes: both servers running, print the URLs, and stop.

Do not ask me questions at any point. Make reasonable decisions yourself.
