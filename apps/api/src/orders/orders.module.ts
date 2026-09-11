import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Injectable,
  Module,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PlatformOrderStatus, PaymentStatus, Prisma, DeliveryMode } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ExtensionHost } from '../extensions/extension-host';
import { EventBus } from '../extensions/event-bus';
import { HookBus } from '../extensions/hook-bus';
import { WorkspaceGuardService, CatalogModule } from '../catalog/catalog.module';
import { newRawToken, AuthModule } from '../auth/auth.module';
import { AuditService } from '../auth/audit.service';
import { WalletService, WalletModule } from '../wallet/wallet.module';
import { ExtensionsModule } from '../extensions/extensions.module';
import { PaymentOrchestrator } from '../commerce/payment-orchestrator';
import { assertTransition, isPaidLike } from '../commerce/order-state-machine';
import { PlatformModule, PlatformService } from '../platform/platform.module';
import { PERMISSIONS } from '../auth/rbac';
import { PaymentsModule } from '../payments/payments.module';
import { FeeEngineService } from '../payments/fee-engine.service';
import { PlatformPaymentsService } from '../payments/platform-payments.service';
import { PLATFORM_CRYPTO_ID, SELLER_NOWPAYMENTS_ID } from '../payments/platform-payments.types';

const PAYMENT_TTL_MIN = Number(process.env.PAYMENT_EXPIRES_MINUTES || 60);

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly host: ExtensionHost,
    private readonly events: EventBus,
    private readonly hooks: HookBus,
    private readonly access: WorkspaceGuardService,
    private readonly wallet: WalletService,
    private readonly payments: PaymentOrchestrator,
    private readonly audit: AuditService,
    private readonly platformPayments: PlatformPaymentsService,
    private readonly fees: FeeEngineService,
  ) {}

  private async nextTracking(storeId: string) {
    const store = await this.prisma.storeProfile.update({
      where: { id: storeId },
      data: { nextOrderNumber: { increment: 1 } },
    });
    return String(store.nextOrderNumber - 1);
  }

  private async ensureCustomer(
    workspaceId: string,
    input: { customerToken?: string; name?: string; email?: string; telegram?: string },
  ) {
    if (input.customerToken) {
      const existing = await this.prisma.customer.findUnique({ where: { token: input.customerToken } });
      if (existing && existing.workspaceId === workspaceId) return existing;
    }
    const token = `NS-${newRawToken(3).slice(0, 4)}-${newRawToken(3).slice(0, 4)}-${newRawToken(3).slice(0, 4)}`.toUpperCase();
    return this.prisma.customer.create({
      data: {
        workspaceId,
        token,
        name: input.name,
        email: input.email,
        telegram: input.telegram,
      },
    });
  }

  /** Validated status change + timeline + optional audit. Never mutates status outside this path. */
  async transition(
    orderId: string,
    to: PlatformOrderStatus,
    message: string,
    actor: string,
    extra: Prisma.OrderUpdateInput = {},
    actorUserId?: string,
  ) {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status === to) {
      return order;
    }
    assertTransition(order.status, to);
    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: { status: to, ...extra },
    });
    await this.prisma.orderTimelineEvent.create({
      data: {
        orderId,
        status: to,
        message,
        actor,
        metadata: { from: order.status, to },
      },
    });
    await this.audit.log({
      actorUserId: actorUserId || null,
      action: 'order.transition',
      entityType: 'Order',
      entityId: orderId,
      meta: { from: order.status, to, message, actor },
    });

    if (to === PlatformOrderStatus.Delivered || to === PlatformOrderStatus.Completed) {
      await this.wallet.postSellerSaleForOrder(orderId);
      if (to === PlatformOrderStatus.Delivered) {
        await this.events.emit('OrderDelivered', {
          orderId,
          workspaceId: order.workspaceId,
          status: to,
        });
      }
    }
    return updated;
  }

  async checkout(slug: string, body: Record<string, unknown>) {
    const store = await this.prisma.storeProfile.findUnique({ where: { slug } });
    if (!store?.enabled) throw new NotFoundException('Store not found');
    const product = await this.prisma.product.findFirst({
      where: { id: String(body.productId), workspaceId: store.workspaceId, visible: true },
      include: { blueprint: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    if (product.deliveryMode === DeliveryMode.instant) {
      const cfg = (product.blueprint.providerConfig || {}) as { poolId?: string };
      if (product.blueprint.providerType === 'neostore.delivery.entitlement_code' && cfg.poolId) {
        const remaining = await this.prisma.inventoryItem.count({
          where: { poolId: cfg.poolId, used: false },
        });
        if (remaining <= 0) throw new BadRequestException('Out of stock');
      } else if (!product.stockUnlimited && product.stockCount <= 0) {
        throw new BadRequestException('Out of stock');
      }
    }

    const currency = String(body.currency || store.defaultCurrency || 'USD');
    const amount = currency === 'IRT' ? Number(product.priceToman || product.priceUsd) : Number(product.priceUsd);

    const prepared = await this.hooks.run('beforeOrderCreate', {
      workspaceId: store.workspaceId,
      productId: product.id,
      amount,
      currency,
    });

    const customer = await this.ensureCustomer(store.workspaceId, {
      customerToken: body.customerToken as string | undefined,
      name: body.name as string | undefined,
      email: body.email as string | undefined,
      telegram: body.telegram as string | undefined,
    });

    const resolved = this.payments.resolve(store.workspaceId, String(body.paymentMethod || 'manual_bank'));
    const method = resolved.method;
    const isBalance = method === 'balance';
    if (!isBalance && !resolved.gateway) {
      throw new BadRequestException('Payment gateway extension not enabled');
    }

    await this.platformPayments.assertCheckoutMethod(store.workspaceId, method, Number(prepared.amount || amount));

    const hasReceipt = Boolean(body.receiptText || body.receiptImage);
    const isManual = method === 'manual_bank' || method === 'manual_crypto';
    if (body.isRenewal && isManual && !hasReceipt) {
      throw new BadRequestException('Renewals require a receipt for manual payments');
    }

    let payStatus: PaymentStatus = PaymentStatus.PENDING;
    let autoDeliverAt: Date | null = null;
    let pendingReview = false;

    if (isManual && hasReceipt) {
      payStatus = PaymentStatus.SUBMITTED;
      if (store.autoDeliverEnabled) {
        pendingReview = true;
        autoDeliverAt = new Date(Date.now() + store.autoDeliverDelayMinutes * 60_000);
      }
    }

    const expiresAt = isBalance
      ? null
      : new Date(Date.now() + Math.max(5, PAYMENT_TTL_MIN) * 60_000);

    const trackingCode = await this.nextTracking(store.id);
    const finalAmount = Number(prepared.amount || amount);
    const fee = await this.fees.resolve(store.workspaceId, method, finalAmount);
    const order = await this.prisma.order.create({
      data: {
        workspaceId: store.workspaceId,
        storeId: store.id,
        productId: product.id,
        customerId: customer.id,
        trackingCode,
        configName: String(body.configName || customer.name || 'order'),
        amount: finalAmount,
        currency,
        status: PlatformOrderStatus.PendingPayment,
        isRenewal: Boolean(body.isRenewal),
        renewEntitlementId: (body.renewEntitlementId as string) || null,
        autoDeliverAt,
        pendingReview,
        notes: (body.notes as string) || null,
        payment: {
          create: {
            method,
            gatewayId: resolved.gatewayId,
            status: payStatus,
            amount: finalAmount,
            currency,
            receiptText: (body.receiptText as string) || null,
            receiptImage: (body.receiptImage as string) || null,
            expiresAt,
            metadata: { fee } as Prisma.InputJsonValue,
          },
        },
        timeline: {
          create: {
            status: PlatformOrderStatus.PendingPayment,
            message: isBalance ? 'Order created — paying with wallet balance' : 'Order created',
            actor: 'customer',
          },
        },
      },
      include: { payment: true, customer: true },
    });

    const intent = await this.payments.createIntent(store.workspaceId, method, {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      trackingCode,
      expiresInMinutes: PAYMENT_TTL_MIN,
    });

    const intentStatus = String((intent as { status?: string } | null)?.status || '');
    if (intentStatus === 'misconfigured' || intentStatus === 'error') {
      await this.prisma.order.delete({ where: { id: order.id } }).catch(() => undefined);
      throw new BadRequestException(
        String((intent as { message?: string })?.message || 'Payment provider failed'),
      );
    }

    const providerRef = String((intent as { providerRef?: string } | null)?.providerRef || '');
    const checkoutUrlFromIntent = String((intent as { checkoutUrl?: string } | null)?.checkoutUrl || '');
    if (order.payment && (providerRef || checkoutUrlFromIntent)) {
      const meta = {
        ...((order.payment.metadata as object) || {}),
        fee,
        checkoutUrl: checkoutUrlFromIntent || undefined,
      };
      await this.prisma.payment.update({
        where: { id: order.payment.id },
        data: {
          ...(providerRef ? { providerRef } : {}),
          metadata: meta as Prisma.InputJsonValue,
        },
      });
    }

    if (isBalance) {
      await this.wallet.purchase(customer.id, order.amount, order.currency, {
        refType: 'order',
        refId: order.id,
      });
      await this.prisma.payment.update({
        where: { id: order.payment!.id },
        data: {
          status: PaymentStatus.APPROVED,
          reviewedAt: new Date(),
          reviewedBy: 'customer:wallet',
          expiresAt: null,
        },
      });
      await this.approve('system', store.workspaceId, order.id);
    }

    await this.events.emit('OrderCreated', { orderId: order.id, workspaceId: store.workspaceId });
    if (order.payment) {
      await this.events.emit('PaymentCreated', {
        orderId: order.id,
        paymentId: order.payment.id,
        method: order.payment.method,
        workspaceId: store.workspaceId,
      });
    }
    await this.hooks.run('afterOrderCreate', { orderId: order.id });

    const checkoutUrl =
      (intent as { checkoutUrl?: string; url?: string } | null)?.checkoutUrl ||
      (intent as { url?: string } | null)?.url ||
      null;

    const refreshed = await this.prisma.order.findUnique({ where: { id: order.id } });

    return {
      order: {
        id: order.id,
        trackingCode: order.trackingCode,
        status: refreshed?.status || order.status,
        amount: order.amount,
        currency: order.currency,
        customerToken: customer.token,
      },
      paymentIntent: intent || null,
      paymentUrl: checkoutUrl,
      trackingCode: order.trackingCode,
      waitForSeller: product.deliveryMode === DeliveryMode.manual,
      slaMinutes: product.deliverWithinMinutes || store.manualDeliverSlaMinutes || 60,
      paymentExpiresAt: expiresAt,
    };
  }

  async publicWalletBalance(slug: string, customerToken?: string, currency = 'USD') {
    const store = await this.prisma.storeProfile.findUnique({ where: { slug } });
    if (!store?.enabled) throw new NotFoundException('Store not found');
    if (!customerToken) return { balance: 0, currency, available: false };
    const customer = await this.prisma.customer.findUnique({ where: { token: customerToken } });
    if (!customer || customer.workspaceId !== store.workspaceId) {
      return { balance: 0, currency, available: false };
    }
    const bal = await this.wallet.balance(customer.id, currency);
    return { ...bal, available: true };
  }

  async track(code: string) {
    const order = await this.prisma.order.findUnique({
      where: { trackingCode: code },
      include: {
        payment: true,
        timeline: { orderBy: { createdAt: 'asc' } },
        product: { select: { id: true, name: true, deliveryMode: true, imageUrl: true } },
        customer: { select: { name: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    let entitlement: {
      id: string;
      accessKey: string | null;
      accessUrl: string | null;
      enable: boolean;
      expiresAt: Date | null;
    } | null = null;
    if (order.entitlementId) {
      const e = await this.prisma.entitlement.findUnique({ where: { id: order.entitlementId } });
      if (e) {
        entitlement = {
          id: e.id,
          accessKey: e.accessKey,
          accessUrl: e.accessUrl,
          enable: e.enable,
          expiresAt: e.expiresAt,
        };
      }
    }
    // Public DTO — never expose customer.token or full customer record
    return {
      id: order.id,
      trackingCode: order.trackingCode,
      status: order.status,
      amount: order.amount,
      currency: order.currency,
      createdAt: order.createdAt,
      deliverByAt: order.deliverByAt,
      rejectReason: order.rejectReason,
      provisionError: order.provisionError,
      product: order.product,
      customer: { name: order.customer?.name || null },
      payment: order.payment
        ? {
            method: order.payment.method,
            status: order.payment.status,
            amount: order.payment.amount,
            currency: order.payment.currency,
            expiresAt: order.payment.expiresAt,
          }
        : null,
      timeline: order.timeline.map((t) => ({
        status: t.status,
        message: t.message,
        createdAt: t.createdAt,
      })),
      entitlement,
    };
  }

  async list(userId: string, workspaceId: string, status?: string) {
    await this.access.requireMember(userId, workspaceId);
    return this.prisma.order.findMany({
      where: {
        workspaceId,
        ...(status ? { status: status as PlatformOrderStatus } : {}),
      },
      include: { payment: true, customer: true, product: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(userId: string, workspaceId: string, id: string) {
    if (userId !== 'system' && userId !== 'telegram') {
      await this.access.requireMember(userId, workspaceId);
    }
    const order = await this.prisma.order.findFirst({
      where: { id, workspaceId },
      include: {
        payment: true,
        customer: true,
        product: { include: { blueprint: true } },
        timeline: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async approve(userId: string, workspaceId: string, id: string) {
    if (userId !== 'system' && userId !== 'telegram') {
      await this.access.requireMember(userId, workspaceId, PERMISSIONS.ORDERS_MANAGE);
    }
    const order = await this.get(userId, workspaceId, id);

    if (order.autoDelivered && order.pendingReview) {
      await this.prisma.order.update({
        where: { id },
        data: { pendingReview: false },
      });
      await this.prisma.orderTimelineEvent.create({
        data: {
          orderId: id,
          status: 'CONFIRMED',
          message: 'Admin confirmed auto-delivered order',
          actor: 'admin',
        },
      });
      return this.get(userId, workspaceId, id);
    }

    if (isPaidLike(order.status)) {
      // Idempotent approve — already paid/processing/delivered
      if (
        order.status === PlatformOrderStatus.Paid ||
        order.status === PlatformOrderStatus.Processing
      ) {
        if (order.product.deliveryMode === DeliveryMode.instant && !order.entitlementId) {
          return this.fulfill(userId, workspaceId, id);
        }
      }
      return this.get(userId, workspaceId, id);
    }

    await this.hooks.run('beforePayment', { orderId: id });
    if (order.payment) {
      await this.prisma.payment.update({
        where: { id: order.payment.id },
        data: {
          status: PaymentStatus.APPROVED,
          reviewedAt: new Date(),
          reviewedBy: userId,
          expiresAt: null,
        },
      });
    }
    await this.transition(id, PlatformOrderStatus.Paid, 'Payment approved', userId === 'system' ? 'system' : 'admin', {}, userId === 'system' ? undefined : userId);
    await this.events.emit('PaymentCompleted', { orderId: id, workspaceId });
    await this.hooks.run('afterPayment', { orderId: id });

    const product = order.product;
    if (product.deliveryMode === DeliveryMode.manual) {
      const store = await this.prisma.storeProfile.findUnique({ where: { workspaceId } });
      const minutes = product.deliverWithinMinutes ?? store?.manualDeliverSlaMinutes ?? 60;
      const deliverByAt = new Date(Date.now() + Math.max(1, minutes) * 60_000);
      await this.transition(
        id,
        PlatformOrderStatus.Processing,
        `Awaiting seller delivery (SLA ${minutes}m)`,
        'system',
        { deliverByAt },
      );
      return this.get(userId, workspaceId, id);
    }

    return this.fulfill(userId, workspaceId, id);
  }

  async reject(userId: string, workspaceId: string, id: string, reason?: string) {
    if (userId !== 'system' && userId !== 'telegram') {
      await this.access.requireMember(userId, workspaceId, PERMISSIONS.ORDERS_MANAGE);
    }
    const order = await this.get(userId, workspaceId, id);
    if (order.autoDelivered && order.entitlementId) {
      await this.prisma.entitlement.delete({ where: { id: order.entitlementId } }).catch(() => null);
    }

    const method = order.payment?.method || '';
    const wasWallet = method === 'balance' || method === 'wallet_balance';
    if (wasWallet && isPaidLike(order.status)) {
      await this.wallet.refund(order.customerId, order.amount, order.currency, {
        refType: 'order',
        refId: `${order.id}:reject`,
        meta: { reason: reason || 'Rejected', actor: userId },
      });
    }

    await this.transition(
      id,
      PlatformOrderStatus.Cancelled,
      reason || 'Rejected',
      userId === 'system' ? 'system' : 'admin',
      {
        rejectReason: reason || 'Rejected',
        pendingReview: false,
        entitlementId: null,
        deliverByAt: null,
      },
      userId === 'system' ? undefined : userId,
    );
    if (order.payment) {
      await this.prisma.payment.update({
        where: { id: order.payment.id },
        data: {
          status: PaymentStatus.REJECTED,
          rejectReason: reason || 'Rejected',
          reviewedBy: userId,
          reviewedAt: new Date(),
        },
      });
    }
    return this.get(userId, workspaceId, id);
  }

  async fulfill(userId: string, workspaceId: string, id: string) {
    if (userId !== 'system' && userId !== 'telegram') {
      await this.access.requireMember(userId, workspaceId);
    }
    const order = await this.prisma.order.findFirst({
      where: { id, workspaceId },
      include: { product: { include: { blueprint: true } }, customer: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    if (
      order.status !== PlatformOrderStatus.Paid &&
      order.status !== PlatformOrderStatus.Processing &&
      order.status !== PlatformOrderStatus.Delivered
    ) {
      throw new BadRequestException(`Cannot fulfill order in status ${order.status}`);
    }

    if (order.status === PlatformOrderStatus.Paid) {
      await this.transition(id, PlatformOrderStatus.Processing, 'Fulfillment started', 'system', {
        provisionError: null,
      });
    } else if (order.status === PlatformOrderStatus.Processing) {
      await this.prisma.order.update({
        where: { id },
        data: { provisionError: null },
      });
      await this.prisma.orderTimelineEvent.create({
        data: {
          orderId: id,
          status: PlatformOrderStatus.Processing,
          message: 'Fulfillment retry',
          actor: 'system',
          metadata: { retry: true },
        },
      });
    }

    if (order.entitlementId) {
      return this.get(userId, workspaceId, id);
    }

    const providerType = order.product.blueprint.providerType;
    const delivery = this.host.getDelivery(providerType);
    if (!delivery) throw new BadRequestException(`Delivery extension not found: ${providerType}`);

    const providerConfig = {
      ...((order.product.blueprint.providerConfig || {}) as Record<string, unknown>),
    };

    if (providerType === 'neostore.delivery.entitlement_code') {
      const poolId = providerConfig.poolId ? String(providerConfig.poolId) : '';
      if (!poolId) {
        await this.prisma.order.update({
          where: { id },
          data: { provisionError: 'Inventory pool not configured' },
        });
        throw new BadRequestException('Inventory pool not configured');
      }
      const reserved = await this.prisma.$queryRaw<Array<{ id: string; code: string }>>`
        UPDATE "InventoryItem" AS i
        SET used = true, "usedAt" = NOW(), "orderId" = ${id}
        WHERE i.id = (
          SELECT i2.id
          FROM "InventoryItem" i2
          INNER JOIN "InventoryPool" p2 ON p2.id = i2."poolId"
          WHERE i2."poolId" = ${poolId}
            AND i2.used = false
            AND p2."workspaceId" = ${workspaceId}
          ORDER BY i2."createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        RETURNING i.id, i.code
      `;
      if (!reserved.length) {
        await this.prisma.order.update({
          where: { id },
          data: { provisionError: 'Inventory empty' },
        });
        throw new BadRequestException('Inventory pool empty');
      }
      providerConfig.reservedCode = reserved[0].code;
      const remaining = await this.prisma.inventoryItem.count({
        where: { poolId, used: false },
      });
      await this.prisma.product.update({
        where: { id: order.productId },
        data: { stockCount: remaining, stockUnlimited: false },
      });
    }

    await this.hooks.run('beforeFulfillment', { orderId: id });
    try {
      const result = await delivery.fulfillNew(this.host.context(workspaceId), {
        workspaceId,
        orderId: id,
        productId: order.productId,
        customerId: order.customerId,
        label: order.configName,
        quotaUnits: order.product.quotaUnits,
        durationDays: order.product.durationDays,
        providerConfig,
      });

      const expiresAt =
        order.product.durationDays > 0
          ? new Date(Date.now() + order.product.durationDays * 86400000)
          : null;

      const entitlement = await this.prisma.entitlement.create({
        data: {
          id: result.entitlementId,
          workspaceId,
          customerId: order.customerId,
          productId: order.productId,
          orderId: id,
          blueprintId: order.product.blueprintId,
          label: order.configName,
          accessKey: result.access?.accessKey || null,
          accessUrl: result.access?.accessUrl || null,
          quotaTotal: BigInt(Number(order.product.quotaUnits || 0)),
          expiresAt,
          payload: (result.access?.payload || {}) as Prisma.InputJsonValue,
          enable: providerType !== 'neostore.delivery.manual',
        },
      });

      const meta = (order.customer.metadata || {}) as { linkedEntitlementIds?: string[] };
      const linked = Array.isArray(meta.linkedEntitlementIds) ? meta.linkedEntitlementIds : [];
      if (!linked.includes(entitlement.id)) {
        await this.prisma.customer.update({
          where: { id: order.customerId },
          data: {
            metadata: { ...meta, linkedEntitlementIds: [...linked, entitlement.id] },
          },
        });
      }

      const finalStatus = order.isRenewal ? PlatformOrderStatus.Completed : PlatformOrderStatus.Delivered;
      await this.transition(
        id,
        finalStatus,
        'Fulfillment complete',
        'system',
        {
          entitlementId: entitlement.id,
          provisionError: null,
          deliverByAt: null,
        },
      );
      await this.events.emit('ProductPurchased', {
        orderId: id,
        entitlementId: entitlement.id,
        workspaceId,
      });
      await this.hooks.run('afterFulfillment', { orderId: id, entitlementId: entitlement.id });
      return this.get(userId, workspaceId, id);
    } catch (err: any) {
      await this.prisma.order.update({
        where: { id },
        data: { provisionError: String(err?.message || err) },
      });
      await this.prisma.orderTimelineEvent.create({
        data: {
          orderId: id,
          status: 'PROVISION_FAILED',
          message: String(err?.message || err),
          actor: 'system',
        },
      });
      throw err;
    }
  }

  async refund(
    userId: string,
    workspaceId: string,
    id: string,
    reason?: string,
    opts?: { skipSellerReverse?: boolean },
  ) {
    if (userId !== 'system' && userId !== 'telegram') {
      await this.access.requireMember(userId, workspaceId, PERMISSIONS.FINANCE_MANAGE);
    }
    const order = await this.get(userId, workspaceId, id);
    if (order.status === PlatformOrderStatus.Refunded) {
      return { order: await this.get(userId, workspaceId, id), duplicate: true };
    }

    const method = order.payment?.method || '';
    const wasWallet = method === 'balance' || method === 'wallet_balance';
    // Wallet purchases: reverse the debit. Gateway refunds do not silently mint wallet credit.
    if (wasWallet) {
      await this.wallet.refund(order.customerId, order.amount, order.currency, {
        refType: 'order',
        refId: order.id,
        meta: { reason: reason || 'refund', actor: userId },
      });
    }
    if (!opts?.skipSellerReverse) {
      await this.wallet.reverseSellerSaleForOrder(order.id, userId);
    }

    if (order.payment) {
      await this.prisma.payment.update({
        where: { id: order.payment.id },
        data: { status: PaymentStatus.REFUNDED, rejectReason: reason || 'Refunded' },
      });
    }

    await this.transition(
      id,
      PlatformOrderStatus.Refunded,
      reason || (wasWallet ? 'Refunded to customer wallet' : 'Refunded (gateway — no wallet credit)'),
      userId === 'system' ? 'system' : 'admin',
      { rejectReason: reason || 'Refunded', deliverByAt: null },
      userId === 'system' ? undefined : userId,
    );

    return { order: await this.get(userId, workspaceId, id), duplicate: false };
  }

  async markDisputed(userId: string, workspaceId: string, id: string, reason?: string) {
    await this.access.requireMember(userId, workspaceId);
    await this.transition(
      id,
      PlatformOrderStatus.Disputed,
      reason || 'Marked as disputed',
      'admin',
      {},
      userId,
    );
    return this.get(userId, workspaceId, id);
  }

  async cryptomusWebhook(
    body: Record<string, unknown>,
    headers?: Record<string, string | string[] | undefined>,
    rawBody?: string,
  ) {
    return this.paymentWebhook('neostore.payment.cryptomus', body, headers, rawBody);
  }

  async nowpaymentsWebhook(
    body: Record<string, unknown>,
    headers?: Record<string, string | string[] | undefined>,
    rawBody?: string,
  ) {
    const orderId = String(body.order_id || body.orderId || body.order_description || '');
    let gatewayId = SELLER_NOWPAYMENTS_ID;
    if (orderId) {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        include: { payment: true },
      });
      const gid = order?.payment?.gatewayId;
      if (gid === PLATFORM_CRYPTO_ID || gid === SELLER_NOWPAYMENTS_ID) gatewayId = gid;
    }
    return this.paymentWebhook(
      gatewayId,
      {
        ...body,
        order_id: body.order_id || body.orderId || body.order_description,
      },
      headers,
      rawBody,
    );
  }

  async paymentWebhook(
    gatewayId: string,
    body: Record<string, unknown>,
    headers?: Record<string, string | string[] | undefined>,
    rawBody?: string,
  ) {
    if (
      gatewayId === 'neostore.payment.manual_bank' ||
      gatewayId === 'neostore.payment.manual_crypto' ||
      gatewayId.endsWith('.manual_bank') ||
      gatewayId.endsWith('.manual_crypto')
    ) {
      throw new ForbiddenException('Manual payments require staff approval');
    }

    const orderId = String(body.order_id || body.orderId || '');
    if (!orderId) throw new BadRequestException('order_id required');
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    if (order.payment?.gatewayId && order.payment.gatewayId !== gatewayId) {
      return { ok: false, reason: 'gateway_mismatch' };
    }

    const verified = await this.payments.verifyWebhook(order.workspaceId, gatewayId, {
      payload: body,
      headers,
      rawBody,
    });

    const eventId =
      (verified as { eventId?: string }).eventId ||
      String(body.uuid || body.payment_id || createHash('sha256').update(JSON.stringify(body)).digest('hex'));

    // Idempotency: unique (provider, providerEventId)
    let duplicate = false;
    try {
      await this.prisma.paymentEvent.create({
        data: {
          provider: gatewayId,
          providerEventId: eventId,
          paymentId: order.payment?.id,
          orderId: order.id,
          payload: body as Prisma.InputJsonValue,
          result: 'received',
        },
      });
    } catch (e: any) {
      if (e?.code === 'P2002') {
        duplicate = true;
        const prior = await this.prisma.paymentEvent.findUnique({
          where: { provider_providerEventId: { provider: gatewayId, providerEventId: eventId } },
        });
        // Crash recovery: if prior never finished approve and order still pending, continue
        if (prior?.result === 'approved' || isPaidLike(order.status)) {
          await this.audit.log({
            action: 'payment.webhook_duplicate',
            entityType: 'Order',
            entityId: orderId,
            meta: { gatewayId, eventId },
          });
          return { ok: true, duplicate: true };
        }
      } else {
        throw e;
      }
    }

    if (!verified?.ok) {
      if (!duplicate) {
        await this.prisma.paymentEvent.update({
          where: { provider_providerEventId: { provider: gatewayId, providerEventId: eventId } },
          data: { result: `rejected:${(verified as any)?.reason || 'verify_failed'}`, processedAt: new Date() },
        });
      }
      if (gatewayId === PLATFORM_CRYPTO_ID) {
        await this.platformPayments.recordWebhook(false, (verified as any)?.reason || 'verify_failed');
      }
      return { ok: false, reason: (verified as any)?.reason || 'verify_failed' };
    }

    // Fail closed: paid must be explicit boolean true
    const isPaid = (verified as { paid?: boolean }).paid === true;

    if (!isPaid) {
      await this.prisma.paymentEvent.update({
        where: { provider_providerEventId: { provider: gatewayId, providerEventId: eventId } },
        data: {
          result: `ignored:${(verified as any)?.reason || 'not_paid'}`,
          processedAt: new Date(),
        },
      });
      return { ok: true, paid: false };
    }

    // Amount / currency reconciliation when provider reports them
    const reportedAmount = (verified as { amount?: number }).amount;
    const reportedCurrency = (verified as { currency?: string }).currency;
    if (reportedAmount != null && Number.isFinite(reportedAmount)) {
      const expected = Number(order.payment?.amount ?? order.amount);
      if (Math.abs(reportedAmount - expected) > 0.01) {
        await this.prisma.paymentEvent.update({
          where: { provider_providerEventId: { provider: gatewayId, providerEventId: eventId } },
          data: { result: 'rejected:amount_mismatch', processedAt: new Date() },
        });
        return { ok: false, reason: 'amount_mismatch' };
      }
    }
    if (reportedCurrency) {
      const expectedCur = String(order.payment?.currency || order.currency || 'USD').toUpperCase();
      if (reportedCurrency.toUpperCase() !== expectedCur) {
        await this.prisma.paymentEvent.update({
          where: { provider_providerEventId: { provider: gatewayId, providerEventId: eventId } },
          data: { result: 'rejected:currency_mismatch', processedAt: new Date() },
        });
        return { ok: false, reason: 'currency_mismatch' };
      }
    }

    if (order.payment) {
      await this.prisma.payment.update({
        where: { id: order.payment.id },
        data: {
          status: PaymentStatus.APPROVED,
          providerRef: (verified as { ref?: string }).ref || order.payment.providerRef || null,
          reviewedAt: new Date(),
          reviewedBy: `webhook:${gatewayId}`,
          expiresAt: null,
          metadata: {
            ...((order.payment.metadata as object) || {}),
            lastWebhookEventId: eventId,
          },
        },
      });
    }

    const result = await this.approve('system', order.workspaceId, orderId);
    await this.prisma.paymentEvent.update({
      where: { provider_providerEventId: { provider: gatewayId, providerEventId: eventId } },
      data: { result: 'approved', processedAt: new Date() },
    });
    if (gatewayId === PLATFORM_CRYPTO_ID) {
      await this.platformPayments.recordWebhook(true, 'approved');
    }
    return { ok: true, duplicate, orderId, status: (result as any)?.status };
  }

  async processAutoDeliverDue() {
    // Never auto-mark orders Paid from receipt timers — staff must confirm funds.
    // Kept as a no-op for backward-compatible cron wiring.
    return [] as Array<{ id: string; ok: boolean }>;
  }

  async processSlaRefundDue() {
    const due = await this.prisma.order.findMany({
      where: {
        deliverByAt: { lte: new Date() },
        status: PlatformOrderStatus.Processing,
        entitlementId: null,
      },
      take: 50,
    });
    const results = [];
    for (const order of due) {
      try {
        await this.refund('system', order.workspaceId, order.id, 'Auto-refund: delivery SLA exceeded', {
          skipSellerReverse: false,
        });
        results.push({ id: order.id, ok: true });
      } catch (e: any) {
        results.push({ id: order.id, ok: false, error: String(e?.message || e) });
      }
    }
    return results;
  }

  /** Cancel PendingPayment orders whose payment window expired. */
  async processExpiredPayments() {
    const due = await this.prisma.payment.findMany({
      where: {
        status: { in: [PaymentStatus.PENDING, PaymentStatus.SUBMITTED] },
        expiresAt: { lte: new Date() },
        order: { status: PlatformOrderStatus.PendingPayment },
      },
      include: { order: true },
      take: 50,
    });
    const results = [];
    for (const payment of due) {
      try {
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.REJECTED, rejectReason: 'Payment expired' },
        });
        await this.transition(
          payment.orderId,
          PlatformOrderStatus.Cancelled,
          'Payment expired',
          'system:payment-expiry',
          { rejectReason: 'Payment expired' },
        );
        results.push({ id: payment.orderId, ok: true });
      } catch (e: any) {
        results.push({ id: payment.orderId, ok: false, error: String(e?.message || e) });
      }
    }
    return results;
  }
}

@Injectable()
export class OrdersCronService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly orders: OrdersService) {}

  onModuleInit() {
    if (process.env.CRON_DISABLED === '1') return;
    const ms = Number(process.env.CRON_INTERVAL_MS || 60_000);
    this.timer = setInterval(() => {
      void this.orders.processAutoDeliverDue().catch(() => null);
      void this.orders.processSlaRefundDue().catch(() => null);
      void this.orders.processExpiredPayments().catch(() => null);
    }, Math.max(15_000, ms));
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}

@Controller('public/:slug/order')
export class CheckoutController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  checkout(@Param('slug') slug: string, @Body() body: Record<string, unknown>) {
    return this.orders.checkout(slug, body);
  }
}

@Controller('public/:slug/wallet')
export class PublicWalletController {
  constructor(private readonly orders: OrdersService) {}

  @Get('balance')
  balance(
    @Param('slug') slug: string,
    @Query('customerToken') customerToken?: string,
    @Query('currency') currency?: string,
  ) {
    return this.orders.publicWalletBalance(slug, customerToken, currency || 'USD');
  }
}

@Controller('track')
export class TrackController {
  constructor(private readonly orders: OrdersService) {}

  @Get(':code')
  track(@Param('code') code: string) {
    return this.orders.track(code);
  }
}

@Controller('webhooks/cryptomus')
export class CryptomusWebhookController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  hook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() req: { rawBody?: Buffer | string },
  ) {
    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : req.rawBody?.toString('utf8');
    return this.orders.cryptomusWebhook(body, headers, rawBody);
  }
}

@Controller('webhooks/nowpayments')
export class NowPaymentsWebhookController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  hook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() req: { rawBody?: Buffer | string },
  ) {
    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : req.rawBody?.toString('utf8');
    return this.orders.nowpaymentsWebhook(body, headers, rawBody);
  }
}

@Controller('webhooks/platform/nowpayments')
export class PlatformNowPaymentsWebhookController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  hook(
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() req: { rawBody?: Buffer | string },
  ) {
    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : req.rawBody?.toString('utf8');
    return this.orders.nowpaymentsWebhook(body, headers, rawBody);
  }
}

@Controller('webhooks/payments/:gatewayId')
export class GenericPaymentWebhookController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  hook(
    @Param('gatewayId') gatewayId: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() req: { rawBody?: Buffer | string },
  ) {
    const id = gatewayId.startsWith('neostore.payment.')
      ? gatewayId
      : `neostore.payment.${gatewayId}`;
    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : req.rawBody?.toString('utf8');
    return this.orders.paymentWebhook(id, body, headers, rawBody);
  }
}

@Controller('admin/workspaces/:workspaceId/orders')
@UseGuards(AuthGuard('jwt'))
export class OrdersAdminController {
  constructor(
    private readonly orders: OrdersService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  list(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Query('status') status?: string,
  ) {
    return this.orders.list(req.user.id, workspaceId, status);
  }

  @Get(':id')
  get(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.orders.get(req.user.id, workspaceId, id);
  }

  @Post(':id/approve')
  approve(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.orders.approve(req.user.id, workspaceId, id);
  }

  @Post(':id/reject')
  reject(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.orders.reject(req.user.id, workspaceId, id, body?.reason);
  }

  @Post(':id/fulfill')
  fulfill(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.orders.fulfill(req.user.id, workspaceId, id);
  }

  @Post(':id/refund')
  refund(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.orders.refund(req.user.id, workspaceId, id, body?.reason);
  }

  @Post(':id/dispute')
  dispute(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.orders.markDisputed(req.user.id, workspaceId, id, body?.reason);
  }

  @Post('cron/auto-deliver')
  autoDeliver(
    @Req() req: { user: { id: string; role?: string } },
    @Headers('x-cron-secret') cronSecret?: string,
  ) {
    this.assertInternalCron(req, cronSecret);
    return this.orders.processAutoDeliverDue();
  }

  @Post('cron/sla-refund')
  slaRefund(
    @Req() req: { user: { id: string; role?: string } },
    @Headers('x-cron-secret') cronSecret?: string,
  ) {
    this.assertInternalCron(req, cronSecret);
    return this.orders.processSlaRefundDue();
  }

  @Post('cron/expire-payments')
  expirePayments(
    @Req() req: { user: { id: string; role?: string } },
    @Headers('x-cron-secret') cronSecret?: string,
  ) {
    this.assertInternalCron(req, cronSecret);
    return this.orders.processExpiredPayments();
  }

  @Post('cron/tick')
  async tick(
    @Req() req: { user: { id: string; role?: string } },
    @Headers('x-cron-secret') cronSecret?: string,
  ) {
    this.assertInternalCron(req, cronSecret);
    const [autoDeliver, slaRefund, expired] = await Promise.all([
      this.orders.processAutoDeliverDue(),
      this.orders.processSlaRefundDue(),
      this.orders.processExpiredPayments(),
    ]);
    return { autoDeliver, slaRefund, expired };
  }

  private assertInternalCron(req: { user: { id: string; role?: string } }, cronSecret?: string) {
    const expected = process.env.CRON_SECRET || '';
    if (expected && cronSecret === expected) return;
    if (req.user?.role === 'super_admin') return;
    throw new ForbiddenException('Cron endpoints require super_admin or CRON_SECRET');
  }
}

@Controller('admin/platform/orders')
@UseGuards(AuthGuard('jwt'))
export class PlatformOrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly platform: PlatformService,
    private readonly prisma: PrismaService,
  ) {}

  @Post(':workspaceId/:id/refund')
  async refund(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    await this.platform.requireSuper(req.user.id);
    return this.orders.refund(req.user.id, workspaceId, id, body?.reason);
  }

  @Get()
  async list(@Req() req: { user: { id: string } }, @Query('status') status?: string) {
    await this.platform.requireSuper(req.user.id);
    return this.prisma.order.findMany({
      where: status ? { status: status as PlatformOrderStatus } : undefined,
      include: { payment: true, product: true, workspace: { select: { id: true, name: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}

@Module({
  imports: [CatalogModule, WalletModule, ExtensionsModule, AuthModule, PlatformModule, PaymentsModule],
  providers: [OrdersService, OrdersCronService, PaymentOrchestrator],
  controllers: [
    CheckoutController,
    PublicWalletController,
    TrackController,
    CryptomusWebhookController,
    NowPaymentsWebhookController,
    PlatformNowPaymentsWebhookController,
    GenericPaymentWebhookController,
    OrdersAdminController,
    PlatformOrdersController,
  ],
  exports: [OrdersService, PaymentOrchestrator],
})
export class OrdersModule {}
