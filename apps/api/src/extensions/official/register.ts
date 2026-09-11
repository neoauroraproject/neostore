import type { ExtensionHost } from '../extension-host';
import type { ExtensionManifest, AnyExtension } from '../types';
import { manualBankPayment } from './payment-manual-bank';
import { manualCryptoPayment } from './payment-manual-crypto';
import { cryptomusPayment } from './payment-cryptomus';
import { nowpaymentsPayment } from './payment-nowpayments';
import { telegramStarsPayment } from './payment-telegram-stars';
import { platformCryptoPayment } from './payment-platform-crypto';
import { manualDelivery } from './delivery-manual';
import { entitlementCodeDelivery } from './delivery-entitlement-code';
import { marketplaceTheme } from './theme-marketplace';
import {
  digitalProductType,
  voucherProductType,
  licenseProductType,
  subscriptionProductType,
  serviceProductType,
} from './product-types';

function m(
  partial: Omit<ExtensionManifest, 'compatibility' | 'author' | 'homepage' | 'repository' | 'dependencies'> &
    Partial<Pick<ExtensionManifest, 'compatibility' | 'dependencies' | 'contributes'>>,
): ExtensionManifest {
  return {
    author: 'NeoStore Official',
    homepage: 'https://neostore.local',
    repository: 'local://extensions/official',
    compatibility: { minCore: '0.1.0', maxCore: '0.x' },
    dependencies: [],
    official: true,
    ...partial,
  };
}

export const OFFICIAL_EXTENSION_PAIRS: Array<{ manifest: ExtensionManifest; ext: AnyExtension }> = [
  {
    manifest: m({
      id: 'neostore.payment.platform_crypto',
      name: 'Neo Store Crypto',
      description: 'Platform crypto checkout. Super Admin configures NOWPayments; this store only opts in.',
      version: '0.1.0',
      type: 'payment_gateway',
      permissions: ['payment', 'settings'],
      contributes: {
        menus: [
          {
            location: 'admin.seller',
            label: 'Neo Store Crypto',
            href: '/w/:workspaceId/extensions/neostore.payment.platform_crypto',
            order: 10,
          },
        ],
        settings: [
          {
            key: 'enabled',
            type: 'boolean',
            label: 'Offer at checkout',
            description: 'Turn on after the platform has configured crypto checkout.',
          },
        ],
      },
    }),
    ext: platformCryptoPayment,
  },
  {
    manifest: m({
      id: 'neostore.payment.manual_bank',
      name: 'Card-to-card / bank transfer',
      description: 'Show your bank or card details at checkout; you approve after the buyer sends a receipt.',
      version: '0.2.0',
      type: 'payment_gateway',
      permissions: ['payment', 'settings'],
      contributes: {
        menus: [
          {
            location: 'admin.seller',
            label: 'Card-to-card',
            href: '/w/:workspaceId/extensions/neostore.payment.manual_bank',
            order: 40,
          },
        ],
        settings: [
          {
            key: 'displayName',
            type: 'string',
            label: 'Checkout label',
            description: 'Shown to buyers (e.g. “Card-to-card”).',
            placeholder: 'Card-to-card',
          },
          {
            key: 'bankName',
            type: 'string',
            label: 'Bank name',
            description: 'e.g. Mellat, Saman, Deutsche Bank.',
            placeholder: 'Bank name',
          },
          {
            key: 'accountName',
            type: 'string',
            label: 'Account holder name',
            required: true,
            description: 'Exact name on the card or account.',
          },
          {
            key: 'cardNumber',
            type: 'string',
            label: 'Card number',
            description: '16-digit card for card-to-card transfers (shown to the buyer).',
            placeholder: '6037-····-····-1234',
          },
          {
            key: 'accountNumber',
            type: 'string',
            label: 'Account number',
            description: 'Internal bank account number, if different from the card.',
          },
          {
            key: 'iban',
            type: 'string',
            label: 'IBAN / Sheba',
            description: 'International or local IBAN (e.g. IR…).',
            placeholder: 'IRxxxxxxxxxxxxxxxxxxxxxxxx',
          },
          {
            key: 'instructions',
            type: 'text',
            label: 'Instructions for the buyer',
            description:
              'What to do after transferring (reference to write, how to upload receipt, timing).',
            placeholder: 'Transfer the exact amount, then paste the tracking code or upload a photo of the receipt.',
          },
        ],
      },
    }),
    ext: manualBankPayment,
  },
  {
    manifest: m({
      id: 'neostore.payment.manual_crypto',
      name: 'Manual crypto transfer',
      description: 'Show a wallet address at checkout; you approve after the buyer sends proof.',
      version: '0.2.0',
      type: 'payment_gateway',
      permissions: ['payment', 'settings'],
      contributes: {
        menus: [
          {
            location: 'admin.seller',
            label: 'Manual crypto',
            href: '/w/:workspaceId/extensions/neostore.payment.manual_crypto',
            order: 41,
          },
          {
            location: 'storefront.account',
            label: 'Crypto wallet',
            href: '/portal/financial',
            order: 20,
          },
        ],
        settings: [
          {
            key: 'enabled',
            type: 'boolean',
            label: 'Offer at checkout',
            description: 'When off, this method is hidden from buyers.',
          },
          {
            key: 'displayName',
            type: 'string',
            label: 'Checkout label',
            placeholder: 'USDT (TRC20)',
          },
          {
            key: 'walletAddress',
            type: 'string',
            label: 'Wallet address',
            required: true,
            description: 'Address buyers should send funds to.',
          },
          {
            key: 'network',
            type: 'string',
            label: 'Network',
            description: 'e.g. TRC20, ERC20, BTC.',
            placeholder: 'TRC20',
          },
          {
            key: 'asset',
            type: 'string',
            label: 'Asset / coin',
            description: 'e.g. USDT, BTC, ETH.',
            placeholder: 'USDT',
          },
          {
            key: 'instructions',
            type: 'text',
            label: 'Instructions for the buyer',
            description: 'Network fees, memo/tag requirements, confirmation wait time.',
          },
        ],
      },
    }),
    ext: manualCryptoPayment,
  },
  {
    manifest: m({
      id: 'neostore.payment.cryptomus',
      name: 'Cryptomus',
      description: 'Automatic crypto checkout via Cryptomus.',
      version: '0.4.1',
      type: 'payment_gateway',
      permissions: ['payment', 'settings', 'webhook'],
      contributes: {
        menus: [
          {
            location: 'admin.seller',
            label: 'Cryptomus',
            href: '/w/:workspaceId/extensions/neostore.payment.cryptomus',
            order: 50,
          },
          {
            location: 'storefront.account',
            label: 'Crypto checkout',
            href: '/portal/financial',
            order: 22,
          },
        ],
        settings: [
          {
            key: 'enabled',
            type: 'boolean',
            label: 'Offer at checkout',
            description: 'Turn off to hide Cryptomus without deleting keys.',
          },
          { key: 'merchantId', type: 'string', label: 'Merchant ID', required: true },
          { key: 'apiKey', type: 'secret', label: 'API Key', required: true },
        ],
        webhooks: ['/api/webhooks/cryptomus'],
      },
    }),
    ext: cryptomusPayment,
  },
  {
    manifest: m({
      id: 'neostore.payment.nowpayments',
      name: 'NOWPayments',
      description: 'Automatic crypto checkout via NOWPayments.',
      version: '0.4.1',
      type: 'payment_gateway',
      permissions: ['payment', 'settings', 'webhook'],
      contributes: {
        menus: [
          {
            location: 'admin.seller',
            label: 'NOWPayments',
            href: '/w/:workspaceId/extensions/neostore.payment.nowpayments',
            order: 51,
          },
          {
            location: 'storefront.account',
            label: 'NOWPayments',
            href: '/portal/financial',
            order: 23,
          },
        ],
        settings: [
          {
            key: 'enabled',
            type: 'boolean',
            label: 'Offer at checkout',
            description: 'Turn off to hide NOWPayments without deleting keys.',
          },
          { key: 'apiKey', type: 'secret', label: 'API Key', required: true },
          { key: 'ipnSecret', type: 'secret', label: 'IPN Secret' },
        ],
        webhooks: ['/api/webhooks/nowpayments'],
      },
    }),
    ext: nowpaymentsPayment,
  },
  {
    manifest: m({
      id: 'neostore.payment.telegram_stars',
      name: 'Telegram Stars (Mode A)',
      description:
        'Platform-collected Stars checkout. Requires Business plan + platform Stars bot. Seller-collected payments stay Mode B.',
      version: '0.1.0',
      type: 'payment_gateway',
      permissions: ['payment', 'settings'],
      contributes: {
        menus: [
          {
            location: 'admin.seller',
            label: 'Telegram Stars',
            href: '/w/:workspaceId/extensions/neostore.payment.telegram_stars',
            order: 52,
          },
          {
            location: 'admin.platform',
            label: 'Stars (Mode A)',
            href: '/platform/extensions',
            order: 60,
          },
        ],
        settings: [
          {
            key: 'enabled',
            type: 'boolean',
            label: 'Offer at checkout',
            description: 'Only works when Mode A / telegram_stars feature is entitled on the store plan.',
          },
          {
            key: 'botToken',
            type: 'secret',
            label: 'Stars bot token (platform)',
            description: 'Usually set by the platform; leave empty to use TELEGRAM_STARS_BOT_TOKEN.',
          },
        ],
      },
    }),
    ext: telegramStarsPayment,
  },
  {
    manifest: m({
      id: 'neostore.delivery.manual',
      name: 'Manual Delivery',
      description: 'Queue for operator fulfillment',
      version: '0.1.0',
      type: 'delivery_provider',
      permissions: ['orders', 'products'],
    }),
    ext: manualDelivery,
  },
  {
    manifest: m({
      id: 'neostore.delivery.entitlement_code',
      name: 'Entitlement Code Pool',
      description: 'Pop codes from inventory pool',
      version: '0.1.0',
      type: 'delivery_provider',
      permissions: ['orders', 'products'],
    }),
    ext: entitlementCodeDelivery,
  },
  {
    manifest: m({
      id: 'neostore.theme.marketplace',
      name: 'Marketplace',
      description: 'Premium Ink + Emerald marketplace theme with schema-driven editor',
      version: '1.0.0',
      type: 'theme',
      permissions: ['settings'],
      contributes: {
        theme: {
          sections: ['header', 'hero', 'categories', 'products', 'product_detail', 'footer'],
          layouts: ['home', 'product', 'category', 'search'],
          tokens: {
            primary: '#0b0f14',
            accent: '#10b981',
          },
        },
      },
    }),
    ext: marketplaceTheme,
  },
  {
    manifest: m({
      id: 'neostore.product.digital',
      name: 'Digital',
      description: 'Digital product type',
      version: '0.1.0',
      type: 'product_type',
      permissions: ['products'],
    }),
    ext: digitalProductType,
  },
  {
    manifest: m({
      id: 'neostore.product.voucher',
      name: 'Voucher',
      description: 'Voucher / gift card type',
      version: '0.1.0',
      type: 'product_type',
      permissions: ['products'],
    }),
    ext: voucherProductType,
  },
  {
    manifest: m({
      id: 'neostore.product.license',
      name: 'License',
      description: 'License product type',
      version: '0.1.0',
      type: 'product_type',
      permissions: ['products'],
    }),
    ext: licenseProductType,
  },
  {
    manifest: m({
      id: 'neostore.product.subscription',
      name: 'Subscription',
      description: 'Subscription product type',
      version: '0.1.0',
      type: 'product_type',
      permissions: ['products'],
    }),
    ext: subscriptionProductType,
  },
  {
    manifest: m({
      id: 'neostore.product.service',
      name: 'Service',
      description: 'Service product type',
      version: '0.1.0',
      type: 'product_type',
      permissions: ['products'],
    }),
    ext: serviceProductType,
  },
];

export function registerOfficialExtensions(host: ExtensionHost) {
  for (const p of OFFICIAL_EXTENSION_PAIRS) host.register(p.manifest, p.ext, true, 'official');
}
