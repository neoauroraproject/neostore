/**
 * Core extension types — keep payment/delivery/theme contracts here;
 * shared catalog lives in @neostore/sdk.
 */
export type {
  ExtensionType,
  Permission,
  ExtensionManifest,
  ExtensionContributes,
  ExtensionMenuContribution,
  ExtensionSettingField,
  MenuLocation,
  CoreEventName,
  CoreHookName,
} from '@neostore/sdk';

export type { OfficialApiSurface } from '@neostore/sdk';

export type HookName = import('@neostore/sdk').CoreHookName;

export interface ExtensionContext {
  workspaceId?: string;
  api: import('@neostore/sdk').OfficialApiSurface;
  log: (level: 'info' | 'warn' | 'error', msg: string, meta?: Record<string, unknown>) => void;
  hasPermission: (p: import('@neostore/sdk').Permission) => boolean;
  settings: Record<string, unknown>;
}

export interface PaymentVerifyInput {
  payload: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
  rawBody?: string;
  signature?: string;
}

export interface PaymentVerifyResult {
  ok: boolean;
  paid?: boolean;
  ref?: string;
  eventId?: string;
  reason?: string;
  amount?: number;
  currency?: string;
}

export interface PaymentGatewayExtension {
  type: 'payment_gateway';
  id: string;
  createIntent?(ctx: ExtensionContext, input: Record<string, unknown>): Promise<Record<string, unknown>>;
  verify?(ctx: ExtensionContext, input: PaymentVerifyInput | Record<string, unknown>): Promise<PaymentVerifyResult>;
}

export interface DeliveryProviderExtension {
  type: 'delivery_provider';
  id: string;
  fulfillNew(ctx: ExtensionContext, input: FulfillInput): Promise<{ entitlementId: string; access?: AccessInfo }>;
  fulfillRenewal?(ctx: ExtensionContext, input: RenewInput): Promise<{ entitlementId: string }>;
  reverseNew?(ctx: ExtensionContext, input: { entitlementId: string }): Promise<void>;
  resolveAccessLink?(ctx: ExtensionContext, link: string): Promise<{ entitlementId: string } | null>;
}

export interface ProductTypeExtension {
  type: 'product_type';
  id: string;
  productType: string;
  validateFields?(fields: Record<string, unknown>): { ok: boolean; errors?: string[] };
}

export interface ThemeExtension {
  type: 'theme';
  id: string;
  defaultSections?: Record<string, unknown>;
  schema?: import('@neostore/theme').ThemeSettingField[];
  defaults?: Record<string, unknown>;
}

export interface NotificationProviderExtension {
  type: 'notification_provider';
  id: string;
  send?(ctx: ExtensionContext, input: { title: string; message: string; channel?: string; meta?: Record<string, unknown> }): Promise<void>;
}

export interface EmailProviderExtension {
  type: 'email_provider';
  id: string;
  send?(ctx: ExtensionContext, input: { to: string; subject: string; html?: string; text?: string }): Promise<void>;
}

export interface AuthProviderExtension {
  type: 'auth_provider';
  id: string;
}

export interface IntegrationExtension {
  type: string;
  id: string;
  onEvent?(ctx: ExtensionContext, event: string, payload: Record<string, unknown>): Promise<void>;
}

export interface AccessInfo {
  accessKey?: string;
  accessUrl?: string;
  payload?: Record<string, unknown>;
}

export interface FulfillInput {
  workspaceId: string;
  orderId: string;
  productId: string;
  customerId: string;
  label: string;
  quotaUnits: bigint | number;
  durationDays: number;
  providerConfig: Record<string, unknown>;
}

export interface RenewInput extends FulfillInput {
  entitlementId: string;
}

export type AnyExtension =
  | PaymentGatewayExtension
  | DeliveryProviderExtension
  | ProductTypeExtension
  | ThemeExtension
  | NotificationProviderExtension
  | EmailProviderExtension
  | AuthProviderExtension
  | IntegrationExtension
  | { type: string; id: string; [k: string]: unknown };
