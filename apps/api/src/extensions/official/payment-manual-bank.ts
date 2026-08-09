import type { PaymentGatewayExtension } from '../types';

/** Manual bank — never auto-marks paid via public webhook. Staff approve only. */
export const manualBankPayment: PaymentGatewayExtension = {
  type: 'payment_gateway',
  id: 'neostore.payment.manual_bank',
  async createIntent(ctx, input) {
    if (ctx.settings.enabled === false) {
      return { method: 'manual_bank', status: 'disabled', configured: false, ...input };
    }
    const instructions = String(ctx.settings.instructions || ctx.settings.accountDetails || '').trim();
    const accountName = String(ctx.settings.accountName || '').trim();
    const bankName = String(ctx.settings.bankName || '').trim();
    const cardNumber = String(ctx.settings.cardNumber || '').trim();
    const accountNumber = String(ctx.settings.accountNumber || '').trim();
    const iban = String(ctx.settings.iban || '').trim();
    const accountOrIban = accountNumber || iban;
    return {
      method: 'manual_bank',
      status: 'awaiting_receipt',
      payee: {
        bankName: bankName || null,
        accountName: accountName || null,
        cardNumber: cardNumber || null,
        accountNumber: accountOrIban || null,
        iban: iban || null,
        instructions: instructions || null,
      },
      configured: Boolean(instructions || accountOrIban || cardNumber || accountName),
      ...input,
    };
  },
  async verify(_ctx, _input) {
    // Public webhooks must never approve manual payments (no forceApprove).
    return { ok: false, paid: false, reason: 'manual_requires_staff_approval' };
  },
};
