import type { PaymentGatewayExtension } from '../types';

/** Manual crypto — never auto-marks paid via public webhook. Staff approve only. */
export const manualCryptoPayment: PaymentGatewayExtension = {
  type: 'payment_gateway',
  id: 'neostore.payment.manual_crypto',
  async createIntent(ctx, input) {
    if (ctx.settings.enabled === false) {
      return { method: 'manual_crypto', status: 'disabled', configured: false, ...input };
    }
    const instructions = String(ctx.settings.instructions || '').trim();
    const address = String(ctx.settings.walletAddress || ctx.settings.address || '').trim();
    const network = String(ctx.settings.network || '').trim();
    const asset = String(ctx.settings.asset || ctx.settings.currency || '').trim();
    return {
      method: 'manual_crypto',
      status: 'awaiting_receipt',
      payee: {
        walletAddress: address || null,
        address: address || null,
        network: network || null,
        asset: asset || null,
        instructions: instructions || null,
      },
      configured: Boolean(address || instructions),
      ...input,
    };
  },
  async verify(_ctx, _input) {
    return { ok: false, paid: false, reason: 'manual_requires_staff_approval' };
  },
};
