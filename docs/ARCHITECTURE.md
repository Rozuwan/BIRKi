# Architecture

Target architecture for BIRKi POS. Update when structure or flows change.

## Overview
Single-page React client talks to an Express REST API. Express stores data in MongoDB using Mongoose. Multi-step writes use MongoDB transactions, so the database must be Atlas or a local single-node replica set.

## Folder structure
```
project/
  client/src/
    main.jsx, App.jsx
    styles/           _vars, _layout, pages/*
    lib/              http.js, money.js, time.js
    context/          AuthContext.jsx
    components/       Layout, ProtectedRoute, Modal, BillPdf
    pages/            Login, Dashboard, Billing, Products, Customers,
                      Inventory, Reports, Users, Settings
  client/vite.config.js   /api proxy -> :5000
  server/src/
    app.js, server.js
    config/           env.js, db.js
    models/           User, Category, Product, Customer, Bill,
                      StockMovement, Settings, Counter
    middleware/       auth.js, error.js
    services/         billing, cancel, stock, report
    controllers/, routes/
    utils/            money.js, time.js, phone.js
    seed.js, reset-admin.js
  docs/, plans/, AGENTS.md
```

## Client
- React + Vite + SCSS.
- Routing: React Router.
- State: hooks + context; no Redux, react-query, axios or Chart.js.
- HTTP: native `fetch` through `lib/http.js`; attaches JWT and handles 401 by clearing session and redirecting to login.
- `AuthContext`: login/logout, `/auth/me` validation on load.
- `ProtectedRoute` blocks unauthenticated and wrong-role screens. `Layout` filters sidebar by role.
- `lib/money.js`: integer paisa math and display formatting.
- `lib/time.js`: display times in `Asia/Kathmandu`.
- `BillPdf`: client-side bill PDF using React-PDF.
- Billing persists cart and `clientRequestId` in `localStorage` per cashier; clears on New Sale.

## Server
- Express app in `app.js`; startup in `server.js`.
- Middleware: helmet, restricted CORS to `CLIENT_ORIGIN`, `express.json()`, login rate limit, auth, central error handler.
- Routes -> controllers -> services -> models.
- Services own multi-step business logic: `billing`, `cancel`, `stock`, `report`.
- Config: `env.js` validates required env and fails fast; `db.js` connects MongoDB.
- Startup order: validate env -> connect database -> `Model.init()` for every model -> listen. Startup fails if any index build fails.
- Required env: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, ImageKit keys.
- Seed creates admin and default settings. `reset-admin.js` resets admin password from hidden prompt and increments `tokenVersion`.

## Database and transactions
- Models and constraints: see `DATABASE.md`.
- Every multi-step write runs in one transaction: opening stock + product, stock in/out + movement, bill + stock decrement + movements + points, cancel + stock restore + movements + points reversal.
- Conditional stock updates guard against negative stock.
- Bill create is idempotent by unique `clientRequestId`; concurrent duplicate/transient transaction errors retry the lookup.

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
