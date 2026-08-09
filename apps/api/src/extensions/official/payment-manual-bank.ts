import type { PaymentGatewayExtension } from '../types';

/** Manual bank — never auto-marks paid via public webhook. Staff approve only. */
export const manualBankPayment: PaymentGatewayExtension = {
  type: 'payment_gateway',
  id: 'neostore.payment.manual_bank',
  async createIntent(ctx, input) {
    const instructions = String(ctx.settings.instructions || ctx.settings.accountDetails || '').trim();
    const accountName = String(ctx.settings.accountName || '').trim();
    const accountNumber = String(ctx.settings.accountNumber || ctx.settings.iban || '').trim();
    return {
      method: 'manual_bank',
      status: 'awaiting_receipt',
      payee: {
        accountName: accountName || null,
        accountNumber: accountNumber || null,
        instructions: instructions || null,
      },
      configured: Boolean(instructions || accountNumber),
      ...input,
    };
  },
  async verify(_ctx, _input) {
    // Public webhooks must never approve manual payments (no forceApprove).
    return { ok: false, paid: false, reason: 'manual_requires_staff_approval' };
  },
};
