# Plan 09: Users and settings screens, reset script

## Objective
Finish admin-only user management UI, settings and admin recovery script.

## Tasks
- [ ] Verify reset-admin.js reads hidden password prompt, hashes bcrypt 12, increments tokenVersion.
- [ ] Add Users screen: list, create manager/cashier, active toggle, reset password; no controls on admin row.
- [ ] Add GET /settings any user, PUT admin whitelisted fields (storeName, address, phone, email, receiptSettings.footerMessage).
- [ ] Add Settings screen for those fields.
- [ ] Add live receipt preview component using sample data and current settings edits; do not store preview data or PDF config.
- [ ] Add bill storeSnapshot usage on billing from settings.
- [ ] Add tests for settings auth/whitelist, admin row UI/API protection, reset script behavior.

## Done when
Admin can manage users and settings, admin row is protected, reset script recovers admin, and tests pass.
