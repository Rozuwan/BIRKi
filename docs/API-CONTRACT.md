# API Contract

Base path: `/api`.
Auth header: `Authorization: Bearer <token>`.
Roles: `admin > manager > cashier`; `own` means the resource belongs to the current cashier.
All responses use JSON. Errors use one consistent `{ message }` body across the API.
Money values in requests and responses are integer paisa. Client never sends trusted totals, prices or points calculations.

## Health and auth

### GET /api/health
Description: server health check.
Access: Public
Request: none
Success: 200 `{ status: "OK", message: "POS Server is running" }`
Errors: none expected

### POST /api/auth/login
Description: email/password login. No signup or OTP. Email is trimmed and lowercased before lookup.
Access: Public, rate-limited (10 failed logins per 15 minutes per IP and per account email; successful logins are not counted)
Request: `{ "email": "admin@example.com", "password": "secret123" }`
Success: 200 `{ "token": "<jwt>", "user": { "id", "name", "email", "role" } }`. JWT uses HS256 and expires in 12 hours.
Errors: 400 missing fields; 401 `{ "message": "Invalid email or password" }` for unknown email, wrong password or inactive account; 429 `{ "message": "Too many login attempts, try again later" }`

### GET /api/auth/me
Description: current active user.
Access: Any active user
Request: none
Success: 200 `{ "id", "name", "email", "role" }`
Errors: 401 missing header, invalid/expired token, inactive user or tokenVersion mismatch. Middleware verifies JWT signature and expiry first, then loads the user and checks `isActive` and `tokenVersion`.

### POST /api/auth/logout
Description: logout by incrementing the user's tokenVersion; all existing tokens for that user become invalid.
Access: Any active user
Request: none
Success: 200 `{ "message": "Logged out" }`
Errors: 401 missing header, invalid/expired token, inactive user or tokenVersion mismatch

## Users
Access: Admin only.

### GET /api/users
Description: list users.
Success: 200 array of safe users (no passwordHash)

### POST /api/users
Description: create Manager or Cashier.
Request: `{ "name", "email", "password", "role": "manager" | "cashier" }`; password must be 8+ characters and at most 72 UTF-8 bytes
Success: 201 safe user
Errors: 400 validation or password over 72 bytes; 409 duplicate email; admin role rejected

### PATCH /api/users/:id/status
Description: activate or deactivate user.
Request: `{ "isActive": true | false }`
Success: 200 safe user
Errors: 400/409 admin cannot be deactivated; 404 not found

### PATCH /api/users/:id/password
Description: reset user password; min 8 characters and max 72 UTF-8 bytes; increments tokenVersion ending sessions.
Request: `{ "password": "newpassword" }`
Success: 200 safe user
Errors: 400 invalid password or over 72 bytes; 404 not found; admin cannot be reset through API

No update-role or delete-user route exists. Admin cannot be demoted or deleted through the API.

## Categories
Minimum role noted per route.

### GET /api/categories
Access: Any active user
Success: 200 list of categories

### POST /api/categories
Access: Manager+
Request: `{ "name" }`
Success: 201 category
Errors: 400 validation; 409 duplicate name

### PUT /api/categories/:id
Access: Manager+
Request: `{ "name"?, "isActive"? }` (whitelisted fields)
Success: 200 category
Errors: 400 validation; 404 not found; 409 duplicate name or invalid deactivate

### DELETE /api/categories/:id
Access: Manager+
Description: deactivate category (no hard delete).
Success: 200 deactivated category
Errors: 404 not found; 409 category has active products

## Products
Cost prices are hidden from cashiers in all responses.

### GET /api/products
Access: Any active user
Query: `search` (name/SKU, case-insensitive), `category` (category id), `includeInactive` (`true`, Manager+ only; cashiers always get active products).
Success: 200 product list; default active only; cashier responses omit `costPrice`

### GET /api/products/:id
Access: Any active user
Success: 200 product; cashier omits `costPrice`
Errors: 404 missing/inactive as defined by implementation

### POST /api/products
Access: Manager+
Description: create product; optional opening stock logged in same transaction.
Request: whitelisted product fields `name, sku, category, costPrice, sellingPrice, stock?, lowStockThreshold, imageUrl?, imageFileId?`
Success: 201 product
Errors: 400 validation; 409 duplicate SKU; inactive category rejected

### PUT /api/products/:id
Access: Manager+
Description: edit catalog; cannot change stock.
Request: whitelisted fields; stock ignored/rejected
Success: 200 product
Errors: 400 validation; 404 not found; 409 duplicate SKU; inactive category rejected

### DELETE /api/products/:id
Access: Manager+
Description: deactivate product (no hard delete).
Success: 200 deactivated product
Errors: 404 not found

### POST /api/products/:id/image (planned, not implemented)
Status: Deferred. No image-upload route exists yet; do not call this endpoint.
Planned contract: Manager+ multipart upload, max 2 MB, JPEG/PNG/WebP verified by actual bytes, returning product with `imageUrl` and `imageFileId`.

## Inventory
Access: Manager+ for all routes.

### GET /api/inventory
Description: stock list with counts/status.
Query: `search` (name/SKU, case-insensitive), `status` (`out` | `low` | `in`).
Success: 200 `{ counts: { total, out, low, inStock }, products: [...] }`; Manager+ see `costPrice`

### GET /api/inventory/:productId/movements
Description: per-product stock movement history.
Success: 200 movements sorted newest first

### POST /api/inventory/:productId/movements
Description: stock in or out with reason; stock update and movement in one transaction. Stock never negative. Request `type` is `in` or `out`, stored as `manual_in` or `manual_out`. Idempotent by `clientRequestId`: same user + product + type + quantity + reason returns the saved result with 200; new movement returns 201; mismatch or different user returns 409.
Request: `{ "type": "in" | "out", "quantity": 5, "reason": "text", "clientRequestId": "uuid" }`
Success: 201 new movement with updated stock + movement; 200 replayed request returns saved result
Errors: 400 invalid quantity/reason or missing clientRequestId; 404 product; 409 insufficient stock or clientRequestId conflict

## Customers

### GET /api/customers
Access: Any active user
Description: list customers.
Query: `search` matches fullName or phone (case-insensitive substring).
Success: 200 customer array

### POST /api/customers
Access: Any active user
Request: `{ "fullName", "phone", "email"?, "address"? }`
Success: 201 customer
Errors: 400 validation; 409 duplicate phone

### GET /api/customers/:id
Access: Any active user
Success: 200 customer details
Errors: 404 not found

### GET /api/customers/:id/bills
Access: Any active user
Description: purchase history for customer; excludes cancelled. Cashier sees own bills only. Cost prices hidden from cashier.
Success: 200 array of completed bills scoped by role

## Bills

### GET /api/bills
Access: Any active user; cashier own only
Description: paginated completed bill history; excludes cancelled. Cost prices hidden from cashiers.
Query: `page` (default 1), `limit` (default 20, max 100)
Success: 200 `{ bills, page, limit, total, totalPages }`; cashier responses omit cost prices

### POST /api/bills
Access: Any active user
Description: create bill. Step 1 lookup by clientRequestId, then one transaction for validation, totals, stock, points, bill, movements. Same cashier completed returns saved bill; cancelled or different cashier 409. Duplicate/transient retries lookup.
Request:
```json
{
  "clientRequestId": "uuid",
  "items": [{ "productId": "<id>", "quantity": 2 }],
  "customerId": "<id or omitted>",
  "pointsRedeemed": 0,
  "paymentMethod": "cash",
  "cashPaid": 50000
}
```
Success: 201 new bill, 200 replay of same cashier completed bill, with calculated totals, cashDue, change, points and store snapshot; cashier response omits cost prices.
Errors: 400 validation/missing/inactive product/insufficient stock/points; 409 clientRequestId conflict or cancelled bill; transaction failure rolled back.

### GET /api/bills/:id
Access: Own bill; cashier own only; manager/admin all
Success: 200 bill snapshot; cashier omits cost prices
Errors: 404 not found, cancelled bill, or not allowed

### POST /api/bills/:id/lock
Access: Own bill
Description: set lockedAt once on own completed bill. Repeats no-op; cancelled bill no-op; non-own rejected.
Request: none
Success: 200 bill (lockedAt set once; repeat or cancelled bill returns bill unchanged)
Errors: 404 missing; 403 not own; 409 invalid state

### POST /api/bills/:id/cancel
Access: Own bill
Description: cancel own latest bill (highest billNumber of any status), completed and unlocked; one transaction restores stock (even inactive products), logs cancel movements, reverses points (reject if balance goes below 0), marks cancelled. Refund is cashDue. Already cancelled returns success unchanged.
Request: none
Success: 200 cancelled bill (already cancelled returns bill unchanged)
Errors: 404 missing; 403 not own; 409 not latest, locked, or race lost

## Dashboard

### GET /api/dashboard
Access: Any active user, role-scoped
Description: Cashier sees own data; Manager/Admin see all. Returns today/month sales + bill counts, low stock (Manager/Admin), recent bills, paginated history.
Query: `page` (default 1), `limit` (default 20, max 100) for history.
Success: 200 `{ today: { sales, billCount }, month: { sales, billCount }, lowStock: [product], recentBills: [bill], history: { bills, page, limit, total, totalPages } }`. `lowStock` is omitted for cashiers and lists active products with `stock <= lowStockThreshold` for Manager/Admin. `recentBills` is the latest 5 completed bills. History and bills are role-scoped, exclude cancelled, and cashier responses omit cost prices.

## Reports
Access: Manager+.

### GET /api/reports/daily?date=YYYY-MM-DD
Description: Nepal day report on completed bills; excludes cancelled.
Success: 200 `{ date, sales, billCount, itemsSold, profit, bills }`, where `bills` are completed bills in that Nepal day.

### GET /api/reports/monthly?year=&month=
Description: Nepal month summary, per-day totals, top products; completed bills only.
Success: 200 `{ year, month, summary: { sales, billCount, itemsSold, profit }, daily: [{ date, sales, billCount, itemsSold, profit }], topProducts: [{ productId, name, sku, quantitySold, sales, profit }] }`

## Settings

### GET /api/settings
Access: Admin only
Description: returns store settings document (creates default if absent).
Success: 200 `{ storeName, address, phone, email, receiptSettings: { footerMessage } }`
Errors: 401 unauthenticated; 403 manager/cashier

### PUT /api/settings
Access: Admin only
Description: update whitelisted store fields and receipt footer message.
Request: `{ "storeName", "address", "phone", "email", "receiptSettings": { "footerMessage" } }`
Success: 200 updated settings
Errors: 400 validation
