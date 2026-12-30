# Product

Target specification for BIRKi POS. Update this file when behavior changes.

## Purpose
Point of sale system for a single shop. Tracks products and stock, bills customers, records sales history, and reports sales.

## Users and roles
Admin inherits Manager, Manager inherits Cashier. API enforces roles and sidebar filters by role.

| Screen / capability | Cashier | Manager | Admin |
|---|---|---|---|
| Login, Billing, Customers | Yes | Yes | Yes |
| Dashboard + bill history | Own | All | All |
| Products, Inventory, Reports | No | Yes | Yes |
| Users, Settings | No | No | Yes |

- No public signup. One permanent admin, created by the seed.
- Admin account cannot be deactivated, demoted, deleted or reset through the API.

## Core features
- Products and categories: catalog, search, add/edit, optional opening stock, image upload.
- Inventory: stock in/out with reason and per-product movement history.
- Customers: search, add, details, purchase history. No edit/delete UI.
- Billing: product search/filter, cart capped at stock, find/add customer, redeem points, cash payment, receipt with PDF.
- Cancel bill: full rollback of stock, points and bill status; no time limit.
- Lock: locks a cashier's completed bill when leaving receipt.
- Users: admin creates Manager/Cashier accounts, activates/deactivates, resets passwords.
- Settings: store name, address, phone, email, receipt footer message, live receipt preview.
- Dashboard: today/month sales and bill counts, low stock, recent bills, paginated history.
- Reports: daily sales, bill count, items sold, profit, bills; monthly summary, per-day totals, top products.

## Business rules
- Money is stored as integer paisa and shown as Rs. Never use floats.
- Selling price is final MRP. No tax or discount fields.
- Server calculates totals. Client sends product IDs, quantities, `clientRequestId`, optional customer ID, points to redeem and cash paid.
- `lineTotal = sellingPrice × quantity`, `total = sum(lineTotal)`.
- Profit uses the price snapshot on the bill.
- Points: with a customer only. `pointsEarned = floor(total / 10000)` (1 point per Rs 100).
- 1 point = 100 paisa. Max redeem = `min(balance, floor(total / 100))`.
- `pointsValue = pointsRedeemed × 100`, `cashDue = total − pointsValue`, `change = cashPaid − cashDue`, `cashPaid >= cashDue`.
- `pointsBalance += pointsEarned − pointsRedeemed`.
- Repeated clicks or failed requests must not apply a change twice (`clientRequestId`).
- Sale and cancel update stock, points and bill in one transaction.
- Cancelled bills are excluded from lists, history, dashboard, reports and PDF. Direct fetch returns 404.
- Delete means deactivate for products and categories. A category with active products cannot be deactivated.
- Store UTC, display `Asia/Kathmandu`, query reports by Nepal day/month (UTC+05:45).
- Sales means sum of `total` on completed bills. Cash only. Single shop, one timezone and currency.

## Out of scope
- Discounts, signup, OTP
- Points ledger, cancelled-bill screen, email password reset
- Multiple shops, multiple currencies, non-cash payments
