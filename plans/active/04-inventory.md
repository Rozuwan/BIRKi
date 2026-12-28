# Plan 04: Inventory

## Objective
Implement stock in/out with movement history and safe atomic updates.

## Tasks
- [ ] Add StockMovement model and indexes.
- [ ] Add Manager+ GET /inventory with counts/status filters and per-product history.
- [ ] Add Manager+ POST /inventory/:productId/movements requiring integer quantity > 0 and reason.
- [ ] Stock In/Out updates stock and writes movement in one transaction.
- [ ] Stock Out uses conditional update stock >= qty; never negative.
- [ ] Show status rules: 0 out, <= threshold low, else in stock.
- [ ] Add tests: negative/zero qty, missing reason, insufficient stock, concurrent stock out, transaction rollback.

## Done when
Stock cannot go negative, every change has a movement with stockAfter and actor, and tests pass.
