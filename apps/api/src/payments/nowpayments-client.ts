import { createHmac, timingSafeEqual } from 'crypto';
import type { PaymentVerifyInput, PaymentVerifyResult } from '../extensions/types';

export function asNowpaymentsVerifyInput(
  input: PaymentVerifyInput | Record<string, unknown>,
): PaymentVerifyInput {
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

export function nowpaymentsApiBase(testMode?: boolean) {
  return testMode ? 'https://api-sandbox.nowpayments.io' : 'https://api.nowpayments.io';
}

export function defaultNowpaymentsIpnUrl() {
  const base = (process.env.PUBLIC_API_URL || process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
  return `${base}/api/webhooks/nowpayments`;
}

export function defaultCheckoutStatusUrl() {
  return `${process.env.PUBLIC_WEB_URL || process.env.STOREFRONT_URL || process.env.PUBLIC_BASE_URL || ''}/checkout/status`;
}

export async function nowpaymentsCreateInvoice(input: {
  apiKey: string;
  orderId: string;
  amount: number;
  currency: string;
  ipnUrl: string;
  successUrl: string;
  method: string;
  testMode?: boolean;
  expiresInMinutes?: number;
  log?: (level: 'info' | 'warn' | 'error', msg: string, meta?: Record<string, unknown>) => void;
}): Promise<Record<string, unknown>> {
  const { apiKey, orderId, amount, currency, ipnUrl, successUrl, method, testMode, expiresInMinutes, log } = input;
  if (!apiKey) {
    return { method, status: 'misconfigured', message: 'NOWPayments API key not configured', checkoutUrl: null };
  }
  if (!orderId || !(amount > 0)) {
    return { method, status: 'error', message: 'orderId and amount required', checkoutUrl: null };
  }
  log?.('info', `${method}.createIntent`, { orderId });
  try {
    const res = await fetch(`${nowpaymentsApiBase(testMode)}/v1/invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({
        price_amount: amount,
        price_currency: currency.toLowerCase(),
        order_id: orderId,
        order_description: orderId,
        ipn_callback_url: ipnUrl,
        success_url: successUrl,
        cancel_url: successUrl,
      }),
    });
    const json = (await res.json()) as {
      invoice_url?: string;
      id?: string | number;
      message?: string;
    };
    if (!res.ok || !json?.invoice_url) {
      log?.('error', `${method}.createIntent.failed`, { status: res.status, message: json?.message });
      return {
        method,
        status: 'error',
        message: json?.message || `NOWPayments create failed (${res.status})`,
        checkoutUrl: null,
      };
    }
    return {
      method,
      status: 'pending',
      checkoutUrl: json.invoice_url,
      providerRef: json.id != null ? String(json.id) : undefined,
      expiresInMinutes: Number(expiresInMinutes || 60),
    };
  } catch (err: any) {
    log?.('error', `${method}.createIntent.network`, { error: String(err?.message || err) });
    return { method, status: 'error', message: 'NOWPayments network error', checkoutUrl: null };
  }
}

export function nowpaymentsVerifyIpn(input: {
  secret: string;
  verify: PaymentVerifyInput;
  log?: (level: 'info' | 'warn' | 'error', msg: string, meta?: Record<string, unknown>) => void;
}): PaymentVerifyResult {
  const { payload, headers, rawBody, signature } = input.verify;
  const provided =
    signature ||
    String(
      (headers && (headers['x-nowpayments-sig'] || headers['x-nowpayments-signature'])) ||
        payload.signature ||
        '',
    );

  if (!input.secret) return { ok: false, reason: 'misconfigured_secret' };
  if (!provided || !rawBody) {
    if (!isProd() && process.env.NOWPAYMENTS_ALLOW_UNSIGNED === '1') {
      // local harness
    } else {
      return { ok: false, reason: 'missing_signature' };
    }
  } else {
    const expected = createHmac('sha512', input.secret).update(rawBody).digest('hex');
    if (!safeEqual(expected, provided)) {
      input.log?.('warn', 'nowpayments.verify.bad_signature', {});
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
}

export async function nowpaymentsPing(apiKey: string, testMode?: boolean): Promise<{ ok: boolean; message: string }> {
  if (!apiKey) return { ok: false, message: 'API key missing' };
  try {
    const res = await fetch(`${nowpaymentsApiBase(testMode)}/v1/balance`, {
      headers: { 'x-api-key': apiKey },
    });
    const json = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) return { ok: false, message: json.message || `NOWPayments HTTP ${res.status}` };
    return { ok: true, message: 'NOWPayments accepted the API key' };
  } catch (e: any) {
    return { ok: false, message: String(e?.message || e) };
  }
}
