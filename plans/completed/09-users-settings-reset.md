# Plan 09: Users and settings backend, reset script

## Objective
Finish admin-only users/settings API, admin protection and recovery script.

## Tasks
- [x] Verify reset-admin.js reads hidden password prompt, hashes bcrypt 12, increments tokenVersion.
- [x] Add admin-only GET /settings and PUT /settings whitelisted fields (storeName, address, phone, email, receiptSettings.footerMessage).
- [x] Add tests for settings auth/whitelist, admin API protection, reset script behavior.

## Done when
Admin API can manage users and settings, admin row is protected, reset script recovers admin, and tests pass.
