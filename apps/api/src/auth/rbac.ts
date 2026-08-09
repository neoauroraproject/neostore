import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';

/** Explicit permissions — backend is source of truth. */
export const PERMISSIONS = {
  PLATFORM_MANAGE: 'platform:manage',
  PLATFORM_SELLERS: 'platform:sellers',
  PLATFORM_APPLICATIONS: 'platform:applications',
  PLATFORM_AUDIT: 'platform:audit',
  WORKSPACE_READ: 'workspace:read',
  WORKSPACE_MANAGE: 'workspace:manage',
  CATALOG_MANAGE: 'catalog:manage',
  ORDERS_MANAGE: 'orders:manage',
  FINANCE_READ: 'finance:read',
  FINANCE_MANAGE: 'finance:manage',
  CUSTOMERS_READ: 'customers:read',
  EXTENSIONS_MANAGE: 'extensions:manage',
  ANALYTICS_READ: 'analytics:read',
  SETTINGS_MANAGE: 'settings:manage',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  super_admin: Object.values(PERMISSIONS),
  workspace_owner: [
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.WORKSPACE_MANAGE,
    PERMISSIONS.CATALOG_MANAGE,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.FINANCE_MANAGE,
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.EXTENSIONS_MANAGE,
    PERMISSIONS.ANALYTICS_READ,
    PERMISSIONS.SETTINGS_MANAGE,
  ],
  workspace_admin: [
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.WORKSPACE_MANAGE,
    PERMISSIONS.CATALOG_MANAGE,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.ANALYTICS_READ,
    PERMISSIONS.SETTINGS_MANAGE,
  ],
  operator: [
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.CATALOG_MANAGE,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.ANALYTICS_READ,
  ],
  customer: [],
};

export function permissionsForRole(role: Role): Permission[] {
  return ROLE_PERMISSIONS[role] || [];
}

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return permissionsForRole(role).includes(permission);
}

export function assertPermission(role: Role, permission: Permission) {
  if (!roleHasPermission(role, permission)) {
    throw new ForbiddenException(`Missing permission: ${permission}`);
  }
}

export function isPlatformRole(role: Role) {
  return role === Role.super_admin;
}

export function isSellerMembershipRole(role: Role) {
  return (
    role === Role.workspace_owner ||
    role === Role.workspace_admin ||
    role === Role.operator
  );
}
