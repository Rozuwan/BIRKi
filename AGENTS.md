# BIRKi POS

Single-shop POS, college project.
app/client/: React + Vite + SCSS + React Router + React-PDF + native fetch, hooks + context.
app/server/: Node + Express + MongoDB (Mongoose).

## Money and data rules
- Store money as integer paisa, show as Rs. Never use floats.
- No discounts.
- Roles: Admin > Manager > Cashier. Check them on the server.
- No signup, no OTP. One permanent admin.
- Server calculates bill totals. Never trust client totals.
- Sale and cancel update stock, points and the bill in one transaction.
- Repeated clicks or a failed request must not apply a change twice.

## How to work with me
- Before implementation: read `AGENTS.md`, relevant files in `docs/`, relevant `plans/active/`, then inspect the code.
- Read the plan in `plans/active/` first. Wait for my OK before editing.
- Backend first: finish backend plans before client UI (plan 11).
- One task at a time. No unrelated changes.
- When I say "I'll write this", explain and review, don't write it.
- Ask before adding a dependency.
- Never claim something works unless you ran it.
- If docs and code disagree, tell me.
- Do not invent requirements. Ask when unspecified.

## After implementation
- Run relevant tests and report actual results.
- Review the diff.
- If behavior, architecture, database or API changed, update the affected docs only.
- Keep docs consistent with code; report which docs changed.

## Plan lifecycle
- Keep active plans in `plans/active/`.
- When a plan is done: tick its tasks and Done when, then move it to `plans/completed/`.

## Commands
Server (run from `app/server/`):
- Setup: copy `.env.example` to `.env` and set `MONGODB_URI` and `JWT_SECRET` (random, 32+ bytes); optionally set `TRUST_PROXY` when behind a reverse proxy
- Install: `npm install`
- Dev: `npm run dev`
- Start: `npm start`

Client commands not added yet; frontend setup is deferred.
