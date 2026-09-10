import type { PaymentGatewayExtension } from '../types';

/**
 * Telegram Stars — Mode A (platform-collected).
 * Adapter is honest: not live until platform Stars credentials + Business plan entitlement.
 */
export const telegramStarsPayment: PaymentGatewayExtension = {
  type: 'payment_gateway',
  id: 'neostore.payment.telegram_stars',
  async createIntent(ctx, input) {
    if (ctx.settings.enabled === false) {
      return {
        method: 'telegram_stars',
        status: 'disabled',
        configured: false,
        mode: 'A',
        collection: 'platform',
        ...input,
      };
    }
    const botToken = String(ctx.settings.botToken || process.env.TELEGRAM_STARS_BOT_TOKEN || '').trim();
    if (!botToken) {
      return {
        method: 'telegram_stars',
        status: 'not_configured',
        configured: false,
        mode: 'A',
        collection: 'platform',
        message:
          'Telegram Stars checkout is Mode A (platform collects). Configure platform Stars credentials and assign Business plan.',
        ...input,
      };
    }
    return {
      method: 'telegram_stars',
      status: 'pending_provider',
      configured: true,
      mode: 'A',
      collection: 'platform',
      message: 'Stars invoice creation requires live Bot API Stars integration (stub in this release).',
      ...input,
    };
  },
  async verify(_ctx, _input) {
    return { ok: false, paid: false, reason: 'telegram_stars_stub' };
  },
};
