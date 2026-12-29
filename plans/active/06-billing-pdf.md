# Plan 06: Billing and PDF

## Objective
Implement server-calculated billing, customer purchase history, idempotency, receipt and PDF.

## Tasks
- [ ] Add Bill and Counter models with unique billNumber and clientRequestId.
- [ ] Add billing service validating items, merging duplicates, rejecting inactive/missing products, checking stock and points.
- [ ] Calculate lineTotal, total, pointsEarned, pointsRedeemed, pointsValue, cashDue, change on server; cashPaid >= cashDue.
- [ ] Allocate bill number atomically inside transaction.
- [ ] Decrement stock conditionally, create bill + sale movements + update points in one transaction.
- [ ] Implement step 1 idempotency lookup, same cashier completed returns bill, cancelled/different cashier 409, duplicate/transient retry lookup, step 9 re-read after failure.
- [ ] Add GET /bills (cashier own, exclude cancelled), GET /bills/:id (404 cancelled/non-own), cost hiding for cashiers.
- [ ] Add GET /customers/:id/bills any active user: exclude cancelled; cashier sees own bills only and no cost prices.
- [ ] Client: customer purchase history on Customers detail page (excludes cancelled, cashier own bills only).
- [ ] Add Billing page: product search/filter, cart capped at stock, customer find/add, points redeem, cash/change, receipt, React-PDF.
- [ ] Client: clientRequestId once per cart, localStorage cart per cashier, disable button in flight, clear on New Sale, show saved bill on mismatch/network recovery.
- [ ] Add tests: points math, validation, duplicate items, concurrency stock, truly concurrent same-key/retried requests, failed transaction rollback, cost hiding, customer history cancelled exclusion, cashier scoping.

## Done when
Bill creation is atomic and idempotent, totals/points match spec, receipt/PDF works for own bills, customer history rules hold, and tests pass.
