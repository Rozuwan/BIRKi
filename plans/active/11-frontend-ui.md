# Plan 11: Frontend UI

Run only after plans 02-08 backend and plan 10 backend checks are complete.

## Objective
Build the complete client against the frozen API contract.

## Tasks
- [ ] Client setup: add sass for SCSS, Vite `/api` proxy to port 5000, type check script that passes.
- [ ] Client auth: Login page, AuthContext token storage + `/auth/me` restore, ProtectedRoute guards, Layout sidebar filtered by role.
- [ ] Users screen: list, create manager/cashier, active toggle, reset password; no controls on admin row.
- [ ] Settings screen: store fields + receipt footer; live receipt preview component using sample data and current edits; do not store preview data or PDF config.
- [ ] Products page: table/search, add/edit form with image, category manager.
- [ ] Inventory page: counts/status filters, Stock In/Out with reason, keep same `clientRequestId` on retry and replace only after success or form reset, per-product movement history.
- [ ] Customers page: search, add, details; purchase history excludes cancelled and cashier sees own bills only.
- [ ] Billing page: product search/filter, cart capped at stock, customer find/add, points redeem, cash/change, receipt with React-PDF.
- [ ] Billing client safety: `clientRequestId` once per cart, localStorage cart per cashier, disable button in flight, clear on New Sale, show saved bill on mismatch/network recovery.
- [ ] Lock/cancel client: New Sale and leaving receipt call lock; navigation waits and stays on receipt with Retry on failure; disable New Sale and Cancel while request in flight.
- [ ] Dashboard and Reports screens without Chart.js.
- [ ] Build client and verify production build.

## Done when
All screens match `docs/PRODUCT.md` and `docs/API-CONTRACT.md`, role guards work, billing/lock/cancel safety rules hold in the UI, and the production build succeeds.
