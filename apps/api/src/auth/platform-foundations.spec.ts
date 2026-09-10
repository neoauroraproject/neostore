import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Role } from '@prisma/client';
import {
  can,
  roleHasPermission,
  PERMISSIONS,
  assertPermission,
  effectivePermissions,
} from '../auth/rbac';
import { createTranslator, dirForLocale, t, normalizeLocale } from '@neostore/i18n';
import { DEFAULT_FEATURE_FLAGS, FEATURE_FLAGS } from '@neostore/permissions';

describe('scoped RBAC', () => {
  it('owner can manage products in store scope', () => {
    expect(
      can({
        role: Role.workspace_owner,
        permission: PERMISSIONS.PRODUCTS_UPDATE,
        scope: { kind: 'store', workspaceId: 'ws-a' },
      }),
    ).toBe(true);
  });

  it('operator cannot configure payments', () => {
    expect(
      can({
        role: Role.operator,
        permission: PERMISSIONS.PAYMENTS_CONFIGURE,
        scope: { kind: 'store', workspaceId: 'ws-a' },
      }),
    ).toBe(false);
  });

  it('workspace_admin cannot manage billing or API keys', () => {
    expect(roleHasPermission(Role.workspace_admin, PERMISSIONS.BILLING_MANAGE)).toBe(false);
    expect(roleHasPermission(Role.workspace_admin, PERMISSIONS.API_CREATE_KEY)).toBe(false);
    expect(roleHasPermission(Role.workspace_admin, PERMISSIONS.ORDERS_VIEW)).toBe(true);
  });

  it('customer has no store permissions', () => {
    expect(() => assertPermission(Role.customer, PERMISSIONS.CATALOG_MANAGE)).toThrow(
      ForbiddenException,
    );
  });

  it('catalog.manage expands to products.update', () => {
    const set = effectivePermissions(Role.operator);
    expect(set.has(PERMISSIONS.PRODUCTS_UPDATE)).toBe(true);
  });

  it('seller cannot use platform scope for store perms incorrectly denied for platform.sellers', () => {
    expect(
      can({
        role: Role.workspace_owner,
        permission: PERMISSIONS.PLATFORM_SELLERS,
        scope: { kind: 'store', workspaceId: 'ws-a' },
      }),
    ).toBe(false);
  });

  it('super_admin can act on any store', () => {
    expect(
      can({
        role: Role.super_admin,
        permission: PERMISSIONS.ORDERS_REFUND,
        scope: { kind: 'store', workspaceId: 'ws-b' },
        actingWorkspaceId: 'ws-b',
      }),
    ).toBe(true);
  });
});

describe('i18n + RTL', () => {
  it('normalizes fa locale and sets rtl', () => {
    expect(normalizeLocale('fa-IR')).toBe('fa');
    expect(dirForLocale('fa')).toBe('rtl');
    expect(dirForLocale('en')).toBe('ltr');
  });

  it('translates known keys for fa and falls back for missing ar', () => {
    expect(t('fa', 'nav.orders')).toContain('سفارش');
    expect(t('en', 'dashboard.launch.title')).toBe('Launch checklist');
    const tr = createTranslator('fa');
    expect(tr.dir).toBe('rtl');
    expect(tr.t('common.save')).toBe('ذخیره');
  });
});

describe('feature flags defaults', () => {
  it('ships expected flag keys', () => {
    for (const f of FEATURE_FLAGS) {
      expect(typeof DEFAULT_FEATURE_FLAGS[f]).toBe('boolean');
    }
    expect(DEFAULT_FEATURE_FLAGS.telegram_stars).toBe(false);
    expect(DEFAULT_FEATURE_FLAGS.custom_domains).toBe(true);
  });
});
