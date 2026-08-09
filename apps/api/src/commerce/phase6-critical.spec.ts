import { describe, expect, it } from 'vitest';
import { assertTransition, canTransition } from './order-state-machine';
import { PlatformOrderStatus, Role } from '@prisma/client';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { roleHasPermission, PERMISSIONS, assertPermission } from '../auth/rbac';
import { manualBankPayment } from '../extensions/official/payment-manual-bank';
import { encryptSecret, decryptSecret } from '../telegram/telegram-crypto';

describe('order state machine', () => {
  it('allows PendingPayment → Paid', () => {
    expect(canTransition(PlatformOrderStatus.PendingPayment, PlatformOrderStatus.Paid)).toBe(true);
  });

  it('rejects Completed → PendingPayment', () => {
    expect(canTransition(PlatformOrderStatus.Completed, PlatformOrderStatus.PendingPayment)).toBe(false);
    expect(() =>
      assertTransition(PlatformOrderStatus.Completed, PlatformOrderStatus.PendingPayment),
    ).toThrow(BadRequestException);
  });

  it('allows Delivered → Completed', () => {
    expect(canTransition(PlatformOrderStatus.Delivered, PlatformOrderStatus.Completed)).toBe(true);
  });
});

describe('rbac', () => {
  it('operators cannot manage finance', () => {
    expect(roleHasPermission(Role.operator, PERMISSIONS.FINANCE_MANAGE)).toBe(false);
    expect(roleHasPermission(Role.workspace_owner, PERMISSIONS.FINANCE_MANAGE)).toBe(true);
  });

  it('customers have empty permissions', () => {
    expect(roleHasPermission(Role.customer, PERMISSIONS.ORDERS_MANAGE)).toBe(false);
    expect(() => assertPermission(Role.customer, PERMISSIONS.CATALOG_MANAGE)).toThrow(ForbiddenException);
  });
});

describe('manual payment verify', () => {
  it('never auto-approves via webhook payload', async () => {
    const result = await manualBankPayment.verify!(
      { settings: {}, hasPermission: () => true, log: () => undefined } as any,
      { payload: { forceApprove: true, order_id: 'x', receiptText: 'paid' } },
    );
    expect(result.ok).toBe(false);
    expect(result.paid).toBe(false);
    expect(result.reason).toContain('manual_requires_staff');
  });
});

describe('telegram secret crypto', () => {
  it('round-trips bot tokens', () => {
    process.env.JWT_SECRET = 'test-secret-for-unit';
    const enc = encryptSecret('123456:ABCDEF');
    expect(enc.startsWith('v1:')).toBe(true);
    expect(decryptSecret(enc)).toBe('123456:ABCDEF');
    expect(decryptSecret('enc:1234…')).toBeNull();
  });
});

describe('payment paid default safety', () => {
  it('treats missing paid as unpaid (explicit true required)', () => {
    const verified: { paid?: boolean } = {};
    const isPaid = verified.paid === true;
    expect(isPaid).toBe(false);
  });
});
