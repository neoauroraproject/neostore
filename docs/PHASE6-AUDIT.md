# NeoStore Phase 6 — Production Audit Report

**Date:** 2026-08-09  
**Verdict:** Not ready for paid commercial traffic until Wave 1–2 P0 items are closed and a restore drill is verified.

## Five-perspective summary

### Customer
Checkout may default to bank transfer without payee instructions; payment confirmation must come from verified webhooks (historically forgeable); public track leaked portal tokens; portal uses technical “ledger” / token language; single-SKU checkout is intentional for v1; SEO metadata is static.

### Seller
Products and wallet exist, but money labels are split (Available / Settleable / Ledger); order/customer details dumped JSON; extension IDs surface in setup; Telegram/Notifications stubs conflict with Settings that did not truly send messages.

### Super Admin
`/admin` home showed fake “Phase next” metrics; platform overview was a link grid; tickets empty = infinite skeleton; nested PlatformShell bugs; many Coming Soon deep links; no health, backups, or audit viewer at audit time.

### Developer
Theme draft/publish isolation is real. Official plugins run in-process. Community packages install as metadata without sandboxed code execution. OpenAPI UI mounts with thin annotations. Automated tests were absent. SDK CLI remains future work.

### System administrator
Ubuntu installer + Compose + Caddy exists, but boot used `db push --accept-data-loss`, seed overwrote admin passwords, installer URL env names mismatched API readers, Redis unused, no backups, panel update ≠ CLI update, docker.sock updater is host-privileged, no `/health` at audit time.

## Explicit NOT IMPLEMENTED / PLACEHOLDER (baseline)

| Area | Baseline reality |
|------|------------------|
| Cryptomus / NOWPayments createIntent | Fabricated checkout URLs |
| Manual webhook `forceApprove` | Public forge path |
| Extension community code execution | Install/register stub |
| Telegram Bot API send / Mini App | Partial verify; outbound missing; TMA missing |
| Redis / BullMQ / worker | Compose Redis only |
| Backups / restore | Missing |
| `/health` | Missing |
| Request-ID structured logs | Missing |
| Audit log viewer | Writes only |
| Email templates / unified notifications | SMTP raw + partial in-app |
| Server search index | Client filter only |
| Storefront SEO | Root metadata only |
| Automated tests | None |
| Prisma migrate deploy | lockfile only |
| Platform ops stubs | ComingSoon pages |
| Cart / multi-item checkout | Not built (intentional v1) |

## P0 — Critical

1. Forgeable payment webhooks (`forceApprove`, empty-secret unsigned, default `paid=true`)
2. Fake provider invoice URLs
3. Catalog cross-tenant mutate IDOR
4. Inventory race / synthetic entitlement codes
5. Wallet debit race / missing ledger uniqueness
6. Money cron HTTP reachable by any JWT
7. Destructive boot migration + password reseed
8. Installer URL env mismatch
9. Checkout without payee instructions
10. Telegram login spoof + no outbound
11. Public track leaks customer token
12. Super Admin fake home metrics

## P1 — Important

Membership RBAC enforcement; refund/reject financial unwind; PaymentEvent recovery; pool workspace bind; Decimal money; JWT/CORS/Swagger production gates; health + backups; wallet UX storytelling; OpenAPI; critical tests; docs truth; notification dispatcher; server search.

## P2 — Polish

Actionable dashboards; theme preview URL; terminology glossary; a11y/responsive; email templates; extension uninstall retention; storefront visual polish; SEO; audit viewer UI.

## P3 — Future

Sandboxed community extensions; full TMA product; Meili/ES; S3; multi-replica Redis rate limits; 2FA/CSRF; multi-item cart; WebSockets.

## Release checklist (baseline → track in PHASE6-READINESS.md)

Map each item to Fixed / Remaining / Known Limitation after remediation. Never mark complete for UI-only surfaces.

## Product simplicity

Incomplete surfaces stay out of primary nav. No fake KPIs. No NestJS/engine jargon in operator UI. One money story for sellers. Complexity stays in architecture.
