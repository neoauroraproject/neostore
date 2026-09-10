import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  PERMISSIONS,
  roleHasPermission as pkgRoleHas,
  permissionsForRole as pkgPermissionsForRole,
  can as pkgCan,
  isPlatformRole as pkgIsPlatform,
  isSellerMembershipRole as pkgIsSeller,
  type Permission,
  type PermissionScope,
  type NeoRole,
} from '@neostore/permissions';

export {
  PERMISSIONS,
  FEATURE_FLAGS,
  DEFAULT_FEATURE_FLAGS,
  effectivePermissions,
  type Permission,
  type FeatureFlag,
  type PermissionScope,
} from '@neostore/permissions';

export function permissionsForRole(role: Role): Permission[] {
  return pkgPermissionsForRole(role as NeoRole);
}

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return pkgRoleHas(role as NeoRole, permission);
}

export function assertPermission(role: Role, permission: Permission) {
  if (!roleHasPermission(role, permission)) {
    throw new ForbiddenException(`Missing permission: ${permission}`);
  }
}

export function can(input: {
  role: Role | string;
  permission: Permission | string;
  scope: PermissionScope;
  actingWorkspaceId?: string | null;
}): boolean {
  return pkgCan({
    role: input.role as NeoRole,
    permission: input.permission,
    scope: input.scope,
    actingWorkspaceId: input.actingWorkspaceId,
  });
}

export function isPlatformRole(role: Role) {
  return pkgIsPlatform(role);
}

export function isSellerMembershipRole(role: Role) {
  return pkgIsSeller(role);
}
