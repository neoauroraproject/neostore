import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { LedgerEntryType, PlatformOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceGuardService, CatalogModule } from '../catalog/catalog.module';
import { EventBus } from '../extensions/event-bus';
import { HookBus } from '../extensions/hook-bus';
import { AuditService } from '../auth/audit.service';
import { AuthModule } from '../auth/auth.module';
import { PlatformModule, PlatformService } from '../platform/platform.module';
import { PaymentsModule } from '../payments/payments.module';
import { FeeEngineService } from '../payments/fee-engine.service';

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: WorkspaceGuardService,
    private readonly events: EventBus,
    private readonly hooks: HookBus,
    private readonly audit: AuditService,
    private readonly fees: FeeEngineService,
  ) {}

  private async getOrCreateCustomerAccount(customerId: string, currency = 'USD') {
    let account = await this.prisma.ledgerAccount.findFirst({
      where: { customerId, kind: 'customer_wallet', currency },
    });
    if (!account) {
      const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
      account = await this.prisma.ledgerAccount.create({
        data: {
          workspaceId: customer.workspaceId,
          customerId,
          kind: 'customer_wallet',
          currency,
        },
      });
    }
    return account;
  }

  private async getOrCreateSellerAccount(workspaceId: string, currency = 'USD') {
    let account = await this.prisma.ledgerAccount.findFirst({
      where: { workspaceId, kind: 'seller_wallet', currency, customerId: null },
    });
    if (!account) {
      account = await this.prisma.ledgerAccount.create({
        data: { workspaceId, kind: 'seller_wallet', currency },
      });
    }
    return account;
  }

  private async sumAccount(accountId: string) {
    const agg = await this.prisma.ledgerEntry.aggregate({
      where: { accountId },
      _sum: { amount: true },
    });
    return agg._sum.amount || 0;
  }

  async balance(customerId: string, currency = 'USD') {
    const account = await this.getOrCreateCustomerAccount(customerId, currency);
    return { accountId: account.id, currency, balance: await this.sumAccount(account.id) };
  }

  async deposit(
    customerId: string,
    amount: number,
    currency = 'USD',
    meta?: object,
    ref?: { refType?: string; refId?: string },
  ) {
    if (amount <= 0) throw new BadRequestException('amount must be positive');
    await this.hooks.run('beforeWalletDeposit', { customerId, amount, currency });
    const account = await this.getOrCreateCustomerAccount(customerId, currency);
    const entry = await this.prisma.ledgerEntry.create({
      data: {
        accountId: account.id,
        type: LedgerEntryType.Deposit,
        amount,
        currency,
        refType: ref?.refType,
        refId: ref?.refId,
        meta: meta || {},
      },
    });
    await this.events.emit('WalletDeposited', { customerId, amount, currency, entryId: entry.id });
    await this.hooks.run('afterWalletDeposit', { customerId, amount, currency });
    return this.balance(customerId, currency);
  }

  async purchase(customerId: string, amount: number, currency = 'USD', ref?: { refType: string; refId: string }) {
    if (amount <= 0) throw new BadRequestException('amount must be positive');
    const account = await this.getOrCreateCustomerAccount(customerId, currency);
    const idempotencyKey = ref
      ? `${account.id}:Purchase:${ref.refType}:${ref.refId}`
      : undefined;

    if (idempotencyKey) {
      const existing = await this.prisma.ledgerEntry.findUnique({ where: { idempotencyKey } });
      if (existing) return this.balance(customerId, currency);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "LedgerAccount" WHERE id = ${account.id} FOR UPDATE`;
      const agg = await tx.ledgerEntry.aggregate({
        where: { accountId: account.id },
        _sum: { amount: true },
      });
      const bal = agg._sum.amount || 0;
      if (bal < amount) throw new BadRequestException('Insufficient wallet balance');
      try {
        await tx.ledgerEntry.create({
          data: {
            accountId: account.id,
            type: LedgerEntryType.Purchase,
            amount: -Math.abs(amount),
            currency,
            refType: ref?.refType,
            refId: ref?.refId,
            idempotencyKey,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') return;
        throw e;
      }
    });
    return this.balance(customerId, currency);
  }

  async refund(
    customerId: string,
    amount: number,
    currency = 'USD',
    ref?: { refType: string; refId: string; meta?: object },
  ) {
    if (amount <= 0) throw new BadRequestException('amount must be positive');
    const account = await this.getOrCreateCustomerAccount(customerId, currency);
    const idempotencyKey = ref
      ? `${account.id}:Refund:${ref.refType}:${ref.refId}`
      : undefined;
    if (idempotencyKey) {
      const existing = await this.prisma.ledgerEntry.findUnique({ where: { idempotencyKey } });
      if (existing) return this.balance(customerId, currency);
    }
    try {
      const entry = await this.prisma.ledgerEntry.create({
        data: {
          accountId: account.id,
          type: LedgerEntryType.Refund,
          amount: Math.abs(amount),
          currency,
          refType: ref?.refType,
          refId: ref?.refId,
          idempotencyKey,
          meta: ref?.meta || {},
        },
      });
      await this.events.emit('WalletRefunded', { customerId, amount, currency, entryId: entry.id });
    } catch (e: any) {
      if (e?.code !== 'P2002') throw e;
    }
    return this.balance(customerId, currency);
  }

  async adjustCustomer(
    customerId: string,
    amount: number,
    currency = 'USD',
    meta?: object,
    actorUserId?: string,
  ) {
    if (!amount) throw new BadRequestException('amount required');
    const account = await this.getOrCreateCustomerAccount(customerId, currency);
    const entry = await this.prisma.ledgerEntry.create({
      data: {
        accountId: account.id,
        type: LedgerEntryType.Adjustment,
        amount,
        currency,
        meta: { ...(meta || {}), actorUserId },
      },
    });
    await this.audit.log({
      actorUserId,
      action: 'wallet.customer_adjustment',
      entityType: 'LedgerEntry',
      entityId: entry.id,
      meta: { customerId, amount, currency },
    });
    return this.balance(customerId, currency);
  }

  async ledger(customerId: string) {
    const account = await this.getOrCreateCustomerAccount(customerId);
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { accountId: account.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const bal = await this.balance(customerId);
    return { ...bal, entries };
  }

  async getCommissionRate(workspaceId: string) {
    const fee = await this.fees.resolve(workspaceId, 'manual_bank', 1);
    return fee.rate;
  }

  /**
   * Post seller sale proceeds when an order reaches Delivered/Completed.
   * Idempotent on orderId (refType=order + Adjustment sale).
   */
  async postSellerSaleForOrder(orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) return null;
    if (
      order.status !== PlatformOrderStatus.Delivered &&
      order.status !== PlatformOrderStatus.Completed
    ) {
      return null;
    }

    const account = await this.getOrCreateSellerAccount(order.workspaceId, order.currency);
    const payment = await this.prisma.payment.findUnique({ where: { orderId } });
    const snap = ((payment?.metadata as { fee?: { rate?: number; commission?: number; ruleId?: string; source?: string } } | null)?.fee);
    const rate =
      snap && typeof snap.rate === 'number'
        ? snap.rate
        : await this.fees.resolve(order.workspaceId, payment?.method || 'manual_bank', Number(order.amount)).then((s) => s.rate);
    const gross = Number(order.amount);
    const commission =
      snap && typeof snap.commission === 'number'
        ? snap.commission
        : Math.round(gross * rate * 10000) / 10000;
    const net = Math.round((gross - commission) * 10000) / 10000;
    const saleKey = `${account.id}:sale_gross:order:${orderId}`;
    const feeKey = `${account.id}:platform_commission:order:${orderId}`;

    const existing = await this.prisma.ledgerEntry.findFirst({
      where: {
        OR: [{ idempotencyKey: saleKey }, { accountId: account.id, refType: 'order', refId: orderId, type: LedgerEntryType.Adjustment }],
      },
    });
    if (existing) return { skipped: true, reason: 'already_posted' };

    try {
      await this.prisma.$transaction([
        this.prisma.ledgerEntry.create({
          data: {
            accountId: account.id,
            type: LedgerEntryType.Adjustment,
            amount: gross,
            currency: order.currency,
            refType: 'order',
            refId: orderId,
            idempotencyKey: saleKey,
            meta: { kind: 'sale_gross', orderId },
          },
        }),
        this.prisma.ledgerEntry.create({
          data: {
            accountId: account.id,
            type: LedgerEntryType.Commission,
            amount: -Math.abs(commission),
            currency: order.currency,
            refType: 'order',
            refId: orderId,
            idempotencyKey: feeKey,
            meta: { kind: 'platform_commission', rate, orderId, feeRuleId: snap?.ruleId, feeSource: snap?.source },
          },
        }),
      ]);
    } catch (e: any) {
      if (e?.code === 'P2002') return { skipped: true, reason: 'already_posted' };
      throw e;
    }

    return { gross, commission, net, rate };
  }

  /** Reverse seller sale postings for a refunded order (idempotent). */
  async reverseSellerSaleForOrder(orderId: string, actor?: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) return null;
    const account = await this.getOrCreateSellerAccount(order.workspaceId, order.currency);
    const already = await this.prisma.ledgerEntry.findFirst({
      where: {
        accountId: account.id,
        refType: 'order',
        refId: orderId,
        type: LedgerEntryType.Refund,
      },
    });
    if (already) return { skipped: true };

    const sale = await this.prisma.ledgerEntry.findFirst({
      where: {
        accountId: account.id,
        refType: 'order',
        refId: orderId,
        type: LedgerEntryType.Adjustment,
      },
    });
    const commission = await this.prisma.ledgerEntry.findFirst({
      where: {
        accountId: account.id,
        refType: 'order',
        refId: orderId,
        type: LedgerEntryType.Commission,
      },
    });
    if (!sale) return { skipped: true, reason: 'no_sale_posted' };

    // Reverse: -gross, +commission
    await this.prisma.$transaction([
      this.prisma.ledgerEntry.create({
        data: {
          accountId: account.id,
          type: LedgerEntryType.Refund,
          amount: -Math.abs(sale.amount),
          currency: order.currency,
          refType: 'order',
          refId: orderId,
          meta: { kind: 'sale_reversal', actor },
        },
      }),
      ...(commission
        ? [
            this.prisma.ledgerEntry.create({
              data: {
                accountId: account.id,
                type: LedgerEntryType.Commission,
                amount: Math.abs(commission.amount),
                currency: order.currency,
                refType: 'order',
                refId: orderId,
                meta: { kind: 'commission_reversal', actor },
              },
            }),
          ]
        : []),
    ]);
    return { ok: true };
  }

  async sellerFinance(workspaceId: string, currency = 'USD') {
    const account = await this.getOrCreateSellerAccount(workspaceId, currency);
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { accountId: account.id },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const available = await this.sumAccount(account.id);

    const settledAgg = await this.prisma.ledgerEntry.aggregate({
      where: { accountId: account.id, type: LedgerEntryType.Settlement },
      _sum: { amount: true },
    });
    const settled = Math.abs(settledAgg._sum.amount || 0);

    const commissionAgg = await this.prisma.ledgerEntry.aggregate({
      where: {
        accountId: account.id,
        type: LedgerEntryType.Commission,
        amount: { lt: 0 },
      },
      _sum: { amount: true },
    });
    const commissionTotal = Math.abs(commissionAgg._sum.amount || 0);

    const gross = entries
      .filter((e) => e.type === LedgerEntryType.Adjustment && (e.meta as any)?.kind === 'sale_gross')
      .reduce((s, e) => s + e.amount, 0);

    const pendingOrders = await this.prisma.order.findMany({
      where: {
        workspaceId,
        status: { in: [PlatformOrderStatus.Paid, PlatformOrderStatus.Processing] },
      },
      select: { id: true, amount: true, currency: true, status: true },
    });
    const ws = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { commissionOverride: true, commissionRate: true },
    });
    const fee = await this.fees.resolve(workspaceId, 'manual_bank', 1);
    const rate = fee.rate;
    const pending = pendingOrders
      .filter((o) => o.currency === currency)
      .reduce((s, o) => s + o.amount * (1 - rate), 0);

    const settlements = await this.prisma.sellerSettlement.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return {
      currency,
      accountId: account.id,
      commissionRate: rate,
      commissionOverride: Boolean(ws?.commissionOverride),
      gross,
      platformCommission: commissionTotal,
      pending: Math.round(pending * 10000) / 10000,
      available: Math.round(available * 10000) / 10000,
      settled: Math.round(settled * 10000) / 10000,
      ledger: entries,
      settlements,
      note: 'Available is ledger balance (sales − commission − settlements). Pending is unpaid/processing order nets.',
    };
  }

  async workspaceSettlementPreview(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    const finance = await this.sellerFinance(workspaceId);
    return {
      gross: finance.gross,
      commission: finance.platformCommission,
      settleable: finance.available,
      pending: finance.pending,
      settled: finance.settled,
      commissionRate: finance.commissionRate,
      note: finance.note,
    };
  }

  async settleSeller(
    actorUserId: string,
    workspaceId: string,
    amount: number,
    currency = 'USD',
    note?: string,
  ) {
    if (amount <= 0) throw new BadRequestException('amount must be positive');
    const finance = await this.sellerFinance(workspaceId, currency);
    if (amount > finance.available + 1e-9) {
      throw new BadRequestException('Amount exceeds available balance');
    }
    const account = await this.getOrCreateSellerAccount(workspaceId, currency);
    const entry = await this.prisma.ledgerEntry.create({
      data: {
        accountId: account.id,
        type: LedgerEntryType.Settlement,
        amount: -Math.abs(amount),
        currency,
        meta: { kind: 'manual_settlement', actorUserId, note },
      },
    });
    const settlement = await this.prisma.sellerSettlement.create({
      data: {
        workspaceId,
        amount: Math.abs(amount),
        currency,
        note: note || null,
        createdById: actorUserId,
        ledgerEntryId: entry.id,
        meta: { availableBefore: finance.available },
      },
    });
    await this.audit.log({
      actorUserId,
      action: 'seller.settle',
      entityType: 'SellerSettlement',
      entityId: settlement.id,
      meta: { workspaceId, amount, currency },
    });
    await this.events.emit('SettlementCreated', {
      settlementId: settlement.id,
      workspaceId,
      amount,
      currency,
    });
    return { settlement, finance: await this.sellerFinance(workspaceId, currency) };
  }

  async setCommissionRate(actorUserId: string, workspaceId: string, rate: number) {
    if (rate < 0 || rate > 1) throw new BadRequestException('commissionRate must be between 0 and 1');
    const ws = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { commissionRate: rate, commissionOverride: true },
    });
    await this.audit.log({
      actorUserId,
      action: 'workspace.commission_rate',
      entityType: 'Workspace',
      entityId: workspaceId,
      meta: { rate },
    });
    return { workspaceId: ws.id, commissionRate: ws.commissionRate };
  }
}

@Controller('admin/workspaces/:workspaceId/wallet')
@UseGuards(AuthGuard('jwt'))
export class WalletAdminController {
  constructor(
    private readonly wallet: WalletService,
    private readonly access: WorkspaceGuardService,
  ) {}

  @Get('settlement-preview')
  preview(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.wallet.workspaceSettlementPreview(req.user.id, workspaceId);
  }

  @Get('finance')
  async finance(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    await this.access.requireMember(req.user.id, workspaceId);
    return this.wallet.sellerFinance(workspaceId);
  }

  @Get('ledger')
  async ledger(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    await this.access.requireMember(req.user.id, workspaceId);
    const finance = await this.wallet.sellerFinance(workspaceId);
    return { entries: finance.ledger, available: finance.available, currency: finance.currency };
  }
}

@Controller('admin/platform/finance')
@UseGuards(AuthGuard('jwt'))
export class PlatformFinanceController {
  constructor(
    private readonly wallet: WalletService,
    private readonly platform: PlatformService,
  ) {}

  @Get('workspaces/:workspaceId')
  async finance(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    await this.platform.requireSuper(req.user.id);
    return this.wallet.sellerFinance(workspaceId);
  }

  @Post('workspaces/:workspaceId/settle')
  async settle(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { amount: number; currency?: string; note?: string },
  ) {
    await this.platform.requireSuper(req.user.id);
    return this.wallet.settleSeller(
      req.user.id,
      workspaceId,
      Number(body.amount),
      body.currency || 'USD',
      body.note,
    );
  }

  @Post('workspaces/:workspaceId/commission-rate')
  async commission(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { rate: number },
  ) {
    await this.platform.requireSuper(req.user.id);
    return this.wallet.setCommissionRate(req.user.id, workspaceId, Number(body.rate));
  }

  @Post('customers/:customerId/deposit')
  async depositCustomer(
    @Req() req: { user: { id: string } },
    @Param('customerId') customerId: string,
    @Body() body: { amount: number; currency?: string; note?: string },
  ) {
    await this.platform.requireSuper(req.user.id);
    return this.wallet.deposit(customerId, Number(body.amount), body.currency || 'USD', {
      note: body.note,
      actorUserId: req.user.id,
    });
  }
}

@Module({
  imports: [CatalogModule, AuthModule, PlatformModule, PaymentsModule],
  providers: [WalletService],
  controllers: [WalletAdminController, PlatformFinanceController],
  exports: [WalletService],
})
export class WalletModule {}
