# Kanban: Fable vs Opus

Two independent implementations of a collaborative Kanban board, built as a
side-by-side comparison of models.

| Folder | Model | Stack |
|--------|-------|-------|
| [`kanban-fable/`](./kanban-fable) | Fable 5 | Bun + Express + SQLite + WebSocket, React + Vite + Tailwind |
| [`kanban-opus/`](./kanban-opus) | Opus 4.8 | Bun + Express + TS, React + Vite + TS + Tailwind |

Each folder is self-contained — see its own `README.md` for setup and run
instructions. The frontends default to different ports (5173 / 5174) so both
can run at the same time.

The full commit history of each implementation is preserved in this repo.
