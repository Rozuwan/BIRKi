# Plan 06: Billing API

## Objective
Implement server-calculated billing, customer purchase history, and idempotent billing API.

## Tasks
- [ ] Add Bill and Counter models with unique billNumber and clientRequestId.
- [ ] Add billing service validating items, merging duplicates, rejecting inactive/missing products, checking stock and points.
- [ ] Calculate lineTotal, total, pointsEarned, pointsRedeemed, pointsValue, cashDue, change on server; cashPaid >= cashDue.
- [ ] Allocate bill number atomically inside transaction.
- [ ] Decrement stock conditionally, create bill + sale movements + update points in one transaction.
- [ ] Save storeSnapshot on each bill from current settings.
- [ ] Implement step 1 idempotency lookup, same cashier completed returns bill, cancelled/different cashier 409, duplicate/transient retry lookup, step 9 re-read after failure.
- [ ] Add GET /bills (cashier own, exclude cancelled, pagination), GET /bills/:id (404 cancelled/non-own), cost hiding for cashiers.
- [ ] Add GET /customers/:id/bills any active user: exclude cancelled; cashier sees own bills only and no cost prices.
- [ ] Add tests: points math, validation, duplicate items, concurrency stock, truly concurrent same-key/retried requests, failed transaction rollback, cost hiding, customer history cancelled exclusion, cashier scoping, storeSnapshot.

## Done when
Bill creation is atomic and idempotent, totals/points match spec, customer history rules hold, and API tests pass.
