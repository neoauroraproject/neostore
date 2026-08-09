# NeoStore Design System

Source of truth: [`design-system/MASTER.md`](../design-system/MASTER.md)

Implementation package: `@neostore/ui` (`packages/ui`)

## Tokens

Import via `@neostore/ui/tokens.css` or `@neostore/ui/styles.css`.

- Direction: Ink + Emerald accent, light surfaces
- Fonts: Plus Jakarta Sans (UI), Syne (display)
- CSS variables prefix: `--ns-*`

## Components

| Primitive | Notes |
|-----------|--------|
| Button, Input, TextArea, Select | Form controls |
| Card, Badge, StatusBadge, Avatar | Surfaces / status |
| Skeleton, EmptyState, PageHeader | Page chrome / states |
| Icon, CatalogIcon | SVG only |
| Tabs, Dialog, Alert, ToastProvider | Overlay / feedback |
| Table, Pagination, Breadcrumbs | Data display |
| Sparkline, AreaChart, BarChart | Lightweight SVG charts |
| StoreShell, BottomNav | Storefront chrome |
| AppShell, NavSection | Admin grouped navigation |

All components are presentational. Business rules stay in NestJS.
