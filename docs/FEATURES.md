# BIRKi POS: Final System Spec

Implementation mechanisms: `MECHANISMS.md`.

## 1. Stack
- **Client:** React, TypeScript, Vite, SCSS, React Router, React-PDF, native `fetch`, hooks + context
- **Server:** Node, JavaScript, Express, MongoDB, Mongoose, JWT, bcryptjs, ImageKit SDK, multer, helmet, express-rate-limit, cors, dotenv
- **Not used:** axios, Chart.js, Redux, react-query, Nodemailer
- **Database:** Atlas or a local single-node replica set (transactions need it)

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
        middleware/     auth.js, error.js
        services/       billing, cancel, stock, report
        controllers/, routes/
        utils/          money.js, time.js, phone.js
        scripts/        seed.js, reset-admin.js
  FEATURES.md
  MECHANISMS.md
```

## 2. Roles
Admin inherits Manager, Manager inherits Cashier. The API enforces roles and the sidebar filters by role.

| Screen | Cashier | Manager | Admin |
|---|---|---|---|
| Login, Billing, Customers | Yes | Yes | Yes |
| Dashboard + bill history | Own | All | All |
| Products, Inventory, Reports | No | Yes | Yes |
| Users, Settings | No | No | Yes |

No public signup. One admin, created by the seed.

## 3. Data models
Money is integer paisa. All main models have timestamps.

- **User:** name, email (unique, lowercase), passwordHash, role (`admin|manager|cashier`), isActive, tokenVersion (default 0)
- **Category:** name (unique), isActive
- **Product:** name, sku (unique, uppercase), category, costPrice, sellingPrice, stock, lowStockThreshold (10), imageUrl, imageFileId, isActive
- **Customer:** fullName, phone (unique, normalized), email, address, pointsBalance
- **Bill:** billNumber (unique), clientRequestId (required, unique), customer?, cashier, items[] (product, name, sku, costPrice, sellingPrice, quantity, lineTotal), total, paymentMethod `cash`, cashPaid, change, cashDue, pointsRedeemed, pointsValue, pointsEarned, status (`completed|cancelled`), lockedAt, cancelledAt, cancelledBy, storeSnapshot
- **StockMovement:** product, type (`opening|sale|cancel|manual_in|manual_out`), quantityDelta, reason, clientRequestId (required for manual_in/manual_out, unique), bill?, user, stockAfter, createdAt
- **Settings:** key `store` (unique), storeName, address, phone, email, receiptSettings.footerMessage
- **Counter:** `_id: 'bill'`, numeric seq (billNumber is formatted as `BILL-000001`)

Only the seed can create an admin.

## 4. Pricing and points
- The client sends product IDs, quantities, clientRequestId, customer ID?, points to redeem and cash paid. The server calculates everything.
- `lineTotal = sellingPrice × quantity`, `total = sum(lineTotal)`
- Selling price is the final MRP. No tax or discount fields.
- Profit uses the price snapshot on the bill.
- `pointsEarned = floor(total / 10000)` (1 point per Rs 100), only with a customer
- 1 point = 100 paisa. Max redeem: `min(balance, floor(total / 100))`
- `pointsValue = pointsRedeemed × 100`, `cashDue = total − pointsValue`, `change = cashPaid − cashDue`, `cashPaid >= cashDue`
- `pointsBalance += pointsEarned − pointsRedeemed`

**Validation (server):** items not empty; quantity integer > 0; prices, stock and threshold integers >= 0; `pointsRedeemed` integer >= 0 (0 without a customer); `cashPaid` integer >= cashDue.

## 5. Billing
**Request ID:** created once per cart and replaced only on New Sale. The button is disabled while a request is in flight.

- All unique indexes must be ready before the server listens (`Model.init()` for every model: user email, category name, product SKU, customer phone, bill number, bill clientRequestId, manual stock movement clientRequestId). Startup fails if an index build fails.
- Concurrent same-key requests: on duplicate key `11000` or a transient transaction error, retry the step 1 lookup a few times with a short delay before returning an error.
- Same key on a cancelled bill: 409.
- After a validation error with no bill saved, reusing the ID is safe.
- After an unknown network error, keep the same ID and show the saved bill if there is one.

**Crash safety:** keep the cart and clientRequestId in `localStorage` per cashier, and clear them on New Sale.

**Create bill** (step 1 runs outside the transaction, and the step 9 check is a fresh read)
1. Look up clientRequestId. Same cashier and completed: return that bill. Otherwise, if found: 409.
2. Start a transaction.
3. Validate items (integer qty > 0, merge duplicates), products and stock. Reject inactive products.
4. Load the customer and check points.
5. Calculate totals.
6. Get the next bill number.
7. Decrement stock only where `stock >= qty`, or abort.
8. Create the bill and stock movements, update points.
9. If the transaction fails for any reason, repeat step 1 before returning the error.

If a returned bill differs from the cart, show the saved bill.

## 6. Cancel and lock
- New Sale or leaving the receipt screen calls lock, which sets `lockedAt`.
- Cancel is allowed only if the bill is the cashier's own latest bill (of any status, so cancelling never opens an older one), completed and not locked. No time limit.
- Manager/Admin cannot cancel another user's bill.
- One transaction: mark cancelled, restore stock, log movements, reverse points (`+redeemed − earned`, reject if the balance goes below 0).
- Refund is `cashDue`.
- **Double press:** New Sale and Cancel buttons are disabled while a request is in flight.
- **Cancel order:** (1) load the bill and reject if not own; (2) if already cancelled, return success and change nothing; (3) otherwise require latest own bill, completed and not locked. Inside the transaction, update only where `status: completed` and `lockedAt: null`.
- Cancel and lock must match exactly one document before any other change. On no match, abort and re-read: already cancelled is a success, anything else is 409.
- Latest bill means highest bill number for that cashier.
- Lock works on own, completed bills only. On a cancelled bill it does nothing.
- Navigation away from the receipt waits for lock to succeed.
- Cancel restores stock even if the product is now inactive.
- **Lock runs once:** set `lockedAt` only if empty and the bill is completed. A repeat changes nothing.
- **System failure:** every multi-step write is one transaction, so it saves fully or not at all. If lock or cancel fails, stay on the receipt and show Retry.
- Cancelled bills are excluded from lists, history, dashboard, reports and PDF. Direct fetch returns 404.

## 7. Users and passwords
- Login is email and password only. No OTP.
- Admin creates Manager/Cashier accounts, activates or deactivates them and resets their passwords (min 8 characters, max 72 UTF-8 bytes).
- A reset increases tokenVersion, which ends that user's sessions.
- Logout increases tokenVersion, ending all existing sessions for that user across devices.
- The admin account cannot be deactivated, demoted, deleted or reset through the API. `POST /users` accepts only `manager` or `cashier`.
- Admin recovery: run `scripts/reset-admin.js` on the server. It reads the password from a hidden prompt, hashes the new password and increases tokenVersion.

## 8. Inventory
- Products page handles catalog only. Optional opening stock on create is logged. Edit cannot change stock.
- Stock In/Out needs `type` `in` or `out` (stored as `manual_in`/`manual_out`), quantity, reason and `clientRequestId`; stock never goes negative.
- New manual movement returns 201; replaying the same `clientRequestId` with same user, product, type, quantity and reason returns the saved result with 200. Mismatch or different user returns 409.
- The client keeps the same `clientRequestId` on retry and replaces it only after success or form reset.
- Product with opening stock, and each stock change with its movement, are one transaction. Stock Out updates only where `stock >= qty`.
- An active product cannot be created in or moved to an inactive category.
- Status: 0 is out, at or below threshold is low, else in stock.
- Show counts, filters and per-product history.
- Image upload: multer size limit (2 MB), JPEG/PNG/WebP only, check the file's actual bytes, never trust the filename.
- Deactivate products and categories instead of deleting. A category with active products cannot be deactivated.

## 9. Time and reports
- Store UTC, display `Asia/Kathmandu`, and query by Nepal day/month (UTC+05:45).
- **Sales** means the sum of `total` on completed bills.
- Params: daily `?date=YYYY-MM-DD`, monthly `?year=&month=`.
- **Dashboard:** today and month sales and bill counts, low stock (Manager/Admin), recent bills, paginated history.
- **Daily report:** sales, bill count, items sold, profit, bills.
- **Monthly report:** summary, per-day totals, top products.

## 10. Screens
- **Billing:** search/filter, cart capped at stock, find or add customer, redeem points, cash and change, receipt with PDF, Cancel and New Sale.
- **Customers:** search, add, details and purchase history. No edit/delete. A cashier opens PDFs for own bills only.
- **Products:** table, search, add/edit with image, category manager.
- **Users:** list, create, active toggle, reset password. No controls on the admin row.
- **Settings:** store name, address, phone, email, receipt footer message, live frontend receipt preview (sample data, not stored; PDF generation stays separate).

## 11. API (base `/api`)

| Area | Routes | Access |
|---|---|---|
| Health, auth | `GET /health`, `POST /auth/login` | Public |
| Me | `GET /auth/me` | Any user |
| Logout | `POST /auth/logout` | Any active user |
| Users | `GET, POST /users`, `PATCH /users/:id/status`, `PATCH /users/:id/password` | Admin |
| Categories | `GET /categories` | Any user |
| Categories | `POST /categories`, `PUT, DELETE /categories/:id` | Manager+ |
| Products | `GET /products`, `GET /products/:id` | Any user |
| Products | `POST /products`, `PUT, DELETE /products/:id`, `POST /products/:id/image` | Manager+ |
| Inventory | `GET /inventory`, `GET, POST /inventory/:productId/movements` | Manager+ |
| Customers | `GET, POST /customers`, `GET /customers/:id`, `GET /customers/:id/bills` | Any user |
| Bills | `GET, POST /bills`, `GET /bills/:id` | Any user (cashier: own) |
| Bills | `POST /bills/:id/lock`, `POST /bills/:id/cancel` | Own bill |
| Dashboard | `GET /dashboard` | Role-scoped |
| Reports | `GET /reports/daily`, `GET /reports/monthly` | Manager+ |
| Settings | `GET /settings` | Any user |
| Settings | `PUT /settings` | Admin |

## 12. Security and tests
- Required env, fail fast: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, ImageKit keys
- Every protected request checks isActive and tokenVersion
- Duplicate customer phone returns 409
- Whitelist request fields, rate-limit login, helmet, restricted CORS, bcrypt cost 12
- JWT expires in 12 hours
- Never send cost prices to cashiers, including product routes, including in bills and customer history
- **Tests (`node:test`, supertest):** points math, Nepal boundaries, stock concurrency, duplicate, manual stock replay/concurrent/conflict, truly concurrent same-key and retried requests, lock on a cancelled bill, cancel with an inactive product, upload limits, cancel rollback, double cancel and lock, cancel after lock, cancel after a newer bill, chain-cancel after a cancelled latest bill, negative points reversal, failed-transaction rollback, password reset ending sessions, admin protection, negative and empty input, inactive products, lock/cancel race, role and cost hiding

## 13. Build order
Backend first, then client UI:
1. Setup, database, seed (admin and default settings)
2. Login, roles and Users API
3. Categories, products, images API
4. Inventory API
5. Customers and points API
6. Billing and idempotency API (includes store snapshot and history)
7. Lock and cancel API
8. Dashboard and reports API
9. Backend tests and deploy checks (write each feature's tests as you build it)
10. Client UI: setup, screens, PDF and production build (plan 11)

## 14. Accepted limits
- No points ledger, cancelled-bill screen, email reset or OTP
- Single shop, cash only, one timezone and currency
