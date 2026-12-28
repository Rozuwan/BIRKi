# Plan 05: Customers and points

## Objective
Implement customers, search/details/history and points math used by billing.

## Tasks
- [ ] Add Customer model with unique normalized phone and pointsBalance.
- [ ] Add GET/POST /customers, GET /customers/:id, GET /customers/:id/bills any active user.
- [ ] Normalize phone; duplicate phone returns 409.
- [ ] No edit/delete UI or routes per spec.
- [ ] Customer history excludes cancelled; cashier sees own bills only and no cost prices.
- [ ] Add points utility functions and tests: earn floor(total/10000), max redeem min(balance, floor(total/100)), 1 point = 100 paisa, no customer = 0.
- [ ] Add tests for duplicate phone, phone normalization, cancelled exclusion, cashier scoping, cost hiding.

## Done when
Customers can be searched/added/viewed with correct history rules, points helpers are tested, and tests pass.
