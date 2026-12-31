# Plan 07: Lock and cancel API

## Objective
Implement receipt lock and full-rollback cancel API with race safety.

## Tasks
- [ ] POST /bills/:id/lock: own completed bill only, set lockedAt once, repeats/cancelled no-op, reject other users.
- [ ] POST /bills/:id/cancel exact order: own check, already cancelled success no-op, require latest own bill by highest billNumber (any status), completed, unlocked.
- [ ] Cancel transaction: conditional update status completed + lockedAt null must match one; restore stock including inactive; write cancel movements; reverse points (+redeemed - earned) reject below 0.
- [ ] Refund amount is cashDue.
- [ ] Cancelled bills excluded from lists/history/dashboard/reports/PDF; direct fetch 404.
- [ ] Add tests: lock on cancelled, cancel after lock, double cancel, cancel after newer bill, chain-cancel, lock/cancel race, inactive product restore, negative points reversal, rollback.

## Done when
Only latest own unlocked completed bill can cancel, races safe, stock/points/bill roll back together, and API tests pass.
