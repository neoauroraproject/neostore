import type { PaymentGatewayExtension, PaymentVerifyResult } from '../types';
import {
  asNowpaymentsVerifyInput,
  defaultCheckoutStatusUrl,
  defaultNowpaymentsIpnUrl,
  nowpaymentsCreateInvoice,
  nowpaymentsVerifyIpn,
} from '../../payments/nowpayments-client';

/** Seller-owned NOWPayments — creates invoices when the store API key is set. */
export const nowpaymentsPayment: PaymentGatewayExtension = {
  type: 'payment_gateway',
  id: 'neostore.payment.nowpayments',
  async createIntent(ctx, input) {
    if (!ctx.hasPermission('payment')) throw new Error('Missing payment permission');
    const apiKey = String(ctx.settings.apiKey || '');
    const enabled = ctx.settings.enabled !== false;
    if (!enabled || !apiKey) {
      return {
        method: 'nowpayments',
        status: 'misconfigured',
        message: 'NOWPayments API key not configured',
        checkoutUrl: null,
        ...input,
      };
    }
    return nowpaymentsCreateInvoice({
      apiKey,
      orderId: String(input.orderId || ''),
      amount: Number(input.amount ?? 0),
      currency: String(input.currency || 'USD'),
      ipnUrl: String(ctx.settings.ipnCallbackUrl || '') || defaultNowpaymentsIpnUrl(),
      successUrl: String(ctx.settings.successUrl || '') || defaultCheckoutStatusUrl(),
      method: 'nowpayments',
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
