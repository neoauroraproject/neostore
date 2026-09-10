/**
 * Central permission catalog for NeoStore.
 * Prefer can(user, 'products.update', { workspaceId }) over role-name checks.
 */

export const PERMISSIONS = {
  // —— Platform ——
  PLATFORM_MANAGE: 'platform.manage',
  PLATFORM_SELLERS: 'platform.sellers',
  PLATFORM_APPLICATIONS: 'platform.applications',
  PLATFORM_AUDIT: 'platform.audit',
  PLATFORM_PLANS: 'platform.plans',
  PLATFORM_FLAGS: 'platform.flags',
  PLATFORM_POLICY: 'platform.policy',

  // —— Store / workspace ——
  WORKSPACE_READ: 'stores.view',
  WORKSPACE_MANAGE: 'stores.update',
  STORES_SUSPEND: 'stores.suspend',
  STORES_DELETE: 'stores.delete',

  // —— Catalog (legacy alias keys retained for call sites) ——
  CATALOG_MANAGE: 'catalog.manage',
  PRODUCTS_VIEW: 'products.view',
  PRODUCTS_CREATE: 'products.create',
  PRODUCTS_UPDATE: 'products.update',
  PRODUCTS_DELETE: 'products.delete',
  PRODUCTS_PUBLISH: 'products.publish',
  PRODUCTS_REVIEW: 'products.review',

  // —— Orders ——
  ORDERS_MANAGE: 'orders.manage',
  ORDERS_VIEW: 'orders.view',
  ORDERS_UPDATE: 'orders.update',
  ORDERS_CANCEL: 'orders.cancel',
  ORDERS_REFUND: 'orders.refund',

  // —— Customers ——
  CUSTOMERS_READ: 'customers.view',
  CUSTOMERS_UPDATE: 'customers.update',
  CUSTOMERS_DELETE: 'customers.delete',

  // —— Payments / finance ——
  FINANCE_READ: 'finance.read',
  FINANCE_MANAGE: 'finance.manage',
  PAYMENTS_VIEW: 'payments.view',
  PAYMENTS_CONFIGURE: 'payments.configure',
  PAYMENTS_REFUND: 'payments.refund',
  BILLING_VIEW: 'billing.view',
  BILLING_MANAGE: 'billing.manage',

  // —— Domains / Telegram / API ——
  DOMAINS_VIEW: 'domains.view',
  DOMAINS_MANAGE: 'domains.manage',
  TELEGRAM_VIEW: 'telegram.view',
  TELEGRAM_MANAGE: 'telegram.manage',
  API_VIEW: 'api.view',
  API_MANAGE: 'api.manage',
  API_CREATE_KEY: 'api.create_key',
  API_REVOKE_KEY: 'api.revoke_key',

  // —— Integrations / plugins ——
  INTEGRATIONS_VIEW: 'integrations.view',
  INTEGRATIONS_MANAGE: 'integrations.manage',
  EXTENSIONS_MANAGE: 'plugins.manage',
  PLUGINS_VIEW: 'plugins.view',
  PLUGINS_INSTALL: 'plugins.install',
  PLUGINS_CONFIGURE: 'plugins.configure',
  PLUGINS_ENABLE: 'plugins.enable',

  // —— Team ——
  TEAM_VIEW: 'team.view',
  TEAM_INVITE: 'team.invite',
  TEAM_UPDATE_ROLES: 'team.update_roles',
  TEAM_REMOVE: 'team.remove',

  // —— Analytics / settings ——
  ANALYTICS_READ: 'analytics.view',
  SETTINGS_MANAGE: 'settings.manage',
  SETTINGS_VIEW: 'settings.view',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** Permissions that imply a set of finer-grained ones (legacy + aggregates). */
export const PERMISSION_EXPAND: Partial<Record<Permission, Permission[]>> = {
  [PERMISSIONS.CATALOG_MANAGE]: [
    PERMISSIONS.PRODUCTS_VIEW,
    PERMISSIONS.PRODUCTS_CREATE,
    PERMISSIONS.PRODUCTS_UPDATE,
    PERMISSIONS.PRODUCTS_DELETE,
    PERMISSIONS.PRODUCTS_PUBLISH,
  ],
  [PERMISSIONS.ORDERS_MANAGE]: [
    PERMISSIONS.ORDERS_VIEW,
    PERMISSIONS.ORDERS_UPDATE,
    PERMISSIONS.ORDERS_CANCEL,
    PERMISSIONS.ORDERS_REFUND,
  ],
  [PERMISSIONS.FINANCE_MANAGE]: [
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.PAYMENTS_VIEW,
    PERMISSIONS.PAYMENTS_CONFIGURE,
    PERMISSIONS.PAYMENTS_REFUND,
    PERMISSIONS.BILLING_VIEW,
    PERMISSIONS.BILLING_MANAGE,
  ],
  [PERMISSIONS.FINANCE_READ]: [PERMISSIONS.PAYMENTS_VIEW, PERMISSIONS.BILLING_VIEW],
  [PERMISSIONS.EXTENSIONS_MANAGE]: [
    PERMISSIONS.PLUGINS_VIEW,
    PERMISSIONS.PLUGINS_CONFIGURE,
    PERMISSIONS.PLUGINS_ENABLE,
    PERMISSIONS.INTEGRATIONS_MANAGE,
  ],
  [PERMISSIONS.WORKSPACE_MANAGE]: [
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.SETTINGS_VIEW,
    PERMISSIONS.SETTINGS_MANAGE,
    PERMISSIONS.DOMAINS_VIEW,
    PERMISSIONS.DOMAINS_MANAGE,
    PERMISSIONS.TELEGRAM_VIEW,
    PERMISSIONS.TELEGRAM_MANAGE,
    PERMISSIONS.TEAM_VIEW,
    PERMISSIONS.TEAM_INVITE,
    PERMISSIONS.TEAM_UPDATE_ROLES,
    PERMISSIONS.TEAM_REMOVE,
  ],
  [PERMISSIONS.PLATFORM_MANAGE]: Object.values(PERMISSIONS),
};

export type NeoRole =
  | 'super_admin'
  | 'workspace_owner'
  | 'workspace_admin'
  | 'operator'
  | 'customer';

const OWNER: Permission[] = [
  PERMISSIONS.WORKSPACE_READ,
  PERMISSIONS.WORKSPACE_MANAGE,
  PERMISSIONS.CATALOG_MANAGE,
  PERMISSIONS.PRODUCTS_VIEW,
  PERMISSIONS.PRODUCTS_CREATE,
  PERMISSIONS.PRODUCTS_UPDATE,
  PERMISSIONS.PRODUCTS_DELETE,
  PERMISSIONS.PRODUCTS_PUBLISH,
  PERMISSIONS.ORDERS_MANAGE,
  PERMISSIONS.ORDERS_VIEW,
  PERMISSIONS.ORDERS_UPDATE,
  PERMISSIONS.ORDERS_CANCEL,
  PERMISSIONS.ORDERS_REFUND,
  PERMISSIONS.FINANCE_READ,
  PERMISSIONS.FINANCE_MANAGE,
  PERMISSIONS.PAYMENTS_VIEW,
  PERMISSIONS.PAYMENTS_CONFIGURE,
  PERMISSIONS.PAYMENTS_REFUND,
  PERMISSIONS.BILLING_VIEW,
  PERMISSIONS.BILLING_MANAGE,
  PERMISSIONS.CUSTOMERS_READ,
  PERMISSIONS.CUSTOMERS_UPDATE,
  PERMISSIONS.EXTENSIONS_MANAGE,
  PERMISSIONS.PLUGINS_VIEW,
  PERMISSIONS.PLUGINS_CONFIGURE,
  PERMISSIONS.PLUGINS_ENABLE,
  PERMISSIONS.DOMAINS_VIEW,
  PERMISSIONS.DOMAINS_MANAGE,
  PERMISSIONS.TELEGRAM_VIEW,
  PERMISSIONS.TELEGRAM_MANAGE,
  PERMISSIONS.API_VIEW,
  PERMISSIONS.API_MANAGE,
  PERMISSIONS.API_CREATE_KEY,
  PERMISSIONS.API_REVOKE_KEY,
  PERMISSIONS.TEAM_VIEW,
  PERMISSIONS.TEAM_INVITE,
  PERMISSIONS.TEAM_UPDATE_ROLES,
  PERMISSIONS.TEAM_REMOVE,
  PERMISSIONS.ANALYTICS_READ,
  PERMISSIONS.SETTINGS_VIEW,
  PERMISSIONS.SETTINGS_MANAGE,
];

const ADMIN: Permission[] = OWNER.filter(
  (p) =>
    p !== PERMISSIONS.FINANCE_MANAGE &&
    p !== PERMISSIONS.BILLING_MANAGE &&
    p !== PERMISSIONS.PAYMENTS_CONFIGURE &&
    p !== PERMISSIONS.PAYMENTS_REFUND &&
    p !== PERMISSIONS.API_CREATE_KEY &&
    p !== PERMISSIONS.API_REVOKE_KEY &&
    p !== PERMISSIONS.API_MANAGE &&
    p !== PERMISSIONS.TEAM_INVITE &&
    p !== PERMISSIONS.TEAM_UPDATE_ROLES &&
    p !== PERMISSIONS.TEAM_REMOVE &&
    p !== PERMISSIONS.DOMAINS_MANAGE &&
    p !== PERMISSIONS.STORES_DELETE &&
    p !== PERMISSIONS.WORKSPACE_MANAGE,
);

const OPERATOR: Permission[] = [
  PERMISSIONS.WORKSPACE_READ,
  PERMISSIONS.CATALOG_MANAGE,
  PERMISSIONS.PRODUCTS_VIEW,
  PERMISSIONS.PRODUCTS_CREATE,
  PERMISSIONS.PRODUCTS_UPDATE,
  PERMISSIONS.ORDERS_MANAGE,
  PERMISSIONS.ORDERS_VIEW,
  PERMISSIONS.ORDERS_UPDATE,
  PERMISSIONS.CUSTOMERS_READ,
  PERMISSIONS.ANALYTICS_READ,
  PERMISSIONS.SETTINGS_VIEW,
];

export const ROLE_PERMISSIONS: Record<NeoRole, Permission[]> = {
  super_admin: Object.values(PERMISSIONS),
  workspace_owner: OWNER,
  workspace_admin: ADMIN,
  operator: OPERATOR,
  customer: [],
};

export type PermissionScope =
  | { kind: 'platform' }
  | { kind: 'store'; workspaceId: string }
  | { kind: 'none' };

export function permissionsForRole(role: NeoRole | string): Permission[] {
  return ROLE_PERMISSIONS[role as NeoRole] || [];
}

function expand(granted: Set<Permission>) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of [...granted]) {
      for (const child of PERMISSION_EXPAND[p] || []) {
        if (!granted.has(child)) {
          granted.add(child);
          changed = true;
        }
      }
    }
  }
}

export function effectivePermissions(role: NeoRole | string): Set<Permission> {
  const set = new Set(permissionsForRole(role));
  expand(set);
  return set;
}

export function roleHasPermission(role: NeoRole | string, permission: Permission | string): boolean {
  return effectivePermissions(role).has(permission as Permission);
}

/**
 * Scope-aware check: platform permissions require platform scope;
 * store permissions require matching workspaceId (or platform actor).
 */
export function can(input: {
  role: NeoRole | string;
  permission: Permission | string;
  scope: PermissionScope;
  /** When actor is super_admin acting in a store, pass the target workspaceId */
  actingWorkspaceId?: string | null;
}): boolean {
  const { role, permission, scope, actingWorkspaceId } = input;
  if (!roleHasPermission(role, permission)) return false;

  const isPlatformPerm = String(permission).startsWith('platform.');
  if (role === 'super_admin') {
    if (isPlatformPerm) return scope.kind === 'platform' || scope.kind === 'store';
    // Super admin may act on any store when scope is store or actingWorkspaceId set
    if (scope.kind === 'platform') return true;
    if (scope.kind === 'store') return true;
    if (actingWorkspaceId) return true;
    return scope.kind !== 'none';
  }

  if (isPlatformPerm) return false;
  if (scope.kind === 'platform') return false;
  if (scope.kind === 'none') return false;
  if (scope.kind === 'store') {
    // Membership role is already resolved for this workspace by the caller
    return Boolean(scope.workspaceId);
  }
  return false;
}

export function isPlatformRole(role: NeoRole | string) {
  return role === 'super_admin';
}

export function isSellerMembershipRole(role: NeoRole | string) {
  return role === 'workspace_owner' || role === 'workspace_admin' || role === 'operator';
}

/** Feature flag keys used by hasFeature() */
export const FEATURE_FLAGS = [
  'telegram_bots',
  'crypto_payments',
  'telegram_stars',
  'custom_domains',
  'seller_payment_gateway',
  'advanced_api',
  'webhooks',
  'plugins',
  'white_label',
  'marketplace',
] as const;

export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

export const DEFAULT_FEATURE_FLAGS: Record<FeatureFlag, boolean> = {
  telegram_bots: true,
  crypto_payments: true,
  telegram_stars: false,
  custom_domains: true,
  seller_payment_gateway: true,
  advanced_api: false,
  webhooks: false,
  plugins: true,
  white_label: false,
  marketplace: false,
};
