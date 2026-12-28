# Plan 10: Tests and deploy

## Objective
Complete test coverage from FEATURES section 12 and prepare deployment.

## Tasks
- [ ] Review test list from FEATURES section 12; add missing tests (points math, Nepal boundaries, stock concurrency, duplicate, concurrent same-key/retried, lock on cancelled, cancel inactive product, upload limits, cancel rollback, double cancel/lock, cancel after lock/newer bill, chain-cancel, negative points reversal, failed-transaction rollback, password reset ends sessions, admin protection, negative/empty input, inactive products, lock/cancel race, roles/cost hiding).
- [ ] Run full server tests and record actual command/results.
- [ ] Build client and verify production build.
- [ ] Set required env in deployment: PORT, MONGODB_URI, JWT_SECRET, CLIENT_ORIGIN, ImageKit keys.
- [ ] Verify startup fails fast on missing env or index build failure.
- [ ] Verify MongoDB replica set in target environment.
- [ ] Update README and AGENTS.md with verified run/test/deploy commands.
- [ ] Review docs consistency and move completed plans to plans/completed/.

## Done when
All required tests pass in a recorded run, client build succeeds, deploy startup checks pass, commands documented, and docs match code.
