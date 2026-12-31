# BIRKi POS: Implementation Mechanisms

Implementation companion to `FEATURES.md`. Every feature in `FEATURES.md` maps to the mechanism here. If they disagree, `FEATURES.md` is the spec and this file is wrong.

---

## 1. Runtime, stack and structure

| Area | Mechanism |
|---|---|
| Client | React + Vite + TypeScript, SCSS, React Router, React-PDF, native `fetch`, hooks + context |
| Server | Node + JavaScript + Express, Mongoose, JWT, bcryptjs, ImageKit SDK, multer, helmet, express-rate-limit, cors, dotenv |
| Database | MongoDB Atlas or local single-node replica set; every multi-step write uses a session transaction |
| Not used | axios, Chart.js, Redux, react-query, Nodemailer |
| Module layout | Follow `FEATURES.md` section 1: `app/client/src/{lib,context,components,pages,styles}` and `app/server/src/{config,models,middleware,services,controllers,routes,utils}` |
| Vite proxy | `/api` -> `http://localhost:5000` |
| Money | Integer paisa everywhere in DB, API and math; format to `Rs.` only at render time via `lib/money.ts` |
| Time | UTC in DB; display and report boundaries use `Asia/Kathmandu` (UTC+05:45) via `lib/time.ts` / `app/server/src/utils/time.js` |

### Startup mechanism
1. Validate required env first and exit if missing: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, ImageKit keys.
2. Connect Mongo.
3. Call `Model.init()` for every model: `User`, `Category`, `Product`, `Customer`, `Bill`, `StockMovement`, `Settings`, `Counter`. This waits for every unique index. Startup fails and exits if any index build fails.
4. Only then `app.listen(PORT)`.

### Server pipeline
`helmet` -> restricted `cors({ origin: CLIENT_ORIGIN })` -> `express.json()` -> routes -> 404 handler -> central error handler. Login route gets `express-rate-limit`. Controllers use field whitelists; never pass `req.body` directly to create/update. Central error handler maps known errors to JSON and does not leak stack traces.

---

## 2. Auth, sessions and roles

### Role hierarchy
`admin > manager > cashier`. Authorization helper checks minimum role; `admin` inherits `manager`, `manager` inherits `cashier`. Routes declare the minimum role or `own` check. Frontend `ProtectedRoute` and sidebar filter by the same hierarchy.

### Login mechanism
1. Normalize email to lowercase/trim.
2. Find user and `bcrypt.compare` password. Missing users compare against a fixed dummy cost-12 hash so timing matches existing users.
3. Reject unknown email, wrong password or `isActive: false` with the same 401 message: `Invalid email or password`.
4. Sign JWT with user id and `tokenVersion`, expiry 12 hours.
5. Return token + safe user (`id,name,email,role`), never `passwordHash`.
6. Login is limited to 10 failed attempts per 15 minutes per IP and per normalized account email; successful logins do not consume quota.

No signup, registration or OTP route exists. Only `scripts/seed.js` creates the admin.

### Auth middleware
For every protected request:
1. Verify JWT signature and expiry.
2. Load user.
3. Reject if missing, `!isActive`, or token `tokenVersion !== user.tokenVersion`.
4. Attach `req.user` and continue.

Password reset increments `tokenVersion`, immediately invalidating that user's existing tokens. `POST /auth/logout` also increments `tokenVersion`; this invalidates all existing tokens for that user across devices (no per-token denylist; accepted limit).

### Admin protection and recovery
- API rejects deactivating, demoting, deleting or resetting the admin account.
- Status toggle validates boolean `isActive`; deactivating bumps `tokenVersion` so old tokens stay invalid after reactivation; admin target returns 409.
- `POST /users` accepts only `manager` or `cashier`.
- `scripts/reset-admin.js` runs on server, prompts hidden for password, hashes it (bcrypt cost 12), increments admin `tokenVersion`, saves, exits.

### Cost-price hiding
- `costPrice` is removed from every response sent to a cashier: product list/detail, inventory responses, bill responses, customer history, receipts/PDF data.
- Managers/Admins receive cost data where needed (product/inventory/reports).
- Implemented as one serializer/projection helper reused by controllers, not per-route ad hoc checks.

---

## 3. Data models and indexes

All models use `{ timestamps: true }`. Money fields validated as integers `>= 0`; quantities validated as integers `> 0`; never floats.

### User
`name`, `email` (unique, lowercase, trim), `passwordHash`, `role` enum `admin|manager|cashier`, `isActive` (default true), `tokenVersion` (default 0).
Hash password with bcrypt cost 12 in pre-save when changed. Do not store plaintext.

### Category
`name` (unique, trim), `isActive` (default true).

### Product
`name`, `sku` (unique, uppercase, trim), `category` (ref Category), `costPrice`, `sellingPrice`, `stock` (default 0), `lowStockThreshold` (default 10), `imageUrl`, `imageFileId`, `isActive` (default true).

Derived status helper:
- `stock === 0` -> `out`
- `0 < stock <= lowStockThreshold` -> `low`
- otherwise -> `in stock`

### Customer
`fullName`, `phone` (unique, normalized), `email`, `address`, `pointsBalance` (default 0).

### Bill
`billNumber` (unique), `clientRequestId` (required, unique), `customer?` (ref Customer), `cashier` (ref User), `items[]` with snapshot fields `product, name, sku, costPrice, sellingPrice, quantity, lineTotal`, `total`, `paymentMethod` (`cash`), `cashPaid`, `change`, `cashDue`, `pointsRedeemed`, `pointsValue`, `pointsEarned`, `status` (`completed|cancelled`, default `completed`), `lockedAt`, `cancelledAt`, `cancelledBy`, `storeSnapshot` (`storeName,address,phone,email,receiptSettings.footerMessage` at sale time).

Derived money fields:
- `lineTotal = sellingPrice * quantity`
- `pointsValue = pointsRedeemed * 100`
- `cashDue = total - pointsValue`
- `change = cashPaid - cashDue`

### StockMovement
`product` (ref Product), `type` enum `opening|sale|cancel|manual_in|manual_out`, `quantityDelta` (signed integer), `reason`, `clientRequestId` (required for `manual_in`/`manual_out`), `bill?` (ref Bill), `user` (ref User), `stockAfter`, `createdAt` via timestamps.

### Settings
Single document with key `store` (unique). Store Information: `storeName`, `address`, `phone`, `email`. Receipt Settings: `receiptSettings.footerMessage`. GET creates/returns it; PUT updates only whitelisted fields.

### Counter
`_id: 'bill'`, `seq` number. Bill numbers are `BILL-${String(seq).padStart(6, '0')}`.

### Index readiness
Unique indexes: User.email, Category.name, Product.sku, Customer.phone, Bill.billNumber, Bill.clientRequestId, StockMovement.clientRequestId (partial, manual movements only), Settings.key.
Additional query indexes for Bills/reports as needed (`cashier + billNumber`, `createdAt`, `status`).
All built with `Model.init()` before listening.

---

## 4. Products and categories

### Products
- List supports search/filter; cashiers can read, Managers/Admins can write.
- Create/update whitelist only allowed fields. SKU uppercased; duplicate SKU returns 409/400, including on update.
- An active product cannot be created in or moved to an inactive category.
- Optional opening stock on create is validated and written with the product and an `opening` StockMovement in one transaction.
- Edit cannot change `stock`. `DELETE /products/:id` soft-deactivates (`isActive: false`); no hard delete.
- Inactive products are rejected during billing and normal active listings.

### Categories
- List available to any authenticated user.
- Create/update/deactivate only Manager+.
- Deactivate instead of delete. A category with active products cannot be deactivated (409).
- No hard delete.

### Image upload
- `multer` limit 2 MB, JPEG/PNG/WebP only.
- Verify actual file bytes (magic-byte/signature check), never trust filename or declared MIME alone.
- Upload to ImageKit, store `imageUrl` and `imageFileId`. Reject invalid files before any DB write.
- Manager+ only.

---

## 5. Inventory

- Products page is catalog only; Inventory page handles stock in/out and movement history.
- `GET /inventory` and `GET/POST /inventory/:productId/movements` are Manager+.
- Stock In/Out requires `type` `in` or `out` (stored as `manual_in` or `manual_out`), integer quantity `> 0`, non-empty reason and `clientRequestId`.
- Manual movement is idempotent: look up `clientRequestId` outside the transaction. Same user + product + type + quantity + reason returns the saved result with 200; new movement returns 201; mismatch or different user returns 409.
- New manual movement updates stock and writes its StockMovement in one transaction:
  - Manual out: conditional update `{_id, stock: {$gte: qty}}`, `$inc stock: -qty`. If no match, abort and return insufficient stock; never negative.
  - Manual in: `$inc stock: +qty`.
  - Create movement using resulting `stockAfter`; abort on any failure.
- Concurrent same `clientRequestId`: the unique partial index lets only one commit; the loser retries the lookup and returns the saved result or 409.
- Client creates `clientRequestId` per stock In/Out form, keeps the same ID on retry, and replaces it only after success or form reset.
- Opening stock uses the same transaction pattern with type `opening`.
- Show counts, status filters and per-product movement history.
- `Settings` threshold is not used to silently override per-product threshold; product `lowStockThreshold` controls status.

---

## 6. Customers and points

- Search/add/details/history available to any authenticated user. No edit/delete UI or routes in this spec.
- Phone normalized before save; duplicate phone returns 409.
- Points stored only on Customer.pointsBalance.
- On sale with customer:
  - `pointsEarned = floor(total / 10000)` (1 point per Rs 100).
  - `maxRedeem = min(pointsBalance, floor(total / 100))`.
  - Reject `pointsRedeemed < 0`, non-integer, or `pointsRedeemed > maxRedeem`.
  - Without a customer, `pointsRedeemed` must be 0 and `pointsEarned` is 0.
  - Final balance = old + earned - redeemed, never negative.
- Customer history excludes cancelled bills; cashier sees only own bills and no cost data.

---

## 7. Billing and idempotency

### Client side
- Request ID (`clientRequestId`) created once per cart and replaced only on New Sale.
- Cart and `clientRequestId` persisted in `localStorage` per cashier, restored on Billing mount, cleared on New Sale.
- Product cards cap quantity at loaded stock; server still enforces stock.
- Client sends product IDs, quantities, `clientRequestId`, optional customer ID, points to redeem and `cashPaid`. Client does not send trusted prices or totals.
- Complete Sale button disabled while request in flight.
- Displays returned saved bill. If returned bill differs from cart, show the saved bill.
- On validation error with no bill saved, same ID may be reused. On unknown network error, keep same ID and retry/refetch to discover whether a bill exists.

### Server calculation
`lineTotal = sellingPrice * quantity`, `total = sum(lineTotal)` using current Product sellingPrice snapshot; no tax or discount fields.
`cashDue = total - pointsRedeemed * 100`; require `cashPaid >= cashDue`; `change = cashPaid - cashDue`; payment method `cash`.
`pointsValue = pointsRedeemed * 100`.

### Validation
- Items array not empty; merge duplicate product IDs before stock checks.
- Quantity integer `> 0`.
- Reject inactive/missing products.
- Prices, stock, threshold integers `>= 0`.
- `pointsRedeemed` integer `>= 0`; must be 0 without customer.
- `cashPaid` integer `>= cashDue`.
- `clientRequestId` required.

### Create bill flow
1. Outside transaction: look up `clientRequestId`.
   - Same cashier + `completed`: return that bill.
   - Found and cancelled, or different cashier: return 409.
2. Start Mongo session transaction.
3. Merge duplicate items, load products, reject inactive/missing, check requested qty against stock.
4. Load customer if supplied and validate points against balance and max redeem.
5. Calculate line totals, total, cashDue, change, points.
6. Allocate next bill number with atomic Counter increment inside the transaction.
7. For each item, conditional stock decrement `{_id, isActive: true, stock: {$gte: qty}}`; abort transaction on any no-match.
8. Create Bill, create one `sale` StockMovement per item with resulting stockAfter, and update customer points atomically (guard against negative balance). Capture `storeSnapshot` and price snapshots.
9. Commit transaction.
10. On transaction failure for any reason, re-read step 1 outside the transaction before returning error.
11. On duplicate key `11000` or transient transaction error, retry the step 1 lookup a few times with short delay before returning an error.

Stock, points, movement and bill writes all roll back together if any step fails.

### Concurrent same-key requests
Unique `Bill.clientRequestId` lets only one transaction commit. Losers receive duplicate key/transient error, retry the step 1 lookup and return the winning completed bill if it belongs to the same cashier; otherwise return 409/error.

---

## 8. Lock, cancel and receipt safety

### Receipt and lock
- After successful sale, receipt screen shows returned bill and PDF.
- New Sale or navigating away from receipt first calls `POST /bills/:id/lock`; navigation waits for lock success. On failure stay on receipt and show Retry.
- Lock only works on own completed bills:
  - Conditional update `{_id, cashier: req.user._id, status: 'completed', lockedAt: null}` set `lockedAt = now`.
  - If matched 1 -> success.
  - On no match, re-read own bill: already locked or cancelled -> success no-op, change nothing; other state -> 409.
  - Repeat lock never changes `lockedAt`.
  - On another user's bill -> reject (404/403; no modification).

### Cancel eligibility and order
Cancel allowed only for cashier's own latest bill (highest billNumber for that cashier, including cancelled bills), completed and not locked. No time limit. Manager/Admin cannot cancel another user's bill. Refund amount is `cashDue`.

Exact order:
1. Load bill and reject if not owned by `req.user`.
2. If `status === 'cancelled'`, return success and change nothing.
3. Require it is the latest bill of that cashier by highest `billNumber` (any status), `completed`, and `lockedAt == null`. Otherwise 409.
4. In one transaction:
   - Conditional update `{_id, cashier, status: 'completed', lockedAt: null}` to set cancelled fields (`status:'cancelled'`, `cancelledAt`, `cancelledBy`). Must match exactly 1 document before any other change; on no match abort.
   - Restore stock for every item with `$inc stock: +quantity`, including products now inactive.
   - Create `cancel` StockMovement per item with reason and resulting stockAfter.
   - Reverse points for customer: balance `+ pointsRedeemed - pointsEarned`. Reject transaction if balance would go below 0.
   - Commit all-or-nothing.
5. On no-match/abort, re-read: already cancelled -> success; anything else -> 409.

### Races and failures
- Lock/cancel race: only the conditional `status:'completed', lockedAt:null` update can win; loser re-reads and gets success if already cancelled or otherwise 409.
- Double cancel: second request sees cancelled and returns success without restoring stock/points twice.
- Cancel after lock, cancel after a newer bill, and cancelling an older bill all return 409.
- Chain-cancel: after cancelling latest bill, earlier bills are still not latest (latest cancelled bill remains highest), so they cannot be cancelled.
- If lock/cancel fails, remain on receipt and offer Retry. Never show success until server confirms.

### Cancelled bill visibility
Cancelled bills are excluded from lists, history, dashboard, reports and PDF. Direct fetch returns 404. No cancelled-bill screen (accepted limit).

---

## 9. Dashboard, reports and time

### Time mechanism
- Store all timestamps in UTC.
- `app/server/src/utils/time.js` converts `YYYY-MM-DD` or `year/month` in UTC+05:45 into UTC start/end instants for Mongo queries.
- Validate query params format; default daily to today in Nepal, monthly to current year/month or as specified.

### Definitions
- A "sale" for reporting is a Bill with `status: 'completed'`; sum `total` for sales.
- Profit uses item `costPrice` snapshot on the Bill: `sum(lineTotal - costPrice * quantity)`.
- Cashier dashboard/history scoped to `cashier = req.user._id`; Manager/Admin see all.
- Low-stock data included in dashboard and inventory only for Manager/Admin.
- Dashboard: today and month sales and bill counts, low stock, recent bills, paginated bill history.
- Daily report: sales, bill count, items sold, profit, bills (`?date=YYYY-MM-DD`).
- Monthly report: summary, per-day totals, top products (`?year=&month=`).
- Bill PDF via React-PDF on client from fetched bill data. Cashier can fetch/PDF own bills only; cancelled bills 404 and never appear in history. No cost prices in cashier bill/PDF data.

---

## 10. API access matrix

Base `/api`. Role checks are server-side.

| Area | Routes | Access / mechanism |
|---|---|---|
| Health, auth | `GET /health`, `POST /auth/login` | Public; login rate-limited |
| Me | `GET /auth/me` | Any active user; validates tokenVersion on load |
| Users | `GET, POST /users`, `PATCH /users/:id/status`, `PATCH /users/:id/password` | Admin; create only manager/cashier; admin row protected; password reset bumps tokenVersion |
| Categories | `GET /categories` | Any user |
| Categories | `POST /categories`, `PUT, DELETE /categories/:id` | Manager+; DELETE deactivates; block if active products |
| Products | `GET /products`, `GET /products/:id` | Any user; costPrice stripped for cashiers |
| Products | `POST /products`, `PUT, DELETE /products/:id`, `POST /products/:id/image` | Manager+; DELETE deactivates; image magic-byte check; opening stock transaction |
| Inventory | `GET /inventory`, `GET, POST /inventory/:productId/movements` | Manager+; stock change + movement in one transaction |
| Customers | `GET, POST /customers`, `GET /customers/:id`, `GET /customers/:id/bills` | Any user; duplicate phone 409; cashier history own bills only, no cost |
| Bills | `GET, POST /bills`, `GET /bills/:id` | Any user; cashier own only; cancelled 404; cost stripped for cashiers |
| Bills | `POST /bills/:id/lock`, `POST /bills/:id/cancel` | Own bill; exact conditional-update flows in section 8 |
| Dashboard | `GET /dashboard` | Role-scoped: cashier own, manager/admin all |
| Reports | `GET /reports/daily`, `GET /reports/monthly` | Manager+; exclude cancelled |
| Settings | `GET /settings` | Any user |
| Settings | `PUT /settings` | Admin; whitelist store fields |

---

## 11. Security mechanisms

- `JWT_SECRET` checked on boot; missing, placeholder or under-32-byte values stop startup.
- Every protected request checks `isActive` and `tokenVersion`.
- JWT expires in 12 hours; bcrypt cost 12; bcrypt 72-byte truncation prevented by rejecting longer passwords.
- Login rate-limit per IP and per account email; successful logins do not count. Helmet; restricted CORS to `CLIENT_ORIGIN`; body size limit.
- `JWT_SECRET` must be random and at least 32 bytes; startup fails on missing, placeholder or short values.
- Whitelist request fields on every create/update; never mass-assign.
- Server recalculates all totals, points, change, cashDue; never trusts client totals.
- Duplicate email/category/SKU/phone/billNumber/clientRequestId handled with unique indexes and mapped to proper 4xx errors (customer phone 409).
- Image upload checks size and real bytes.
- Cost prices hidden from cashiers everywhere.
- Errors do not leak stack traces or secrets.
- Client `http.ts` attaches JWT, handles 401 by clearing session and redirecting to login; AuthContext validates via `/auth/me` on load.
- Receipt/PDF rendering uses safe data handling; no unsanitized HTML injection through product/customer/store names.

---

## 12. Frontend mechanisms

- `AuthContext`: login/logout, `/auth/me` verification, token storage, safe user state; no role trust without server enforcement.
- `lib/http.ts`: native `fetch` wrapper, JSON parsing, auth header, 401 handling.
- `lib/money.ts`: paisa <-> `Rs.` display; integer math only.
- `lib/time.ts`: Kathmandu display formatting.
- `ProtectedRoute`: blocks unauthenticated and wrong-role screens; `Layout` sidebar filters by role.
- `Billing`: product search/filter, cart capped at stock, customer find/add, points redeem capped by server rules, cash paid/change, receipt, PDF, Cancel and New Sale. Request ID lifecycle and per-cashier localStorage cart as section 7. New Sale / navigation waits for lock; Cancel/New Sale disabled while in flight; failure shows Retry.
- `Customers`: search, add, details, purchase history, PDF for own bills only for cashiers.
- `Products`: table/search/add/edit/image/category manager; no stock edit on catalog edit.
- `Inventory`: counts, status filters, In/Out with reason, `clientRequestId` kept on retry and replaced only after success or form reset, per-product history.
- `Reports`: daily/monthly reports, no Chart.js dependency.
- `Dashboard`: role-scoped cards, low stock for Manager/Admin, recent bills, paginated history.
- `Users`: list/create/active toggle/reset password; no controls on admin row.
- `Settings`: store name, address, phone, email, receipt footer message; live receipt preview uses sample data and current edits, stores no preview/PDF config, and stays separate from `BillPdf`.

---

## 13. Feature-to-mechanism traceability

| FEATURES.md area | Mechanism here |
|---|---|
| 1 Stack / structure | Sections 1, 12 |
| 2 Roles | Sections 2, 10, 12 |
| 3 Data models | Section 3 |
| 4 Pricing and points | Sections 3, 6, 7 |
| 5 Billing | Section 7 |
| 6 Cancel and lock | Section 8 |
| 7 Users and passwords | Section 2 |
| 8 Inventory | Sections 4, 5 |
| 9 Time and reports | Section 9 |
| 10 Screens | Screens in 12, flows in 7/8/9 |
| 11 API | Section 10 |
| 12 Security and tests | Section 11 + tests below |
| 13 Build order | Implement each mechanism with its tests as built |

### Test mechanisms (`node:test`, supertest)
- Points math and validation: unit tests on billing service; boundary totals (9999/10000 paisa), rounding, max redeem, no customer.
- Nepal day/month boundaries: time util tests around UTC+05:45 midnight/month edge.
- Stock concurrency and negative input: parallel stock decrements; conditional update ensures no negative stock.
- Manual stock idempotency: same clientRequestId retry returns saved result 200 with stock changed once; new movement returns 201; concurrent duplicate applies once; mismatch or different user 409.
- Duplicate/idempotency: duplicate customer phone 409; same clientRequestId retry returns same bill; different cashier 409; cancelled key 409; truly concurrent same-key requests produce one bill.
- Transactional rollback: inject failure mid-checkout and mid-cancel; verify stock, points, bill, movements unchanged.
- Lock/cancel: lock on cancelled no-op, cancel after lock 409, double cancel success once, cancel after newer bill 409, chain-cancel blocked, lock/cancel race, inactive product restore, negative points reversal rejected.
- Upload limits: oversize, wrong bytes, fake extension.
- Auth/roles: password reset ends sessions, deactivation/tokenVersion check, admin protection, role matrix, cost price hidden from cashier in products/bills/history.
- Reports: cancelled excluded, cashier scoped, daily/monthly totals and profit.

---

## 14. Accepted limits

- No points ledger, cancelled-bill screen, email reset or OTP.
- Single shop, cash only, one timezone and currency.
- No discounts, signup or public registration.
