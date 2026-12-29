# Plan 05: Customers and points

## Objective
Implement customers, search/details and points math used by billing.

## Tasks
- [ ] Add Customer model with unique normalized phone and pointsBalance.
- [ ] Add GET/POST /customers, GET /customers/:id any active user.
- [ ] Normalize phone; duplicate phone returns 409.
- [ ] No edit/delete UI or routes per spec.
- [ ] Client: Customers page: search, add, details.
- [ ] Add points utility functions and tests: earn floor(total/10000), max redeem min(balance, floor(total/100)), 1 point = 100 paisa, no customer = 0.
- [ ] Add tests for duplicate phone, phone normalization.

## Done when
Customers can be searched/added/viewed, points helpers are tested, and tests pass.
