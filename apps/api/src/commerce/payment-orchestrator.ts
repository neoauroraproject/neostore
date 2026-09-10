import { Injectable } from '@nestjs/common';
import { ExtensionHost } from '../extensions/extension-host';

/**
 * Maps checkout method keys → payment gateway extension ids.
 * Core never embeds Cryptomus/bank business rules — only resolves providers.
 */
const METHOD_TO_GATEWAY: Record<string, string> = {
  manual_bank: 'neostore.payment.manual_bank',
  manual_crypto: 'neostore.payment.manual_crypto',
  cryptomus: 'neostore.payment.cryptomus',
  nowpayments: 'neostore.payment.nowpayments',
  telegram_stars: 'neostore.payment.telegram_stars',
  balance: '',
  wallet_balance: '',
};

@Injectable()
export class PaymentOrchestrator {
  constructor(private readonly host: ExtensionHost) {}

  normalizeMethod(methodRaw: string) {
    const m = String(methodRaw || 'manual_bank');
    return m === 'wallet_balance' ? 'balance' : m;
  }

  gatewayIdForMethod(method: string) {
    const normalized = this.normalizeMethod(method);
    if (normalized === 'balance') return null;
    return METHOD_TO_GATEWAY[normalized] || `neostore.payment.${normalized}`;
  }

  resolve(workspaceId: string, method: string) {
    const normalized = this.normalizeMethod(method);
    if (normalized === 'balance') {
      return { method: normalized, gatewayId: null as string | null, gateway: null };
    }
    const gatewayId = this.gatewayIdForMethod(normalized);
    if (!gatewayId) return { method: normalized, gatewayId: null, gateway: null };
    const gateway = this.host.getPayment(gatewayId, workspaceId);
    return { method: normalized, gatewayId, gateway: gateway || null };
  }

  listCheckoutMethods(workspaceId: string) {
    return this.host.listEnabledPayments(workspaceId).map((g) => {
      const id = g.id;
      const method =
        Object.entries(METHOD_TO_GATEWAY).find(([, gid]) => gid === id)?.[0] ||
        id.replace(/^neostore\.payment\./, '');
      const ctx = this.host.context(workspaceId, id);
      const settings = (ctx.settings || {}) as Record<string, unknown>;
      const payee = {
        bankName: settings.bankName ? String(settings.bankName) : null,
        accountName: settings.accountName ? String(settings.accountName) : null,
        cardNumber: settings.cardNumber ? String(settings.cardNumber) : null,
        accountNumber: settings.accountNumber ? String(settings.accountNumber) : null,
        iban: settings.iban ? String(settings.iban) : null,
        walletAddress:
          settings.walletAddress || settings.address
            ? String(settings.walletAddress || settings.address)
            : null,
        network: settings.network ? String(settings.network) : null,
        asset: settings.asset || settings.currency ? String(settings.asset || settings.currency) : null,
        instructions:
          settings.instructions || settings.accountDetails
            ? String(settings.instructions || settings.accountDetails)
            : null,
      };
      const configured = Boolean(
        payee.instructions ||
          payee.accountNumber ||
          payee.iban ||
          payee.cardNumber ||
          payee.accountName ||
          payee.walletAddress ||
          method === 'cryptomus' ||
          method === 'nowpayments',
      );
      return {
        method,
        gatewayId: id,
        name: String(settings.displayName || method.replace(/_/g, ' ')),
        payee,
        configured,
      };
    });
  }

  async createIntent(
    workspaceId: string,
    method: string,
    input: Record<string, unknown>,
  ) {
    const resolved = this.resolve(workspaceId, method);
    if (!resolved.gatewayId || !resolved.gateway?.createIntent) {
      return { method: resolved.method, status: 'pending' };
    }
    return resolved.gateway.createIntent(this.host.context(workspaceId, resolved.gatewayId), input);
  }

  async verifyWebhook(
    workspaceId: string,
    gatewayId: string,
    input: {
      payload: Record<string, unknown>;
      headers?: Record<string, string | string[] | undefined>;
      rawBody?: string;
      signature?: string;
    },
  ) {
    const gateway = this.host.getPayment(gatewayId, workspaceId);
    if (!gateway?.verify) return { ok: false as const, reason: 'no_verify' };
    return gateway.verify(this.host.context(workspaceId, gatewayId), input);
  }
}
