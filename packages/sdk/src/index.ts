/** Shared Extension SDK contract — used by Core and extension authors. */

export type ExtensionType =
  | 'payment_gateway'
  | 'delivery_provider'
  | 'product_type'
  | 'auth_provider'
  | 'email_provider'
  | 'notification_provider'
  | 'analytics'
  | 'integration'
  | 'crm'
  | 'erp'
  | 'hosting'
  | 'telegram'
  | 'discord'
  | 'ai_provider'
  | 'importer'
  | 'exporter'
  | 'theme'
  | 'widget'
  | 'report'
  | 'automation'
  | 'shipping_provider';

export type Permission =
  | 'payment'
  | 'orders'
  | 'products'
  | 'users'
  | 'wallet'
  | 'notifications'
  | 'settings'
  | 'storage'
  | 'webhook'
  | 'reports'
  | 'logging'
  | 'events';

export const EXTENSION_TYPES: ExtensionType[] = [
  'payment_gateway',
  'delivery_provider',
  'product_type',
  'auth_provider',
  'email_provider',
  'notification_provider',
  'analytics',
  'integration',
  'crm',
  'erp',
  'hosting',
  'telegram',
  'discord',
  'ai_provider',
  'importer',
  'exporter',
  'theme',
  'widget',
  'report',
  'automation',
  'shipping_provider',
];

export const PERMISSIONS: Permission[] = [
  'payment',
  'orders',
  'products',
  'users',
  'wallet',
  'notifications',
  'settings',
  'storage',
  'webhook',
  'reports',
  'logging',
  'events',
];

export type MenuLocation = 'admin.platform' | 'admin.seller' | 'storefront.account';

export interface ExtensionMenuContribution {
  location: MenuLocation;
  label: string;
  href: string;
  icon?: string;
  order?: number;
}

export interface ExtensionSettingField {
  key: string;
  type: 'string' | 'number' | 'boolean' | 'secret' | 'json' | 'text';
  label?: string;
  required?: boolean;
  description?: string;
  placeholder?: string;
}

export interface ExtensionContributes {
  menus?: ExtensionMenuContribution[];
  settings?: ExtensionSettingField[];
  webhooks?: string[];
  theme?: {
    sections?: string[];
    tokens?: Record<string, string>;
    layouts?: string[];
  };
}

export interface ExtensionManifest {
  id: string;
  name: string;
  description: string;
  author: string;
  version: string;
  type: ExtensionType;
  compatibility: { minCore: string; maxCore?: string };
  permissions: Permission[];
  dependencies?: string[];
  homepage?: string;
  repository?: string;
  /** Relative entry within the package (metadata; not executed from admin UI). */
  entry?: string;
  main?: string;
  contributes?: ExtensionContributes;
  official?: boolean;
  /** Registry channel */
  channel?: 'official' | 'community';
  /** Optional deprecation notice */
  deprecated?: { since: string; message: string; successor?: string };
}

export const CORE_VERSION = '0.5.0';

export const CORE_EVENTS = [
  'UserCreated',
  'CustomerRegistered',
  'OrderCreated',
  'PaymentCreated',
  'PaymentCompleted',
  'WalletDeposited',
  'WalletRefunded',
  'ProductPurchased',
  'ProductUpdated',
  'OrderDelivered',
  'TicketCreated',
  'SettlementCreated',
  'ExtensionInstalled',
  'ExtensionEnabled',
  'ExtensionDisabled',
  'ExtensionUninstalled',
] as const;

export type CoreEventName = (typeof CORE_EVENTS)[number];

export const CORE_HOOKS = [
  'beforeLogin',
  'afterLogin',
  'beforeOrderCreate',
  'afterOrderCreate',
  'beforePayment',
  'afterPayment',
  'beforeFulfillment',
  'afterFulfillment',
  'beforeWalletDeposit',
  'afterWalletDeposit',
] as const;

export type CoreHookName = (typeof CORE_HOOKS)[number];

export function defineExtension<T extends { id: string; type: string }>(ext: T): T {
  return ext;
}

export function cmpVersion(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
  }
  return 0;
}

export function isCompatible(coreVersion: string, compatibility: { minCore: string; maxCore?: string }): boolean {
  if (cmpVersion(coreVersion, compatibility.minCore || '0.1.0') < 0) return false;
  if (compatibility.maxCore) {
    const max = compatibility.maxCore.replace(/\.x$/, '.999');
    if (cmpVersion(coreVersion, max) > 0) return false;
  }
  return true;
}

export interface ManifestValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  manifest?: ExtensionManifest;
}

export function validateExtensionManifest(raw: unknown, coreVersion = CORE_VERSION): ManifestValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const m = raw as Partial<ExtensionManifest>;
  if (!m?.id) errors.push('manifest.id required');
  else if (!/^[a-z0-9][a-z0-9._-]{1,120}$/i.test(m.id)) errors.push('manifest.id invalid format');
  if (!m?.name) errors.push('manifest.name required');
  if (!m?.version) errors.push('manifest.version required');
  if (!m?.author) warnings.push('manifest.author missing');
  if (!m?.description) warnings.push('manifest.description missing');
  if (!m?.type) errors.push('manifest.type required');
  else if (!EXTENSION_TYPES.includes(m.type as ExtensionType)) errors.push(`unsupported type: ${m.type}`);
  if (!Array.isArray(m.permissions)) errors.push('manifest.permissions must be an array');
  else {
    for (const p of m.permissions) {
      if (!PERMISSIONS.includes(p as Permission)) errors.push(`unknown permission: ${p}`);
    }
  }
  if (!m.compatibility?.minCore) errors.push('manifest.compatibility.minCore required');
  else if (!isCompatible(coreVersion, m.compatibility as { minCore: string; maxCore?: string })) {
    errors.push(`incompatible with Core ${coreVersion}`);
  }
  if (m.deprecated) warnings.push(`deprecated: ${m.deprecated.message}`);

  if (errors.length) return { ok: false, errors, warnings };

  return {
    ok: true,
    errors,
    warnings,
    manifest: {
      id: m.id!,
      name: m.name!,
      description: m.description || '',
      author: m.author || 'unknown',
      version: m.version!,
      type: m.type as ExtensionType,
      compatibility: m.compatibility as { minCore: string; maxCore?: string },
      permissions: (m.permissions || []) as Permission[],
      dependencies: m.dependencies || [],
      homepage: m.homepage,
      repository: m.repository,
      entry: m.entry,
      main: m.main,
      contributes: m.contributes || {},
      official: Boolean(m.official),
      channel: m.channel || (m.official ? 'official' : 'community'),
      deprecated: m.deprecated,
    },
  };
}

/** Canonical bytes for integrity of a packaged extension (files + manifest). */
export function canonicalPackagePayload(input: {
  manifest: ExtensionManifest;
  files: Record<string, string>;
}): string {
  const fileKeys = Object.keys(input.files).sort();
  const files: Record<string, string> = {};
  for (const k of fileKeys) files[k] = input.files[k];
  return JSON.stringify({ manifest: input.manifest, files });
}

export {
  defineTheme,
  type ThemeDefinition,
  type ThemeManifest,
  type ThemeSettingField,
  type ThemeFieldType,
  type ResolvedTheme,
} from '@neostore/theme';

export type { OfficialApiSurface } from './official-api';
