# Plan 09: Users and settings screens, reset script

## Objective
Finish admin-only user management UI, settings and admin recovery script.

## Tasks
- [ ] Verify reset-admin.js reads hidden password prompt, hashes bcrypt 12, increments tokenVersion.
- [ ] Add Users screen: list, create manager/cashier, active toggle, reset password; no controls on admin row.
- [ ] Add Settings model unique key store; GET any user, PUT admin whitelisted fields (storeName, address, phone, footer).
- [ ] Add Settings screen for those fields.
- [ ] Add bill storeSnapshot usage on billing from settings.
- [ ] Add frontend role guards and sidebar filtering matching Admin > Manager > Cashier.
- [ ] Add tests for settings auth/whitelist, admin row UI/API protection, reset script behavior.

## Done when
Admin can manage users and settings, admin row is protected, reset script recovers admin, and tests pass.
