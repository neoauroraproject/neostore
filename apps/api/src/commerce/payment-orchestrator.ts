import { Injectable } from '@nestjs/common';
import { ExtensionHost } from '../extensions/extension-host';
import { PlatformPaymentsService } from '../payments/platform-payments.service';
import { PLATFORM_CRYPTO_ID, PLATFORM_CRYPTO_METHOD } from '../payments/platform-payments.types';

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
  platform_crypto: PLATFORM_CRYPTO_ID,
  balance: '',
  wallet_balance: '',
};

@Injectable()
export class PaymentOrchestrator {
  constructor(
    private readonly host: ExtensionHost,
    private readonly platformPayments: PlatformPaymentsService,
  ) {}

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
          method === 'nowpayments' ||
          method === PLATFORM_CRYPTO_METHOD,
      );
      return {
        method,
        gatewayId: id,
        name:
          method === PLATFORM_CRYPTO_METHOD
            ? 'Crypto checkout'
            : String(settings.displayName || method.replace(/_/g, ' ')),
        payee,
        configured,
      };
    });
  }

  async listPublicCheckoutMethods(workspaceId: string) {
    return this.platformPayments.decorateCheckoutMethods(workspaceId, this.listCheckoutMethods(workspaceId));
  }

  private async contextForGateway(workspaceId: string, gatewayId: string) {
    const ctx = this.host.context(workspaceId, gatewayId);
    if (gatewayId === PLATFORM_CRYPTO_ID) {
      const cfg = await this.platformPayments.getConfig();
      const creds = this.platformPayments.runtimeCredentials(cfg);
      ctx.settings = {
        ...ctx.settings,
        apiKey: creds.apiKey,
        ipnSecret: creds.ipnSecret,
        enabled: creds.enabled,
        testMode: creds.testMode,
        ipnCallbackUrl: this.platformPayments.webhookUrl(),
      };
    }
    return ctx;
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
    if (resolved.method === PLATFORM_CRYPTO_METHOD) {
      const avail = await this.platformPayments.isPlatformCryptoAvailable(workspaceId);
      if (!avail.ok) {
        return {
          method: resolved.method,
          status: 'misconfigured',
          message: 'Neo Store Crypto is not available',
          checkoutUrl: null,
        };
      }
    }
    const ctx = await this.contextForGateway(workspaceId, resolved.gatewayId);
    return resolved.gateway.createIntent(ctx, input);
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
    const gateway =
      this.host.getPayment(gatewayId, workspaceId) ||
      (gatewayId === PLATFORM_CRYPTO_ID ? this.host.getPayment(gatewayId) : null);
    if (!gateway?.verify) return { ok: false as const, reason: 'no_verify' };
    const ctx = await this.contextForGateway(workspaceId, gatewayId);
    return gateway.verify(ctx, input);
  }
}
