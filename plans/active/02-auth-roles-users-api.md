# Plan 02: Login, roles and Users API

## Objective
Implement Auth, role hierarchy and admin-managed users API.

## Tasks
- [ ] Add User model with unique email index, bcrypt cost 12, isActive, tokenVersion.
- [ ] Add Settings model with unique key store.
- [ ] Add auth middleware checking JWT expiry, isActive and tokenVersion; enforce Admin > Manager > Cashier on server.
- [ ] Add POST /auth/login with rate limit, email normalization and inactive rejection.
- [ ] Add GET /auth/me validated through middleware.
- [ ] Add Admin-only users routes: list, create manager/cashier only, status toggle, password reset min 8 bumping tokenVersion.
- [ ] Protect admin account from deactivate/demote/delete/reset via API.
- [ ] Add seed admin + default settings + reset-admin.js hidden-prompt password reset.
- [ ] Client: Login page, AuthContext token storage, Layout with role-filtered sidebar, ProtectedRoute route guards.
- [ ] Add tests: inactive/tokenVersion, reset ends sessions, admin protection, role checks.

## Done when
Login works for seeded admin, protected routes reject inactive/stale tokens, admin cannot harm own account through API, and tests pass.
