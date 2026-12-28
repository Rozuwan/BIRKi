# Plan 08: Dashboard and reports

## Objective
Implement role-scoped dashboard and Nepal-time daily/monthly reports.

## Tasks
- [ ] Add time utils for UTC+05:45 day/month start/end conversion in UTC; test boundary dates.
- [ ] Add GET /dashboard: today/month sales + bill counts, low stock for Manager/Admin, recent bills, paginated history; cashier own, manager/admin all.
- [ ] Add GET /reports/daily?date= and /reports/monthly?year=&month= Manager+ only.
- [ ] Sales = sum total on completed bills; exclude cancelled; profit uses bill costPrice snapshot.
- [ ] Daily: sales, bill count, items sold, profit, bills.
- [ ] Monthly: summary, per-day totals, top products.
- [ ] Add Dashboard and Reports screens without Chart.js.
- [ ] Add tests: Nepal day/month boundaries, cancelled exclusion, cashier scoping, profit snapshot, role access.

## Done when
Dashboard and reports return correct role-scoped Nepal-time numbers excluding cancelled bills, and tests pass.
