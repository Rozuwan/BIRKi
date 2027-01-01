# Architecture

Target architecture for BIRKi POS. Update when structure or flows change.

## Overview
Single-page React client talks to an Express REST API. Express stores data in MongoDB using Mongoose. Multi-step writes use MongoDB transactions, so the database must be Atlas or a local single-node replica set.

## Folder structure
```
project/
  app/
    client/src/         TypeScript (.ts/.tsx)
      main.tsx, App.tsx
      styles/           _vars, _layout, pages/*
      lib/              http.ts, money.ts, time.ts
      context/          AuthContext.tsx
      components/       Layout, ProtectedRoute, Modal, BillPdf
      pages/            Login, Dashboard, Billing, Products, Customers,
                        Inventory, Reports, Users, Settings
    client/vite.config.ts   /api proxy -> :5000
    server/
      server.js       startup; listens on PORT from env
      src/
        app.js
        config/         env.js, db.js
        models/         User, Category, Product, Customer, Bill,
                        StockMovement, Settings, Counter
        middleware/     auth.middleware.js, error.js
        services/       billing, cancel, stock, report
        controllers/, routes/
        utils/          money.js, time.js, phone.js, prompt.js
        scripts/        seed.js, reset-admin.js
      test/             auth.test.js, seed.test.js (more test files planned)
      bruno/            Bruno API collection; Local.bru is gitignored (copy Local.example.bru)
  docs/, plans/, AGENTS.md
```

## Current implementation status
Backend first, then client UI (plan 11). Implemented:
- Server scaffold, dotenv loading, MongoDB connection (`src/database/db.js`).
- `User` model: unique lowercase email, bcrypt cost 12 hash on save, role enum, `isActive`, `tokenVersion`.
- `Settings` model: single `store` document with unique key; top-level store info (`storeName`, `address`, `phone`, `email`) and `receiptSettings.footerMessage`, empty-string defaults.
- Auth middleware: JWT signature and expiry check, user active and `tokenVersion` check, role hierarchy helper (`admin > manager > cashier`).
- `POST /api/auth/login` (rate-limited per IP and per account email; same generic 401 for unknown email, wrong password or inactive account; dummy bcrypt compare prevents timing enumeration), `GET /api/auth/me`, and `POST /api/auth/logout` (bumps `tokenVersion`, invalidating all of that user's tokens); JSON errors use `{ message }`.
- Admin-only users API: `GET /api/users` (safe user list with `isActive`), `POST /api/users` (creates manager/cashier only; 409 duplicate email), `PATCH /api/users/:id/status` (deactivate bumps `tokenVersion`), `PATCH /api/users/:id/password` (8-72 UTF-8 bytes, bumps `tokenVersion`); admin target returns 409.
- Startup rejects missing, placeholder or under-32-byte `JWT_SECRET`. Password creation/reset rejects values bcrypt would truncate (>72 UTF-8 bytes). Unknown-email logins still perform one cost-12 bcrypt comparison. `TRUST_PROXY` configures Express trust proxy; default is `loopback`.
- Settings API: admin-only `GET /api/settings` (creates default `store` document if absent) and `PUT /api/settings`, updates whitelisted `storeName`, `address`, `phone`, `email`, `receiptSettings.footerMessage` (trimmed; invalid/empty body 400).
- Catalog API: `Category`, `Product`, `StockMovement` models. Categories `GET/POST/PUT/DELETE /api/categories` (Manager+ writes, unique name, soft deactivate blocked while active products exist); products `GET/POST/PUT/DELETE /api/products` (Manager+ writes, unique uppercase SKU, non-negative integer paisa, inactive category rejected, opening stock + `opening` StockMovement in one transaction, stock ignored on edit, soft deactivate); cashier responses omit `costPrice` and inactive products. Product image upload not implemented yet.
- `npm run seed` creates one admin from hidden-password prompts and default settings once; safe to re-run. `npm run reset-admin` prompts hidden for a new password and bumps `tokenVersion`.
- Tests in `app/server/test/auth.test.js`, `users.test.js`, `settings.test.js` and `seed.test.js` run with `npm test`.

Planned / not yet implemented:
- Fail-fast validation of remaining env vars, health route, `Model.init()` before listening, helmet and restricted CORS.
- Remaining backend: product image upload, inventory, customers/points, billing, lock/cancel, dashboard/reports APIs and their tests.
- Client UI (after backend): setup, auth shell, all screens, PDF, production build with expected checks.

## Client
- React + Vite + TypeScript + SCSS.
- Routing: React Router.
- State: hooks + context; no Redux, react-query, axios or Chart.js.
- HTTP: native `fetch` through `lib/http.ts`; attaches JWT and handles 401 by clearing session and redirecting to login.
- `AuthContext`: login/logout, `/auth/me` validation on load.
- `ProtectedRoute` blocks unauthenticated and wrong-role screens. `Layout` filters sidebar by role.
- `lib/money.ts`: integer paisa math and display formatting.
- `lib/time.ts`: display times in `Asia/Kathmandu`.
- `BillPdf`: client-side bill PDF using React-PDF.
- Settings screen includes a live sample receipt preview from current store info and receipt footer; preview data is not stored and PDF generation stays in `BillPdf`.
- Billing persists cart and `clientRequestId` in `localStorage` per cashier; clears on New Sale.

## Server
- Express app in `src/app.js`; startup in `app/server/server.js`, listening on `PORT` from env.
- Middleware: helmet, restricted CORS to `CLIENT_ORIGIN`, `express.json()`, login rate limit, auth, central error handler.
- Routes -> controllers -> services -> models.
- Services own multi-step business logic: `billing`, `cancel`, `stock`, `report`.
- Config: `env.js` validates required env and fails fast; `db.js` connects MongoDB.
- Startup order: validate env -> connect database -> `Model.init()` for every model -> listen. Startup fails if any index build fails.
- Required env: `PORT`, `MONGODB_URI`, `JWT_SECRET` (random, 32+ bytes; validated at startup), `CLIENT_ORIGIN`, ImageKit keys. Optional `TRUST_PROXY` for reverse-proxy deployments (defaults to `loopback`).
- Seed creates admin and default settings. `scripts/reset-admin.js` resets admin password from hidden prompt and increments `tokenVersion`.

## Database and transactions
- Models and constraints: see `DATABASE.md`.
- Every multi-step write runs in one transaction: opening stock + product, stock in/out + movement, bill + stock decrement + movements + points, cancel + stock restore + movements + points reversal.
- Conditional stock updates guard against negative stock.
- Bill create and manual stock movements are idempotent by unique `clientRequestId`; concurrent duplicate/transient errors retry the lookup. New manual movement returns 201; replay returns 200.

## Communication
- Client calls `/api/*`; Vite dev server proxies `/api` to port 5000.
- Auth: `Authorization: Bearer <token>`. JWT expires in 12 hours; bcrypt cost 12.
- Every protected request verifies JWT, active user and matching `tokenVersion`.
- API routes and access: see `API-CONTRACT.md`.

## Time and money
- Store UTC.
- Display and report boundaries use UTC+05:45 (`Asia/Kathmandu`).
- All money values are integer paisa in DB and API; format to Rs. only in the client.
- No tax or discount calculations.

## Important constraints
- Never trust client totals, prices, points or cashDue.
- Never send cost prices to cashiers in product, bill or customer history responses.
- Image uploads: multer 2 MB limit, JPEG/PNG/WebP, verify actual file bytes.
- Cancelled bills are excluded from lists, history, dashboard, reports and PDF; direct fetch returns 404.
