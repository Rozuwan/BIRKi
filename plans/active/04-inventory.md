# Plan 04: Inventory

## Objective
Implement stock in/out with idempotent movement history and safe atomic updates.

## Tasks
- [ ] Add Manager+ GET /inventory with counts/status filters and per-product history.
- [ ] Add Manager+ POST /inventory/:productId/movements: type in/out (stored manual_in/manual_out), integer quantity > 0, reason, required clientRequestId; new movement 201, replay 200 saved result, conflict 409.
- [ ] Manual movement idempotency: lookup clientRequestId outside transaction; same user/product/type/quantity/reason returns saved result, mismatch or different user 409.
- [ ] Stock In/Out updates stock and writes movement in one transaction.
- [ ] Stock Out uses conditional update stock >= qty; never negative.
- [ ] Concurrent same clientRequestId commits once; loser retries lookup.
- [ ] Show status rules: 0 out, <= threshold low, else in stock.
- [ ] Client: Inventory page: counts/status filters, Stock In/Out with reason, same clientRequestId kept on retry and replaced only after success or form reset, per-product movement history.
- [ ] Add tests: negative/zero qty, missing reason/clientRequestId, insufficient stock, concurrent stock out, transaction rollback, replay 200 applies once, conflict 409, concurrent duplicate.

## Done when
Stock cannot go negative, every change has a movement with stockAfter and actor, replayed manual movements apply once, and tests pass.
