# Theme Developer Guide

NeoStore themes control **presentation only**. They never change orders, wallets, payments, or other Core business logic.

Themes are **developer-defined packages** with a manifest + configuration schema. Sellers configure themes through the schema-driven Theme Editor. Arbitrary code cannot run from the admin UI, and sellers cannot edit theme source.

---

## 1. Theme structure

Recommended layout for a third-party theme package:

```text
my-theme/
  package.json
  src/
    index.ts          # defineTheme(...) export
    manifest.ts       # id, version, layouts, sections, groups
    schema.ts         # ThemeSettingField[]
    defaults.ts       # optional explicit defaults
  assets/             # static images (served by your host, referenced by URL)
  README.md
```

Register the theme with Core (official themes use `apps/api/src/extensions/official/register.ts`). Community themes load through the Extension Host as `type: 'theme'` and must also call `registerThemeDefinition()` from `@neostore/theme` so the editor/runtime can resolve schema + defaults.

---

## 2. Manifest

```ts
import { defineTheme } from '@neostore/sdk'; // or @neostore/theme

export default defineTheme({
  manifest: {
    id: 'vendor.theme.aurora',
    name: 'Aurora',
    description: 'Light marketplace with soft surfaces',
    author: 'You',
    version: '1.0.0',
    compatibility: { minCore: '0.4.0', maxCore: '0.x' },
    layouts: ['home', 'product', 'category', 'search'],
    sections: ['header', 'hero', 'categories', 'products', 'product_detail', 'footer'],
    groups: [
      { id: 'brand', label: 'Brand' },
      { id: 'colors', label: 'Colors' },
      { id: 'hero', label: 'Hero' },
    ],
    previewRoutes: [
      { id: 'home', label: 'Home', path: '/' },
      { id: 'product', label: 'Product', path: '/product' },
    ],
  },
  schema: [/* … */],
  defaults: {/* … */},
});
```

Rules:

- `id` must be stable (used as `StoreProfile.themeId`).
- Declare `compatibility.minCore` accurately.
- `layouts` / `sections` are **contracts** for which Core renderers your theme expects — not injectable React code.

---

## 3. Configuration schema

Supported field types:

| Type | Use |
|------|-----|
| `text` | Short strings |
| `textarea` | Longer plain text |
| `richtext` | Safe plain/markdown-ish text (no scripts; renderer escapes HTML) |
| `image` | Image URL |
| `color` | Hex color |
| `boolean` | Toggle |
| `select` | Enum with `options` |
| `number` | Numeric (use `validation.min/max`) |
| `url` | Absolute URL or store-relative path |
| `repeater` | List of objects via `itemFields` |

Every field supports:

- `key` — dot path (`colors.accent`, `hero.headline`)
- `label`, `description`
- `default`
- `group` — editor sidebar group
- `context` — contextual right panel (`header` \| `hero` \| `categories` \| `products` \| `product` \| `footer` \| `global`)
- `validation` — `required`, `min`, `max`, `minLength`, `maxLength`, `pattern`
- `visibleIf` — show when another key matches

Core builds the Theme Editor UI **only** from this schema. Do not hardcode theme-specific settings into Core.

---

## 4. Components & render pipeline

Themes do **not** ship executable admin components.

Storefront rendering:

1. Public catalog resolves `themeId` + published `themeConfig`.
2. `@neostore/theme` merges `defaults ← themeConfig` and emits CSS variables.
3. Core storefront layout/section renderers read `store.theme.config` (data) and apply `store.theme.cssVars`.

Known section ids (Marketplace theme):

- `header`, `hero`, `categories`, `products`, `product_detail`, `footer`

To support a new layout language, extend Core renderers (code review) — never eval theme config as code.

---

## 5. Assets

- Host images on your CDN or NeoStore media endpoints.
- Reference them as URLs in `image` fields (`brand.logoUrl`, `hero.imageUrl`).
- Favicon uses `brand.faviconUrl` when the storefront shell supports it.

---

## 6. Routes

Themes declare presentation for standard storefront routes:

| Route | Layout id |
|-------|-----------|
| `/` or `/:slug` | `home` |
| `/p/:id` | `product` |
| `/c/:id` | `category` |
| `/search` | `search` |

Themes must not invent new business routes that hit order/payment APIs differently.

---

## 7. Data contracts

Resolved public payload (simplified):

```json
{
  "store": {
    "title": "…",
    "slug": "…",
    "themeId": "neostore.theme.marketplace",
    "theme": {
      "id": "neostore.theme.marketplace",
      "version": "1.0.0",
      "config": { "colors": { "accent": "#10b981" }, "hero": { "…" : "…" } },
      "cssVars": { "--ns-theme-accent": "#10b981" },
      "sections": ["header", "hero", "…"],
      "layouts": ["home", "product", "…"]
    }
  },
  "categories": [],
  "products": []
}
```

Admin Theme APIs:

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/admin/workspaces/:id/theme` | Schema + draft + published |
| `PUT` | `/api/admin/workspaces/:id/theme/draft` | Save draft (validated) |
| `POST` | `/api/admin/workspaces/:id/theme/publish` | Publish draft → live |
| `POST` | `/api/admin/workspaces/:id/theme/reset` | `{ mode: "draft" \| "defaults" }` |
| `GET` | `/api/admin/workspaces/:id/theme/preview` | Real catalog + resolved theme |

Storage:

- `StoreProfile.themeConfig` — **published**
- `StoreProfile.themeDraft` — working copy
- `StoreProfile.themePublishedAt` — last publish time
- `StoreProfile.themeId` — active theme package

---

## 8. Responsive requirements

Every theme **must**:

1. Define usable layouts for viewport widths ≈ `390` (mobile), `768` (tablet), and `≥1024` (desktop).
2. Avoid horizontal overflow on product grids at 390px.
3. Keep hero type readable (`clamp` recommended).
4. Treat mobile preview in the Theme Editor as first-class — click sections on mobile width during QA.

The Marketplace default uses:

- fluid type (`clamp`)
- scrollable category chips
- adaptive product grid columns

---

## 9. Theme lifecycle

1. **Install / register** — Extension Host + `registerThemeDefinition`.
2. **Activate** — set workspace `themeId` (Appearance page or plugin enable; only one active theme).
3. **Configure** — sellers edit draft in Theme Editor (schema-driven).
4. **Preview** — live preview uses real products/categories; switch Draft vs Published.
5. **Publish** — draft copied to `themeConfig`; storefront reads published only.
6. **Reset** — discard draft back to published, or reload package defaults.
7. **Upgrade** — bump theme `version`; preserve seller config keys when possible; document breaking key renames.

---

## 10. Compatibility versions

- Set `compatibility.minCore` to the lowest NeoStore core that understands your section ids.
- Prefer additive schema changes (new keys with defaults).
- Never remove a key without a migration note.
- Core sanitizes config to known schema roots on save — unknown top-level keys are dropped.

---

## 11. Safety checklist

- [ ] No `eval`, no remote script URLs in config
- [ ] No Core imports that mutate orders/wallet/payments
- [ ] All seller-editable values declared in schema
- [ ] Rich text rendered escaped / markdown-safe
- [ ] Mobile, tablet, desktop verified in Theme Editor
- [ ] Publish/draft separation verified (unpublished draft never shows on public storefront)

---

## Default premium theme

**`neostore.theme.marketplace`** — Ink + Emerald marketplace theme (`@neostore/theme` → `marketplaceThemeDefinition`).

Open the editor at: `/admin/w/:workspaceId/theme`
