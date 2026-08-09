/**
 * Official API surface available to extensions through ExtensionContext.api.
 * All methods must be called with declared permissions — Core enforces at the proxy.
 */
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

export interface OfficialApiSurface {
  users: {
    get(userId: string): Promise<unknown | null>;
    findByEmail(email: string): Promise<unknown | null>;
  };
  products: {
    list(workspaceId: string): Promise<unknown[]>;
    get(workspaceId: string, productId: string): Promise<unknown | null>;
  };
  orders: {
    get(workspaceId: string, orderId: string): Promise<unknown | null>;
    list(workspaceId: string, opts?: { status?: string; take?: number }): Promise<unknown[]>;
  };
  payments: {
    getByOrder(workspaceId: string, orderId: string): Promise<unknown | null>;
  };
  wallet: {
    balance(customerId: string, currency?: string): Promise<{ balance: number; currency: string }>;
  };
  notifications: {
    notify(input: {
      workspaceId: string;
      customerId?: string;
      title: string;
      message: string;
      type: string;
    }): Promise<void>;
  };
  storage: {
    put(path: string, data: Buffer | string): Promise<string>;
    getUrl(path: string): Promise<string>;
  };
  settings: {
    get(workspaceId: string, key: string): Promise<unknown>;
    set(workspaceId: string, key: string, value: unknown): Promise<void>;
  };
  logging: {
    info(msg: string, meta?: Record<string, unknown>): void;
    warn(msg: string, meta?: Record<string, unknown>): void;
    error(msg: string, meta?: Record<string, unknown>): void;
  };
  /** Alias kept for older manifests */
  logger: {
    info(msg: string, meta?: Record<string, unknown>): void;
  };
  events: {
    emit(name: string, payload: Record<string, unknown>): Promise<void>;
  };
  webhooks: {
    /** Register an outbound webhook URL for a named Core event (workspace scoped). */
    register(input: {
      workspaceId: string;
      event: string;
      url: string;
      secret?: string;
    }): Promise<{ id: string }>;
  };
}
