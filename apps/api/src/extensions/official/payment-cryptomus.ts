import { createHash } from 'crypto';
import type { PaymentGatewayExtension, PaymentVerifyInput, PaymentVerifyResult } from '../types';

function cryptomusSign(bodyWithoutSign: Record<string, unknown>, apiKey: string) {
  const json = JSON.stringify(bodyWithoutSign);
  const encoded = Buffer.from(json).toString('base64');
  return createHash('md5').update(encoded + apiKey).digest('hex');
}

function asVerifyInput(input: PaymentVerifyInput | Record<string, unknown>): PaymentVerifyInput {
  if (input && typeof input === 'object' && 'payload' in input && (input as PaymentVerifyInput).payload) {
    return input as PaymentVerifyInput;
  }
  return { payload: input as Record<string, unknown> };
}

function isProd() {
  return process.env.NODE_ENV === 'production';
}

/** Cryptomus — creates real invoices when merchantId/apiKey configured. */
export const cryptomusPayment: PaymentGatewayExtension = {
  type: 'payment_gateway',
  id: 'neostore.payment.cryptomus',
  async createIntent(ctx, input) {
    if (!ctx.hasPermission('payment')) throw new Error('Missing payment permission');
    const merchantId = String(ctx.settings.merchantId || '');
    const apiKey = String(ctx.settings.apiKey || '');
    const enabled = ctx.settings.enabled !== false;
    const orderId = String(input.orderId || '');
    const amount = String(input.amount ?? '');
    const currency = String(input.currency || 'USD');
    ctx.log('info', 'cryptomus.createIntent', { orderId, configured: Boolean(merchantId && apiKey) });
    if (!enabled || !merchantId || !apiKey) {
      return {
        method: 'cryptomus',
        status: 'misconfigured',
        message: 'Cryptomus merchantId/apiKey not configured — set in Payments & add-ons',
        checkoutUrl: null,
        ...input,
      };
    }
    if (!orderId || !amount) {
      return { method: 'cryptomus', status: 'error', message: 'orderId and amount required', checkoutUrl: null };
    }

    const callbackUrl =
      String(ctx.settings.urlCallback || '') ||
      `${process.env.PUBLIC_API_URL || process.env.PUBLIC_BASE_URL || ''}/api/webhooks/payments/cryptomus`.replace(
        /\/$/,
        '',
      );
    const returnUrl =
      String(ctx.settings.urlReturn || '') ||
      `${process.env.PUBLIC_WEB_URL || process.env.STOREFRONT_URL || process.env.PUBLIC_BASE_URL || ''}/checkout/status`;

    const body: Record<string, unknown> = {
      amount,
      currency,
      order_id: orderId,
      url_callback: callbackUrl,
      url_return: returnUrl,
      is_payment_multiple: false,
    };
    const sign = cryptomusSign(body, apiKey);

    try {
      const res = await fetch('https://api.cryptomus.com/v1/payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          merchant: merchantId,
          sign,
        },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        result?: { url?: string; uuid?: string; amount?: string; currency?: string };
        message?: string;
        state?: number;
      };
      if (!res.ok || !json?.result?.url) {
        ctx.log('error', 'cryptomus.createIntent.failed', { status: res.status, message: json?.message });
        return {
          method: 'cryptomus',
          status: 'error',
          message: json?.message || `Cryptomus create failed (${res.status})`,
          checkoutUrl: null,
        };
      }
      return {
        method: 'cryptomus',
        status: 'pending',
        checkoutUrl: json.result.url,
        providerRef: json.result.uuid,
        merchantId,
        expiresInMinutes: Number(input.expiresInMinutes || 60),
        ...input,
      };
    } catch (err: any) {
      ctx.log('error', 'cryptomus.createIntent.network', { error: String(err?.message || err) });
      return {
        method: 'cryptomus',
        status: 'error',
        message: 'Cryptomus network error',
        checkoutUrl: null,
      };
    }
  },
  async verify(ctx, input): Promise<PaymentVerifyResult> {
    if (!ctx.hasPermission('payment')) return { ok: false, reason: 'permission' };
    const { payload, signature } = asVerifyInput(input);
    const apiKey = String(ctx.settings.apiKey || '');
    const provided = signature || String(payload.sign || payload.signature || '');

    if (!apiKey) {
      return { ok: false, reason: 'misconfigured_secret' };
    }
    if (!provided) {
      if (!isProd() && process.env.CRYPTOMUS_ALLOW_UNSIGNED === '1') {
        // explicit opt-in for local harness only
      } else {
        return { ok: false, reason: 'missing_signature' };
      }
    } else {
      const { sign: _s, signature: _sig, ...rest } = payload as Record<string, unknown>;
      const expected = cryptomusSign(rest, apiKey);
      if (expected !== provided) {
        ctx.log('warn', 'cryptomus.verify.bad_signature', {});
        return { ok: false, reason: 'bad_signature' };
      }
    }

    const status = String(payload.status || '').toLowerCase();
    const paid = status === 'paid' || status === 'paid_over';
    const failed = status === 'cancel' || status === 'fail' || status === 'wrong_amount' || status === 'system_fail';
    const eventId = String(payload.uuid || payload.txid || `${payload.order_id}:${status}:${payload.payment_amount || ''}`);
    const amount = payload.payment_amount != null ? Number(payload.payment_amount) : payload.amount != null ? Number(payload.amount) : undefined;
    const currency = payload.currency != null ? String(payload.currency) : undefined;
    return {
      ok: true,
      paid,
      reason: failed ? `status:${status}` : undefined,
      ref: String(payload.uuid || payload.order_id || ''),
      eventId,
      amount,
      currency,
    };
  },
};
