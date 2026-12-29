# Plan 01: Project setup

- [x] Scaffold client with Vite (React + TypeScript)
- [ ] Add sass for SCSS — deferred to frontend phase
- [ ] Add Vite `/api` proxy to port 5000 — deferred to frontend phase
- [ ] Add client type check that passes — deferred to frontend phase
- [x] Scaffold server with Express (JavaScript)
- [x] Read `PORT` from env
- [x] Connect MongoDB (replica set, needed for transactions)
- [x] Add .env.example
- [x] Add run commands to AGENTS.md

Done when: client type check passes, client and server both start, `/api` proxies to port 5000, and the server listens on `PORT` from env and connects to the database.

Status: backend done and verified (server connected to MongoDB and listened on port 5000 from env). Client setup (sass, Vite proxy, type check) deferred to frontend phase.
