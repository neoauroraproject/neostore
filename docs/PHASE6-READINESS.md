# NeoStore Phase 6 — Production Readiness Report

**Date:** 2026-08-09  
**Verdict:** Hardened for safer self-hosting; **not** fully proven for high-volume commercial launch until sandbox payment E2E and restore drill are completed on a live stack.

## Completed / Fixed in this phase

| Area | Status |
|------|--------|
| Payment webhooks fail closed; manual `forceApprove` removed from public verify | Fixed |
| Cryptomus / NOWPayments create real provider invoices when keys configured | Fixed |
| Catalog mutate scoped by `workspaceId` (IDOR) | Fixed |
| Inventory reservation with `FOR UPDATE SKIP LOCKED` + workspace pool bind | Fixed |
| Entitlement delivery fails closed without reserved code | Fixed |
| Wallet purchase locking + ledger `idempotencyKey` | Fixed |
| Refund/reject wallet unwind only for wallet payments | Fixed |
| Cron HTTP requires super_admin or `CRON_SECRET` | Fixed |
| Public track DTO no longer returns customer token | Fixed |
| JWT fail-boot on weak secret in production; CORS allowlist; Swagger gated | Fixed |
| Telegram login requires verified `initData` in production | Fixed |
| Telegram bot token encryption + Bot API `sendMessage` for order notify | Fixed |
| Prisma migrate deploy (no default `--accept-data-loss`) | Fixed |
| Seed create-only (does not overwrite admin password on boot) | Fixed |
| Installer / `.env.example` public URL vars aligned | Fixed |
| `/api/health` (+ live/ready); API Compose healthcheck | Fixed |
| Backup/restore host scripts | Fixed |
| Super Admin fake “Phase next” home removed; redirects to live consoles | Fixed |
| Checkout payee instructions; no phantom default method | Fixed |
| Platform tickets empty state; double shell; wallet terminology | Fixed |
| Audit log viewer + backup status (`/platform/security`) | Fixed |
| Request ID structured HTTP logs | Fixed |
| Notification dispatcher (in-app + email dedupe) | Fixed |
| Server product search API + debounced storefront search | Fixed |
| Storefront SEO metadata / robots / sitemap basics | Fixed |
| Critical unit tests (`npm test` in `apps/api`) | Fixed |
| Product simplicity Cursor rule + `docs/TERMINOLOGY.md` | Fixed |
| Extension uninstall retains workspace settings unless `purgeData` | Fixed |

## Remaining / Known limitations

| Item | Notes |
|------|--------|
| Community extension **code execution** | Install is packaging/metadata; no sandboxed dynamic import |
| Full Telegram Mini App | `WebApp.ready()` only; not a dedicated TMA product shell |
| Redis / BullMQ worker | Redis container optional probe; app still mostly sync / in-process |
| Float money columns | Still Prisma `Float` — migrate to Decimal/minor units recommended |
| Multi-item cart | Intentional single-SKU checkout for v1 |
| Platform Coming Soon pages | Orders/products/payments etc. remain deep-link stubs |
| Panel update vs CLI | Panel path still docker pull/up via socket; CLI remains safer |
| Payment sandbox E2E | Requires operator-held Cryptomus/NOWPayments credentials |
| Restore drill | Scripts shipped; must be executed on staging once |

## Security risks (open)

1. Updater mounts Docker socket — treat Super Admin + storage write as host-equivalent privilege.
2. Float money + incomplete Decimal migration can cause rounding edge cases.
3. Media GET may still be insufficiently gated for sensitive receipts — review before untrusted tenancy.
4. CORS misconfiguration (empty allowlist in prod) can disable browser admin access — set `CORS_ORIGINS` / public URLs.
5. Never claim “secure” without an external penetration test.

## Performance risks

1. Search is SQL `ILIKE`, fine for modest catalogs; add trigram/index or Meili before large catalogs.
2. In-process rate limits reset on restart / don’t sync across replicas.
3. N+1 on heavy admin pages not fully profiled — measure under load.

## Release checklist (honest)

- [x] Authentication works (password/Google/Telegram verified path)
- [x] Workspace isolation improved (catalog mutate scoped; more reads already scoped)
- [x] Checkout / track do not trust browser return URL alone
- [x] Wallet debit concurrency hardened
- [x] Instant delivery inventory locking
- [x] Manual delivery staff approve path (webhooks cannot force manual paid)
- [x] Theme draft/publish isolation (pre-existing, retained)
- [x] Health checks
- [x] Audit log viewer
- [x] Backup scripts present
- [ ] Restore drill executed on staging (**operator action**)
- [ ] Live provider sandbox payment + webhook signed end-to-end (**operator action**)
- [ ] Installer verified on clean Ubuntu with new env vars (**operator action**)
- [ ] Load / pen test

## Recommended future work

1. Decimal/minor-unit money migration  
2. Sandboxed community extension runtime  
3. Dedicated Telegram Mini App UX  
4. Durable queue for email/Telegram if multi-instance  
5. Penetration test + performance baseline  

## Docs map

- Audit baseline: [`docs/PHASE6-AUDIT.md`](PHASE6-AUDIT.md)  
- Terminology: [`docs/TERMINOLOGY.md`](TERMINOLOGY.md)  
- Product simplicity: [`docs/PRODUCT-SIMPLICITY.md`](PRODUCT-SIMPLICITY.md)  
- Backup: `install/backup.sh`, `install/restore.sh`  

**No-fake-completion:** Surfaces that only UI-exist remain labeled Coming Soon / Known Limitation above.
