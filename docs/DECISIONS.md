# Technical Decisions

Decisions from `FEATURES.md`. Do not change without updating this file.

## Decision: React + Vite + TypeScript + SCSS client with hooks and context
Status: Accepted

### Reason
Final system spec fixes the client stack.

### Consequences
- Use React, Vite, TypeScript, SCSS, React Router, React-PDF, native `fetch`.
- Use hooks + context for state.
- Do not add axios, Chart.js, Redux, react-query or Nodemailer.

## Decision: Express + MongoDB + Mongoose server
Status: Accepted

### Reason
Final system spec fixes the backend stack and relational data access.

### Consequences
- Use Node, Express, Mongoose, JWT, bcryptjs, ImageKit SDK, multer, helmet, express-rate-limit, cors, dotenv.
- Use MongoDB Atlas or local single-node replica set; transactions need it.

## Decision: Money stored as integer paisa
Status: Accepted

### Reason
Avoid float rounding errors in bills, points and reports.

### Consequences
- All money in DB and API is integer paisa.
- Format as Rs. only at display.
- Reject floats in money fields.

## Decision: No discounts or tax fields
Status: Accepted

### Reason
Final spec defines selling price as final MRP.

### Consequences
- No discount/tax fields or calculations on bill, product or settings.
- Out of scope: discounts.

## Decision: Server calculates bill totals
Status: Accepted

### Reason
Never trust client totals.

### Consequences
- Client sends product IDs, quantities, clientRequestId, optional customer ID, points redeemed and cash paid.
- Server checks products, stock, points, totals, cashDue and change.
- Client-displayed totals are display only.

## Decision: Roles Admin > Manager > Cashier enforced on server
Status: Accepted

### Reason
Role hierarchy defined by final spec.

### Consequences
- Admin inherits Manager; Manager inherits Cashier.
- API enforces roles; sidebar filters by role.
- No public signup or OTP; seed creates one permanent admin.
- Admin account protected from API deactivate/demote/delete/reset.

## Decision: Sale and cancel are single transactions
Status: Accepted

### Reason
Stock, points and bill must stay consistent.

### Consequences
- Bill create updates stock, movements, bill and points in one transaction.
- Cancel restores stock, logs movements, reverses points and marks cancelled in one transaction.
- Conditional updates guard stock and points; failures roll back fully.

## Decision: Idempotent billing with clientRequestId
Status: Accepted

### Reason
Repeated clicks or failed/retried requests must not apply a change twice.

### Consequences
- Request ID created once per cart, replaced only on New Sale.
- Cart and clientRequestId saved in localStorage per cashier.
- Bill.clientRequestId is unique.
- Same cashier completed bill returns saved bill; cancelled or different cashier returns 409.
- Unique indexes ready before server listens; duplicate/transient errors retry lookup.

## Decision: Lock and cancel rules
Status: Accepted

### Reason
Final spec defines receipt locking and full-rollback cancel.

### Consequences
- New Sale or leaving receipt calls lock; navigation waits for lock.
- Lock sets lockedAt only on own completed bill and repeats as no-op.
- Cancel only own latest bill (any status), completed and unlocked; no time limit.
- Manager/Admin cannot cancel another user's bill.
- Cancel refund is cashDue; already cancelled returns success; races use conditional update.

## Decision: Points rules
Status: Accepted

### Reason
Final spec defines customer loyalty points.

### Consequences
- Earn 1 point per Rs 100: `floor(total / 10000)` only with customer.
- 1 point = 100 paisa; max redeem `min(balance, floor(total / 100))`.
- Points updated only in sale/cancel transaction; balance never negative.
- No points ledger (accepted limit).

## Decision: UTC storage, Asia/Kathmandu display and queries
Status: Accepted

### Reason
Single shop timezone and correct daily/monthly boundaries.

### Consequences
- Store timestamps in UTC.
- Display and report queries use UTC+05:45.
- Daily/monthly reports query Nepal day/month boundaries.

## Decision: Cancelled bills excluded and direct fetch 404
Status: Accepted

### Reason
Final spec hides cancelled bills from normal flows.

### Consequences
- Exclude cancelled from lists, history, dashboard, reports and PDF.
- Direct fetch returns 404.
- No cancelled-bill screen (accepted limit).

## Decision: Soft deactivate products and categories
Status: Accepted

### Reason
Keep historical bills and references intact.

### Consequences
- DELETE deactivates instead of hard delete.
- Category with active products cannot be deactivated.
- Cancelled sale restores stock even if product is inactive.

## Decision: Image upload validation
Status: Accepted

### Reason
Do not trust filenames or declared types.

### Consequences
- multer size limit 2 MB.
- JPEG/PNG/WebP only; check actual file bytes.
- Store imageUrl and imageFileId via ImageKit.

## Decision: Cash-only single-shop system
Status: Accepted

### Reason
Accepted project scope.

### Consequences
- Payment method is cash only.
- No split/card/QR payments, multi-shop, multi-timezone or multi-currency.

## Decision: One feature per commit and push
Status: Accepted

### Reason
Keep history easy to review, revert and improve one feature at a time.

### Consequences
- Each feature gets its own commit containing its code, tests and affected docs.
- Do not mix multiple features or unrelated refactors in one commit.
- Stage explicit files per commit; never use `git add .` across mixed work.
- Keep plan checkbox updates and docs-only cleanup in a separate `docs:` commit.
- Commit subject uses `feat:`, `fix:`, `docs:`, `test:`, `refactor:` or `chore:` and names the one feature.
- Run relevant tests before pushing the feature.

## Decision: Backend complete before frontend UI
Status: Accepted

### Reason
Keep API and rules verified before UI depends on them.

### Consequences
- Implement and test all server plans before client UI work.
- Freeze API contract shapes before starting the client.
- Client UI tasks live in plan 11 and start only after backend plans complete.

## Decision: Accepted limits
Status: Accepted

### Reason
Explicitly excluded from spec.

### Consequences
- No points ledger, cancelled-bill screen, email reset or OTP.
- Single shop, cash only, one timezone and currency.
