import type { PaymentGatewayExtension, PaymentVerifyResult } from '../types';
import {
  asNowpaymentsVerifyInput,
  defaultCheckoutStatusUrl,
  defaultNowpaymentsIpnUrl,
  nowpaymentsCreateInvoice,
  nowpaymentsVerifyIpn,
} from '../../payments/nowpayments-client';

/** Platform-owned NOWPayments checkout (Mode A). Credentials come from PlatformSettings. */
export const platformCryptoPayment: PaymentGatewayExtension = {
  type: 'payment_gateway',
  id: 'neostore.payment.platform_crypto',
  async createIntent(ctx, input) {
    if (!ctx.hasPermission('payment')) throw new Error('Missing payment permission');
    const apiKey = String(ctx.settings.apiKey || '');
    const enabled = ctx.settings.enabled !== false;
    if (!enabled) {
      return {
        method: 'platform_crypto',
        status: 'misconfigured',
        message: 'Neo Store Crypto is disabled',
        checkoutUrl: null,
      };
    }
    return nowpaymentsCreateInvoice({
      apiKey,
      orderId: String(input.orderId || ''),
      amount: Number(input.amount ?? 0),
      currency: String(input.currency || 'USD'),
      ipnUrl: String(ctx.settings.ipnCallbackUrl || '') || defaultNowpaymentsIpnUrl(),
      successUrl: String(ctx.settings.successUrl || '') || defaultCheckoutStatusUrl(),
      method: 'platform_crypto',
      testMode: Boolean(ctx.settings.testMode),
      expiresInMinutes: Number(input.expiresInMinutes || 60),
      log: ctx.log,
    });
  },
  async verify(ctx, input): Promise<PaymentVerifyResult> {
    if (!ctx.hasPermission('payment')) return { ok: false, reason: 'permission' };
    return nowpaymentsVerifyIpn({
      secret: String(ctx.settings.ipnSecret || ''),
      verify: asNowpaymentsVerifyInput(input),
      log: ctx.log,
    });
  },
};
