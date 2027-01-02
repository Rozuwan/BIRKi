# BIRKi POS

Single-shop point of sale for a college project.

> **Status: In progress.** Planning and docs are done; the app is still being built. Not ready to run or use yet.

## Planned features
- [ ] Products and stock in/out
- [ ] Billing with bill PDF
- [ ] Sales history, dashboard, reports
- [ ] Customers and points
- [ ] Cancel bill with full rollback
- [ ] Users, roles and store settings

## Stack
- Client: React + Vite + SCSS + React Router + React-PDF, native `fetch`, hooks + context
- Server: Node + Express + MongoDB + Mongoose, JWT, bcryptjs, ImageKit, multer, helmet, express-rate-limit, cors, dotenv
- Database: MongoDB Atlas or local single-node replica set (transactions need it)

## Run
Server only for now (from `app/server/`):
1. `npm install`
2. Copy `.env.example` to `.env` and set `MONGODB_URI` and `JWT_SECRET` (random, 32+ bytes; server refuses to start otherwise)
3. `npm run seed` — prompts for admin name, email and password once; creates admin and default store settings
4. `npm run dev` or `npm start` — listens on `PORT` from `.env` (example uses `5000`)

Forgot admin password: `npm run reset-admin` (prompts hidden for a new password and ends existing sessions).

## Bruno API tests
Collection lives in `app/server/Bruno/` and covers setup, users, settings, auth, and the Catalog module (categories and products).
1. Seed the admin account (`npm run seed`). Copy `environments/Local.example.bru` to `environments/Local.bru` and set the seeded admin email/password. `Local.bru` is gitignored; never commit real credentials.
2. Select the **Local** environment in Bruno.
3. Run the whole collection in order: `01-setup` → `02-categories` → `03-products` → `04-integrity` → `05-users` → `06-settings`. `01-setup` creates unique Manager/Cashier accounts and covers auth checks; `05-users` changes their passwords and renews their tokens for `06-settings`.
4. CLI (from `app/server/Bruno/`, with the server running): `npx @usebruno/cli run . -r --env Local`.

The collection creates uniquely named test records without deleting them, so it can be rerun against the same database. Failed-login checks count toward the 10-per-15-minute login rate limit, so wait or restart the server before rerunning the collection several times in a row. Admin password recovery is CLI-only (`npm run reset-admin`); there is no forgot-password API to test. Inventory movement endpoints are not implemented yet; movement history is not covered by Bruno.

## Docs
- Product spec: [`docs/PRODUCT.md`](docs/PRODUCT.md)
- Design and architecture: [`docs/`](docs/)
- Build plans: [`plans/active/`](plans/active/)
