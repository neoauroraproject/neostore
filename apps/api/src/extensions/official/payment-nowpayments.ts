import { createHmac, timingSafeEqual } from 'crypto';
import type { PaymentGatewayExtension, PaymentVerifyInput, PaymentVerifyResult } from '../types';

function asVerifyInput(input: PaymentVerifyInput | Record<string, unknown>): PaymentVerifyInput {
  if (input && typeof input === 'object' && 'payload' in input && (input as PaymentVerifyInput).payload) {
    return input as PaymentVerifyInput;
  }
  return { payload: input as Record<string, unknown> };
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function isProd() {
  return process.env.NODE_ENV === 'production';
}

/** NOWPayments — creates real invoices when apiKey configured. */
export const nowpaymentsPayment: PaymentGatewayExtension = {
  type: 'payment_gateway',
  id: 'neostore.payment.nowpayments',
  async createIntent(ctx, input) {
    if (!ctx.hasPermission('payment')) throw new Error('Missing payment permission');
    const apiKey = String(ctx.settings.apiKey || '');
    const enabled = ctx.settings.enabled !== false;
    const orderId = String(input.orderId || '');
    const amount = Number(input.amount ?? 0);
    const currency = String(input.currency || 'USD').toLowerCase();
    if (!enabled || !apiKey) {
      return {
        method: 'nowpayments',
        status: 'misconfigured',
        message: 'NOWPayments API key not configured',
        checkoutUrl: null,
        ...input,
      };
    }
    if (!orderId || !(amount > 0)) {
      return { method: 'nowpayments', status: 'error', message: 'orderId and amount required', checkoutUrl: null };
    }

    const ipn =
      String(ctx.settings.ipnCallbackUrl || '') ||
      `${process.env.PUBLIC_API_URL || process.env.PUBLIC_BASE_URL || ''}/api/webhooks/payments/nowpayments`.replace(
        /\/$/,
        '',
      );
    const successUrl =
      String(ctx.settings.successUrl || '') ||
      `${process.env.PUBLIC_WEB_URL || process.env.STOREFRONT_URL || process.env.PUBLIC_BASE_URL || ''}/checkout/status`;

    ctx.log('info', 'nowpayments.createIntent', { orderId });
    try {
      const res = await fetch('https://api.nowpayments.io/v1/invoice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
        },
        body: JSON.stringify({
          price_amount: amount,
          price_currency: currency,
          order_id: orderId,
          order_description: orderId,
          ipn_callback_url: ipn,
          success_url: successUrl,
          cancel_url: successUrl,
        }),
      });
      const json = (await res.json()) as {
        invoice_url?: string;
        id?: string | number;
        message?: string;
        status?: boolean;
      };
      if (!res.ok || !json?.invoice_url) {
        ctx.log('error', 'nowpayments.createIntent.failed', { status: res.status, message: json?.message });
        return {
          method: 'nowpayments',
          status: 'error',
          message: json?.message || `NOWPayments create failed (${res.status})`,
          checkoutUrl: null,
        };
      }
      return {
        method: 'nowpayments',
        status: 'pending',
        checkoutUrl: json.invoice_url,
        providerRef: json.id != null ? String(json.id) : undefined,
        expiresInMinutes: Number(input.expiresInMinutes || 60),
        ...input,
      };
    } catch (err: any) {
      ctx.log('error', 'nowpayments.createIntent.network', { error: String(err?.message || err) });
      return {
        method: 'nowpayments',
        status: 'error',
        message: 'NOWPayments network error',
        checkoutUrl: null,
      };
    }
  },
  async verify(ctx, input): Promise<PaymentVerifyResult> {
    if (!ctx.hasPermission('payment')) return { ok: false, reason: 'permission' };
    const { payload, headers, rawBody, signature } = asVerifyInput(input);
    const secret = String(ctx.settings.ipnSecret || '');
    const provided =
      signature ||
      String(
        (headers && (headers['x-nowpayments-sig'] || headers['x-nowpayments-signature'])) ||
          payload.signature ||
          '',
      );

    if (!secret) {
      return { ok: false, reason: 'misconfigured_secret' };
    }
    if (!provided || !rawBody) {
      if (!isProd() && process.env.NOWPAYMENTS_ALLOW_UNSIGNED === '1') {
        // local harness only
      } else {
        return { ok: false, reason: 'missing_signature' };
      }
    } else {
      const expected = createHmac('sha512', secret).update(rawBody).digest('hex');
      if (!safeEqual(expected, provided)) {
        ctx.log('warn', 'nowpayments.verify.bad_signature', {});
        return { ok: false, reason: 'bad_signature' };
      }
    }

    const status = String(payload.payment_status || payload.status || '').toLowerCase();
    const paid = status === 'finished' || status === 'confirmed' || status === 'paid';
    const failed = status === 'failed' || status === 'expired' || status === 'refunded';
    const eventId = String(
      payload.payment_id || payload.id || `${payload.order_id || payload.order_description}:${status}`,
    );
    const amount =
      payload.price_amount != null
        ? Number(payload.price_amount)
        : payload.pay_amount != null
          ? Number(payload.pay_amount)
          : undefined;
    const currency =
      payload.price_currency != null
        ? String(payload.price_currency)
        : payload.pay_currency != null
          ? String(payload.pay_currency)
          : undefined;
    return {
      ok: true,
      paid,
      reason: failed ? `status:${status}` : undefined,
      ref: String(payload.payment_id || payload.order_id || ''),
      eventId,
      amount,
      currency,
    };
  },
};
