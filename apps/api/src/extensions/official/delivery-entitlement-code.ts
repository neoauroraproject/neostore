import { randomUUID } from 'crypto';
import type { DeliveryProviderExtension } from '../types';

export const entitlementCodeDelivery: DeliveryProviderExtension = {
  type: 'delivery_provider',
  id: 'neostore.delivery.entitlement_code',
  async fulfillNew(ctx, input) {
    // Core must pass a pre-reserved inventory code. Never invent success codes.
    const code = String(input.providerConfig.reservedCode || '').trim();
    if (!code) {
      ctx.log('error', 'entitlement_code.missing_reserved', { orderId: input.orderId });
      throw new Error('No reserved inventory code — inventory empty or reservation failed');
    }
    ctx.log('info', 'entitlement_code.issued', { orderId: input.orderId });
    return {
      entitlementId: randomUUID(),
      access: { accessKey: code, payload: { code } },
    };
  },
  async resolveAccessLink(_ctx, link) {
    const code = link.trim();
    if (!code) return null;
    return { entitlementId: code };
  },
};
