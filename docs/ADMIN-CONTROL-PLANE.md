# Admin Control Plane

North star: Super Admin configures the platform; Seller Admin configures their store. Incomplete screens stay out of primary nav (`PRODUCT-SIMPLICITY.md`).

This maps the Advanced Admin & Settings spec to what is live.

## Phase 1 (v0.11.0) — §§7–10

| Spec | Live |
|------|------|
| §7 Payment providers | Super Admin **Payments**: Neo Store Crypto via NOWPayments (API key, IPN, webhook URL, test connection) |
| §8 Method visibility | Global Neo Payments on/off; plan feature `neo_payments`; optional store block list in config |
| §9 Seller payment modes | Allow seller-owned gateways; allow seller crypto wallets |
| §10 Fee engine | Store override → plan `transaction_fee` → crypto provider % → global default. Snapshot stored on each `Payment` |

Money path (Mode A): buyer pays the **platform** NOWPayments account → signed IPN auto-approves the order → seller ledger is credited minus the recorded fee → Super Admin settles from Wallets.

Sellers only **opt in** under Payments & add-ons. They never see platform API keys.

## Later phases (not this release)

- §2 configurable dashboard widgets / MRR
- §3–6 structured Global Settings tabs (SMTP/OAuth already on Settings)
- §11–15 plan editor, coupons, subscription lifecycle UI
- §27 feature-flag UI (API already exists)
- §36–37 custom platform roles
- Additional Mode A adapters (Cryptomus, Telegram Stars)

## Config precedence

```text
Global security / feature flags
  → Plan entitlements
    → Tenant / store override
      → User permission
```

A store override cannot re-enable a globally disabled payment provider.
