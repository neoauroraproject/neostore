# Permissions & authorization

NeoStore uses a **central permission catalog** (`@neostore/permissions`).

## Prefer

```ts
can({ role, permission: 'products.update', scope: { kind: 'store', workspaceId } })
```

Avoid scattering `if (user.role === 'workspace_owner')` in business logic.

## Roles

| Role | Scope |
|------|--------|
| `super_admin` | Platform + any store (audited when acting in a store) |
| `workspace_owner` | Full store including billing, payments config, domains, API keys, team |
| `workspace_admin` | Store ops without billing / payment secrets / API keys / team / domain manage |
| `operator` | Orders, catalog edits, customers, analytics |
| `customer` | No seller admin permissions |

## Guards

- `WorkspaceGuardService.requireMember(userId, workspaceId, permission?)` — derives membership from session; never trust client `store_id` alone.
- `AuthorizationService.require` / `requirePlatform` for explicit scoped checks.
- `FeatureFlagsService.hasFeature('custom_domains', { workspaceId })` for capability gates.

## Audit

`AuditService.log` / `logImpersonation` — append-only; include `workspaceId`, `before`/`after` when practical.
