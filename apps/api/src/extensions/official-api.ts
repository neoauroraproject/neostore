import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { createHash } from 'crypto';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { Prisma } from '@prisma/client';
import type { ExtensionManifest, OfficialApiSurface, Permission } from '@neostore/sdk';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from './event-bus';

function storageRoot() {
  const base = process.env.STORAGE_LOCAL_PATH || join(process.cwd(), 'data', 'storage');
  if (!existsSync(base)) mkdirSync(base, { recursive: true });
  return resolve(base);
}

@Injectable()
export class OfficialApi {
  private readonly log = new Logger('OfficialApi');

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventBus,
  ) {}

  /** Build a permission-gated API surface for one extension. */
  forExtension(manifest: ExtensionManifest): OfficialApiSurface {
    const perms = new Set(manifest.permissions || []);
    const require = (p: Permission) => {
      if (!perms.has(p)) {
        throw new ForbiddenException(`Extension ${manifest.id} missing permission: ${p}`);
      }
    };

    const logging = {
      info: (msg: string, meta?: Record<string, unknown>) => {
        if (perms.has('logging') || perms.has('settings')) {
          this.log.log({ ext: manifest.id, msg, ...meta });
        } else {
          this.log.log({ ext: manifest.id, msg });
        }
      },
      warn: (msg: string, meta?: Record<string, unknown>) => {
        this.log.warn({ ext: manifest.id, msg, ...meta });
      },
      error: (msg: string, meta?: Record<string, unknown>) => {
        this.log.error({ ext: manifest.id, msg, ...meta });
      },
    };

    return {
      users: {
        get: async (userId: string) => {
          require('users');
          return this.prisma.user.findUnique({
            where: { id: userId },
            select: {
              id: true,
              email: true,
              name: true,
              role: true,
              status: true,
              createdAt: true,
            },
          });
        },
        findByEmail: async (email: string) => {
          require('users');
          return this.prisma.user.findUnique({
            where: { email },
            select: {
              id: true,
              email: true,
              name: true,
              role: true,
              status: true,
              createdAt: true,
            },
          });
        },
      },
      products: {
        list: async (workspaceId: string) => {
          require('products');
          return this.prisma.product.findMany({
            where: { workspaceId, visible: true },
            select: {
              id: true,
              name: true,
              type: true,
              priceUsd: true,
              status: true,
              deliveryMode: true,
              featured: true,
              categoryId: true,
            },
          });
        },
        get: async (workspaceId: string, productId: string) => {
          require('products');
          return this.prisma.product.findFirst({ where: { id: productId, workspaceId } });
        },
      },
      orders: {
        get: async (workspaceId: string, orderId: string) => {
          require('orders');
          return this.prisma.order.findFirst({
            where: { id: orderId, workspaceId },
            include: { payment: true, product: { select: { id: true, name: true, type: true } } },
          });
        },
        list: async (workspaceId: string, opts?: { status?: string; take?: number }) => {
          require('orders');
          return this.prisma.order.findMany({
            where: {
              workspaceId,
              ...(opts?.status ? { status: opts.status as never } : {}),
            },
            orderBy: { createdAt: 'desc' },
            take: Math.min(opts?.take || 50, 100),
            select: {
              id: true,
              trackingCode: true,
              status: true,
              amount: true,
              currency: true,
              createdAt: true,
              productId: true,
              customerId: true,
            },
          });
        },
      },
      payments: {
        getByOrder: async (workspaceId: string, orderId: string) => {
          require('payment');
          const order = await this.prisma.order.findFirst({
            where: { id: orderId, workspaceId },
            include: { payment: true },
          });
          return order?.payment || null;
        },
      },
      wallet: {
        balance: async (customerId: string, currency = 'USD') => {
          require('wallet');
          const account = await this.prisma.ledgerAccount.findFirst({
            where: { customerId, kind: 'customer_wallet', currency },
          });
          if (!account) return { balance: 0, currency };
          const agg = await this.prisma.ledgerEntry.aggregate({
            where: { accountId: account.id },
            _sum: { amount: true },
          });
          return { balance: agg._sum.amount || 0, currency };
        },
      },
      notifications: {
        notify: async (input) => {
          require('notifications');
          if (!input.customerId) {
            logging.info(`notify:${input.type} ${input.title}`);
            return;
          }
          await this.prisma.customerNotification.create({
            data: {
              customerId: input.customerId,
              type: input.type,
              title: input.title,
              message: input.message,
              payload: { workspaceId: input.workspaceId, extensionId: manifest.id },
            },
          });
        },
      },
      storage: {
        put: async (path: string, data: Buffer | string) => {
          require('storage');
          const safe = path.replace(/\.\./g, '').replace(/^\/+/, '');
          const full = join(storageRoot(), 'extensions', manifest.id, safe);
          mkdirSync(join(full, '..'), { recursive: true });
          writeFileSync(full, typeof data === 'string' ? data : data);
          return `ext://${manifest.id}/${safe}`;
        },
        getUrl: async (path: string) => {
          require('storage');
          return path.startsWith('ext://') ? path : `ext://${manifest.id}/${path}`;
        },
      },
      settings: {
        get: async (workspaceId: string, key: string) => {
          require('settings');
          const installed = await this.prisma.installedExtension.findUnique({
            where: { extensionId: manifest.id },
          });
          if (!installed) return undefined;
          const we = await this.prisma.workspaceExtension.findUnique({
            where: {
              workspaceId_installedExtensionId: {
                workspaceId,
                installedExtensionId: installed.id,
              },
            },
          });
          const settings = (we?.settings || {}) as Record<string, unknown>;
          return settings[key];
        },
        set: async (workspaceId: string, key: string, value: unknown) => {
          require('settings');
          const installed = await this.prisma.installedExtension.findUnique({
            where: { extensionId: manifest.id },
          });
          if (!installed) throw new ForbiddenException('Extension not installed');
          const existing = await this.prisma.workspaceExtension.findUnique({
            where: {
              workspaceId_installedExtensionId: {
                workspaceId,
                installedExtensionId: installed.id,
              },
            },
          });
          const next = { ...((existing?.settings || {}) as object), [key]: value };
          await this.prisma.workspaceExtension.upsert({
            where: {
              workspaceId_installedExtensionId: {
                workspaceId,
                installedExtensionId: installed.id,
              },
            },
            create: {
              workspaceId,
              installedExtensionId: installed.id,
              enabled: true,
              settings: next as Prisma.InputJsonValue,
            },
            update: { settings: next as Prisma.InputJsonValue },
          });
        },
      },
      logging,
      logger: { info: logging.info },
      events: {
        emit: async (name: string, payload: Record<string, unknown>) => {
          require('events');
          // Extensions may only emit namespaced custom events, not Core lifecycle
          const safe = name.startsWith('ext.') ? name : `ext.${manifest.id}.${name}`;
          await this.events.emit(safe as never, { ...payload, extensionId: manifest.id });
        },
      },
      webhooks: {
        register: async (input) => {
          require('webhook');
          const id = createHash('sha256')
            .update(`${manifest.id}:${input.workspaceId}:${input.event}:${input.url}`)
            .digest('hex')
            .slice(0, 16);
          const platform = await this.prisma.platformSettings.findUnique({ where: { id: 'default' } });
          const value = ((platform?.value || {}) as Record<string, unknown>) || {};
          const hooks = Array.isArray(value.extensionWebhooks)
            ? [...(value.extensionWebhooks as object[])]
            : [];
          hooks.push({
            id,
            extensionId: manifest.id,
            workspaceId: input.workspaceId,
            event: input.event,
            url: input.url,
            secretSet: Boolean(input.secret),
            createdAt: new Date().toISOString(),
          });
          value.extensionWebhooks = hooks;
          await this.prisma.platformSettings.upsert({
            where: { id: 'default' },
            create: { id: 'default', value: value as Prisma.InputJsonValue },
            update: { value: value as Prisma.InputJsonValue },
          });
          return { id };
        },
      },
    };
  }

  /** Legacy unconstrained surface (tests / bootstrap only). Prefer forExtension. */
  legacyFallback(): OfficialApiSurface {
    return this.forExtension({
      id: 'neostore.core',
      name: 'Core',
      description: '',
      author: 'NeoStore',
      version: '0.5.0',
      type: 'integration',
      compatibility: { minCore: '0.5.0' },
      permissions: [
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
      ],
      official: true,
    });
  }
}
