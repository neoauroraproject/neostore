# Phase 2 — Identity, Authentication & Seller System

**Status:** Implemented in Core (binding)

## Model

- One central `User` identity (`email` / `telegramId` / `googleSub`)
- Contextual access via `WorkspaceMember.role` and optional platform `User.role = super_admin`
- Storefront shoppers remain `Customer` rows **linked** by `Customer.userId`
- Seller privileges are **not** self-serve: `SellerApplication` → Super Admin review → Workspace

## Auth APIs (`/api/auth`)

| Endpoint | Purpose |
|----------|---------|
| `POST /register` | Create User (`intent=customer\|seller`); seller creates pending application |
| `POST /login` | Password login + session + refresh token |
| `POST /refresh` | Rotate refresh / access |
| `POST /logout` | Revoke session(s) |
| `POST /forgot-password` / `reset-password` | Email reset tokens |
| `POST /verify-email` / `resend-verification` | Email verification |
| `POST /change-password` | Authenticated password change (revokes sessions) |
| `POST /telegram` | Telegram id or Mini App `initData` (HMAC) |
| `POST /seller/apply` · `GET /seller/application` | Seller application |
| `GET /sessions` · `DELETE /sessions/:id` | Session management |
| `GET /me` | User + workspaces + application + permissions |

## Platform seller ops

`/api/admin/platform/applications*` · `/api/admin/platform/sellers*`

Approve creates Workspace + owner membership. Suspend/reactivate updates workspace + owner `User.status`.

## Security

- bcrypt cost 12, login lockout, in-process rate limits
- Access JWT + refresh session rows (`Session`)
- AuditLog for privileged identity/seller actions
- RBAC helper: `apps/api/src/auth/rbac.ts` (backend only)
- `WorkspaceGuardService` allows `super_admin`; blocks suspended workspaces for sellers
- Global extension admin routes require Super Admin

## Seed

Installer still creates the primary store owner for bootstrap. Set `SEED_SUPER_ADMIN=true` to promote `ADMIN_EMAIL` to `super_admin`.
