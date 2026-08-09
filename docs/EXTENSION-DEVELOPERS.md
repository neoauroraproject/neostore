# NeoStore Extension Developers Guide

NeoStore is an **extensible platform**. The Core stays stable. New capabilities ship as extensions through the official SDK — not by forking Core.

Themes remain independent ([THEME-DEVELOPERS.md](./THEME-DEVELOPERS.md)). Payments, integrations, notifications, product types, and more are extensions.

---

## Principles

1. **Never modify Core source** to add a feature if it can be an extension.
2. **Declare permissions explicitly** — no unrestricted access by default.
3. **Use Official APIs only** — no direct Prisma / DB table access from extensions.
4. **No arbitrary git install** — packages must pass manifest, compatibility, dependency, checksum, and optional signature checks.
5. **Disable ≠ delete** — disabling keeps settings and workspace data.

Process/container isolation for untrusted third-party JS is a future hardening layer. Phase 5 ships a **controlled API + signed registry/tarball** model.

---

## Extension types

| Type | Purpose |
|------|---------|
| `payment_gateway` | Checkout & webhook verification |
| `delivery_provider` | Fulfillment / entitlement provisioning |
| `product_type` | Product typology + field validation |
| `auth_provider` | Alternate authentication |
| `email_provider` | Transactional email |
| `notification_provider` | Customer/seller notifications |
| `analytics` | Metrics exporters |
| `integration` | Generic third-party glue |
| `crm` | CRM sync |
| `erp` | ERP sync |
| `hosting` | Hosting control panels (Hestia, cPanel, …) |
| `telegram` | Telegram bots / notifications |
| `discord` | Discord bots / webhooks |
| `ai_provider` | AI assistants |
| `importer` / `exporter` | Data ports |
| `theme` | Storefront presentation (see Theme docs) |
| `widget` / `report` / `automation` / `shipping_provider` | Additional surfaces |

---

## Manifest

Every extension requires `neostore.extension.json`:

```json
{
  "id": "vendor.payment.cryptomus",
  "name": "Cryptomus",
  "description": "Crypto payments via Cryptomus",
  "author": "Your Co",
  "version": "1.2.0",
  "type": "payment_gateway",
  "compatibility": { "minCore": "0.5.0", "maxCore": "0.x" },
  "permissions": ["payment", "orders", "settings", "webhook", "logging"],
  "dependencies": [],
  "contributes": {
    "settings": [
      { "key": "merchantId", "type": "string", "label": "Merchant ID", "required": true },
      { "key": "apiKey", "type": "secret", "label": "API key", "required": true }
    ],
    "webhooks": ["/api/webhooks/payments/cryptomus"]
  },
  "channel": "community"
}
```

### Required fields

- `name`, `id`, `version`, `author`, `description`, `type`
- `compatibility.minCore`
- `permissions[]`
- Optional: `dependencies`, `contributes`, `deprecated`, `channel`

---

## Permissions

Declare only what you need:

| Permission | Grants |
|------------|--------|
| `payment` | Read payment records |
| `orders` | Read orders |
| `products` | Read products |
| `users` | Read user profiles (limited fields) |
| `wallet` | Read customer wallet balances |
| `notifications` | Create customer notifications |
| `settings` | Read/write **this extension's** workspace settings |
| `storage` | Put/get files under `ext://{extensionId}/…` |
| `webhook` | Register outbound webhook endpoints |
| `reports` | Reserved for report extensions |
| `logging` | Structured logs with metadata |
| `events` | Emit **namespaced** `ext.{id}.*` events only |

Core rejects Official API calls when a permission is missing.

---

## Official SDK APIs

Package: `@neostore/sdk`

```ts
import { defineExtension, validateExtensionManifest, CORE_EVENTS, CORE_HOOKS } from '@neostore/sdk';
```

### Context.api

Injected as `ctx.api` on every extension invocation:

- `users.get` / `users.findByEmail`
- `products.list` / `products.get`
- `orders.get` / `orders.list`
- `payments.getByOrder`
- `wallet.balance`
- `notifications.notify`
- `storage.put` / `storage.getUrl`
- `settings.get` / `settings.set` (extension-scoped)
- `logging.info|warn|error`
- `events.emit` (namespaced)
- `webhooks.register`

### Events (`CORE_EVENTS`)

Core emits (extensions subscribe via Host / future worker):

`UserCreated`, `OrderCreated`, `PaymentCreated`, `PaymentCompleted`, `WalletDeposited`, `ProductPurchased`, `OrderDelivered`, `TicketCreated`, `SettlementCreated`, …

### Hooks (`CORE_HOOKS`)

Controlled mutation points:

`beforeOrderCreate`, `afterOrderCreate`, `beforePayment`, `afterPayment`, `beforeWalletDeposit`, `afterWalletDeposit`, `beforeFulfillment`, `afterFulfillment`, …

Hooks may merge fields or set `__veto` / `__vetoReason`.

---

## Installation (controlled)

**Never** `git clone` and execute arbitrary repositories.

### Registry package

1. Build package `{ manifest, files }`
2. `checksumSha256 = sha256(canonical JSON)`
3. Optional: `signature = HMAC-SHA256(secret, payload)` using operator’s `EXTENSION_REGISTRY_SIGNING_SECRET`
4. Publish to `extensions/registry/catalog.json` (or private mirror)
5. Super Admin → Extension Manager → **Available** → Install  
   or `POST /api/admin/extensions/install/registry`

### Direct package install

`POST /api/admin/extensions/install/package`

```json
{
  "manifest": { "...": "..." },
  "files": { "neostore.extension.json": "...", "README.md": "..." },
  "checksumSha256": "<hex>",
  "signature": "<hex optional>",
  "channel": "community"
}
```

Before install Core will:

1. Validate manifest  
2. Validate Core compatibility  
3. Validate dependencies  
4. Display/persist permissions  
5. Verify checksum  
6. Verify signature when present / when `EXTENSION_REQUIRE_SIGNATURE=1`

### Preview

`POST /api/admin/extensions/install/preview` → returns errors, warnings, permissions, missing deps.

---

## Extension Manager (Super Admin)

Tabs:

| Tab | Contents |
|-----|----------|
| Installed | All packages on this instance |
| Available | Registry packages not yet installed |
| Updates | Newer registry versions |
| Disabled | Globally disabled |
| Official | Bundled / official channel |
| Community | Community channel |

Actions: Install · Activate · Configure (seller workspace settings) · Disable · Update (re-install newer package) · Uninstall (optional purge).

---

## Versioning & deprecation

- **Core** version: `0.5.0` (`CORE_VERSION` in `@neostore/sdk`)
- **Extension** semver in manifest
- **Dependencies**: `"other.ext"` or `"other.ext@1.0.0"` (id checked today; semver range expansion planned)
- **Deprecation**:

```json
"deprecated": {
  "since": "1.4.0",
  "message": "Use vendor.payment.v2",
  "successor": "vendor.payment.v2"
}
```

Policy: additive changes preferred; breaking permission or payload changes require a major version and `compatibility.minCore` bump.

---

## Example tutorials

### 1. Cryptomus Payment Extension

Official reference implementation already ships as `neostore.payment.cryptomus`:

- Type: `payment_gateway`
- Methods: `createIntent`, `verify` (signature + paid status)
- Permissions: `payment`, `settings`, `webhook`
- Webhook: `/api/webhooks/cryptomus` (or generic `/api/webhooks/payments/:gatewayId`)

Clone the pattern: implement verify with authenticity checks; never trust client status alone; let Core handle order transitions via `approve()` after verify.

### 2. HestiaCP Integration

See registry package `example.integration.hestiacp` (`type: hosting`).

1. Declare `settings` for `apiUrl` + `apiKey` (secret).  
2. Listen for `OrderDelivered` / `ProductPurchased` (future worker) or use webhook registration.  
3. Call Hestia API **from your isolated worker** using credentials from `ctx.settings`.  
4. Never store Hestia tokens in Core tables yourself — use `settings` API.

### 3. WHMCS Integration

Same as hosting/CRM pattern:

- Type: `erp` or `integration`
- Permissions: `orders`, `users`, `settings`, `webhook`, `logging`
- Sync invoices on `PaymentCompleted` and `SettlementCreated`

### 4. Telegram Notification Extension

Registry example: `example.notification.telegram` (`type: telegram`).

```ts
// Conceptual — official in-process plugins use ExtensionContext
async function onPaymentCompleted(ctx, payload) {
  if (!ctx.hasPermission('notifications')) return;
  await ctx.api.notifications.notify({
    workspaceId: String(payload.workspaceId),
    customerId: payload.customerId as string | undefined,
    title: 'Payment received',
    message: `Order ${payload.orderId} is paid`,
    type: 'payment',
  });
  // Also call Telegram Bot API with ctx.settings.botToken
}
```

### 5. Custom Product Type

```ts
import { defineExtension } from '@neostore/sdk';

export default defineExtension({
  id: 'vendor.product.giftcard',
  type: 'product_type',
  productType: 'GiftCard',
  validateFields(fields) {
    if (!fields.region) return { ok: false, errors: ['region required'] };
    return { ok: true };
  },
});
```

Register via official bundle or metadata package + product type host registration (official path today).

---

## ZIP install (admin UI)

Super Admins can upload a `.zip` from **Platform → Plugins** (same idea as WordPress).

### Package layout

```
my-plugin/
  neostore.extension.json   # required
  README.md                 # optional
```

Or put the same files at the ZIP root. Max size 8MB.

### Flow

1. Upload ZIP → `POST /api/admin/extensions/install/zip` (multipart field `file`)
2. Host finds `neostore.extension.json`, validates against Core compatibility + permissions
3. Files are stored under the extensions data directory; row written to `InstalledExtension`
4. Community packages register **metadata only** — JS inside the ZIP is **not** executed in the API process

Sellers configure payment payee fields under **Payments & add-ons → Settings** (activate/deactivate per store).

---

## Security checklist

- [ ] No Core source edits  
- [ ] No raw SQL / Prisma from extension code  
- [ ] Secrets only via `contributes.settings` type `secret`  
- [ ] No shell / `child_process`  
- [ ] Checksum (+ signature in production)  
- [ ] Least-privilege permissions  
- [ ] Disable keeps data; uninstall with purge is explicit  

---

## Related docs

- [EXTENSIONS.md](./EXTENSIONS.md) — platform overview  
- [THEME-DEVELOPERS.md](./THEME-DEVELOPERS.md) — themes  
- [ARCHITECTURE-PHASE4-PLUGIN-HOST.md](./ARCHITECTURE-PHASE4-PLUGIN-HOST.md) — host lifecycle  
- Examples under `examples/extensions/` and `extensions/registry/catalog.json`
