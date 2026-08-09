# NeoStore Design System — Master

> Hierarchical source of truth. Page overrides live in `design-system/pages/`.
> Implementation tokens: `packages/ui/src/tokens.css` (`--ns-*`).

**Project:** NeoStore  
**Direction:** Ink + Emerald accent, light surfaces, Executive Dashboard density  
**Locked:** Reject indigo/purple/cream AI palettes

---

## Color

| Role | Hex | Token |
|------|-----|-------|
| Ink | `#0b0f14` | `--ns-ink` |
| Ink soft | `#1c2430` | `--ns-ink-soft` |
| Muted | `#5b6573` | `--ns-muted` |
| Surface | `#f3f5f7` | `--ns-surface` |
| Elevated | `#ffffff` | `--ns-surface-elevated` |
| Sunken | `#e7ecef` | `--ns-surface-sunken` |
| Border | `#d5dbe3` | `--ns-border` |
| Emerald accent | `#059669` | `--ns-accent` |
| Accent soft | `#d1fae5` | `--ns-accent-soft` |
| Accent ink | `#064e3b` | `--ns-accent-ink` |
| Success | `#047857` | `--ns-success` |
| Warning | `#b45309` | `--ns-warning` |
| Danger | `#b91c1c` | `--ns-danger` |

Platform (Super Admin) rail uses ink surfaces (`--ns-ink` sidebar) with emerald accents — not a clone of Seller light chrome.

---

## Typography

- **UI / body:** Plus Jakarta Sans (`--ns-font-sans`)
- **Display / brand marks:** Syne (`--ns-font-display`)
- Scale: xs → 4xl via `--ns-text-*`
- Avoid Inter / Roboto / Arial as brand defaults

---

## Spacing, radius, shadow, motion

- 4px grid: `--ns-space-1` … `--ns-space-16`
- Radius: sm 8 / md 12 / lg 16 / xl 24
- Shadows: soft elevation only (sm / md / lg) — do not stack heavy shadows
- Motion: 150 / 250 / 400ms, `prefers-reduced-motion` respected

---

## Icons

- SVG only via `Icon` / `CatalogIcon` in `@neostore/ui`
- One stroke style; never mix emoji/icons libraries ad hoc

---

## Components (`@neostore/ui`)

Button · Input · TextArea · Select · Badge · StatusBadge · Card · Skeleton · Avatar · Icon · Toast · Dialog · Alert · Tabs · Table · Pagination · Breadcrumbs · EmptyState · PageHeader · BottomNav · StoreShell · AppShell · NavSection · Sparkline · AreaChart

Presentational only — business logic stays in NestJS.

---

## UX rules

- Empty states: message + primary action
- Every major page: Loading / Skeleton / Empty / Error / Permission denied
- Active nav state always visible
- Mobile admin: intent bottom nav + More drawer (not first-N of sidebar)
- Seller ≠ Platform visual language

---

## Anti-patterns

- Purple-on-white / indigo wash backgrounds
- Cream + terracotta + serif cluster
- Flat CRUD sidebars dumping every route
- Long product forms showing irrelevant delivery fields
- Business rules in React
