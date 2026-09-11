import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { DeliveryMode, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ExtensionHost } from '../extensions/extension-host';
import { EventBus } from '../extensions/event-bus';
import { resolveStoreTheme } from '../theme/resolve-helpers';
import { assertPermission, can, type Permission, PERMISSIONS } from '../auth/rbac';
import { BillingModule } from '../billing/billing.module';
import { PlansService } from '../billing/plans.service';
import { ProductPolicyModule, ProductPolicyService } from '../policy/product-policy.module';
import { PlatformPaymentsService } from '../payments/platform-payments.service';
import { PaymentsModule } from '../payments/payments.module';
import { PLATFORM_CRYPTO_ID, PLATFORM_CRYPTO_METHOD } from '../payments/platform-payments.types';

@Injectable()
export class WorkspaceGuardService {
  constructor(private readonly prisma: PrismaService) {}

  async requireMember(userId: string, workspaceId: string, permission?: Permission) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'active') throw new NotFoundException('Workspace not found');
    if (user.role === 'customer') throw new ForbiddenException('Insufficient permissions');

    const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (workspace.status === 'suspended' && user.role !== 'super_admin') {
      throw new NotFoundException('Workspace not found');
    }

    if (user.role === 'super_admin') {
      if (
        permission &&
        !can({
          role: Role.super_admin,
          permission,
          scope: { kind: 'store', workspaceId },
          actingWorkspaceId: workspaceId,
        })
      ) {
        assertPermission(Role.super_admin, permission);
      }
      return {
        id: 'platform',
        workspaceId,
        userId,
        role: Role.super_admin,
      };
    }

    const m = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!m) throw new NotFoundException('Workspace not found');
    if (
      permission &&
      !can({
        role: m.role,
        permission,
        scope: { kind: 'store', workspaceId },
      })
    ) {
      assertPermission(m.role, permission);
    }
    return m;
  }
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly host: ExtensionHost,
    private readonly events: EventBus,
    private readonly access: WorkspaceGuardService,
    private readonly policy: ProductPolicyService,
    @Inject(forwardRef(() => PlansService)) private readonly plans: PlansService,
    @Inject(forwardRef(() => PlatformPaymentsService)) private readonly platformPayments: PlatformPaymentsService,
  ) {}

  async dashboard(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    const settledStatuses = ['Completed', 'Delivered'] as const;
    const pendingStatuses = ['PendingPayment', 'Paid', 'Processing'] as const;

    const [products, orders, customers, revenue, pendingAgg, recentOrders, topProductGroups, store] =
      await Promise.all([
        this.prisma.product.count({ where: { workspaceId } }),
        this.prisma.order.count({ where: { workspaceId } }),
        this.prisma.customer.count({ where: { workspaceId } }),
        this.prisma.order.aggregate({
          where: { workspaceId, status: { in: [...settledStatuses] } },
          _sum: { amount: true },
        }),
        this.prisma.order.aggregate({
          where: { workspaceId, status: { in: [...pendingStatuses] } },
          _sum: { amount: true },
        }),
        this.prisma.order.findMany({
          where: { workspaceId },
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: {
            id: true,
            trackingCode: true,
            amount: true,
            currency: true,
            status: true,
            createdAt: true,
            product: { select: { id: true, name: true } },
            customer: { select: { id: true, email: true, name: true } },
          },
        }),
        this.prisma.order.groupBy({
          by: ['productId'],
          where: { workspaceId, status: { in: [...settledStatuses] } },
          _sum: { amount: true },
          _count: { _all: true },
          orderBy: { _sum: { amount: 'desc' } },
          take: 5,
        }),
        this.prisma.storeProfile.findUnique({ where: { workspaceId } }),
      ]);

    const productIds = topProductGroups.map((g) => g.productId);
    const productRows = productIds.length
      ? await this.prisma.product.findMany({
          where: { id: { in: productIds } },
          select: { id: true, name: true, imageUrl: true },
        })
      : [];
    const productMap = new Map(productRows.map((p) => [p.id, p]));

    const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    const gross = revenue._sum.amount || 0;
    const commissionRate = Number(workspace?.commissionRate ?? 0.1);
    const commission = gross * commissionRate;
    const availableBalance = gross - commission;
    const pendingBalance = pendingAgg._sum.amount || 0;

    const branding = (store?.branding || {}) as Record<string, unknown>;
    const logoUrl = String(branding.logoUrl || '');
    const themePublished = Boolean(store?.themePublishedAt);
    const paymentEnabled = await this.prisma.workspaceExtension.count({
      where: { workspaceId, enabled: true, extension: { type: 'payment_gateway' } },
    });
    const domainActive = await this.prisma.storeDomain.count({
      where: { workspaceId, status: 'active' },
    });
    const launch = {
      logo: Boolean(logoUrl),
      theme: themePublished || Boolean(store?.themeId),
      payment: paymentEnabled > 0,
      product: products > 0,
      telegram: Boolean(store?.telegramBotEnabled && store?.telegramBotTokenEnc),
      domain: domainActive > 0,
      published: Boolean(store?.enabled),
    };
    const requiredDone = launch.logo && launch.theme && launch.payment && launch.product && launch.published;
    const launchProgress = {
      ...launch,
      optionalTelegram: launch.telegram,
      optionalDomain: launch.domain,
      ready: requiredDone,
      stepsComplete: [launch.logo, launch.theme, launch.payment, launch.product, launch.published].filter(Boolean)
        .length,
      stepsTotal: 5,
    };

    return {
      products,
      orders,
      customers,
      revenue: gross,
      slug: store?.slug,
      launch: launchProgress,
      wallet: {
        availableBalance,
        pendingBalance,
        gross,
        commission,
        commissionRate,
        note: 'Snapshot from delivered/completed orders − workspace commissionRate; see Wallet for ledger truth',
      },
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        code: o.trackingCode,
        amount: o.amount,
        currency: o.currency,
        status: o.status,
        createdAt: o.createdAt,
        productName: o.product?.name,
        customerLabel: o.customer?.name || o.customer?.email || 'Customer',
      })),
      topProducts: topProductGroups.map((g) => ({
        productId: g.productId,
        name: productMap.get(g.productId)?.name || 'Product',
        imageUrl: productMap.get(g.productId)?.imageUrl || null,
        orders: g._count._all,
        revenue: g._sum.amount || 0,
      })),
    };
  }

  async getProfile(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    return this.prisma.storeProfile.findUniqueOrThrow({ where: { workspaceId } });
  }

  async updateProfile(userId: string, workspaceId: string, data: Record<string, unknown>) {
    await this.access.requireMember(userId, workspaceId);
    let branding = data.branding as object | undefined;
    if (data.whiteLabel !== undefined) {
      const current = await this.prisma.storeProfile.findUnique({
        where: { workspaceId },
        select: { branding: true },
      });
      const prev = (current?.branding || {}) as Record<string, unknown>;
      const canWhiteLabel = await this.plans.hasPlanFeature(workspaceId, 'white_label');
      branding = {
        ...prev,
        ...((data.branding as object) || {}),
        whiteLabel: canWhiteLabel ? Boolean(data.whiteLabel) : false,
      };
    }
    return this.prisma.storeProfile.update({
      where: { workspaceId },
      data: {
        title: data.title as string | undefined,
        description: data.description as string | undefined,
        enabled: data.enabled as boolean | undefined,
        defaultCurrency: data.defaultCurrency as string | undefined,
        paymentConfig: data.paymentConfig as object | undefined,
        autoDeliverEnabled: data.autoDeliverEnabled as boolean | undefined,
        autoDeliverDelayMinutes: data.autoDeliverDelayMinutes as number | undefined,
        telegramBotEnabled: data.telegramBotEnabled as boolean | undefined,
        telegramWelcomeText: data.telegramWelcomeText as string | undefined,
        telegramAdminChatId: data.telegramAdminChatId as string | undefined,
        homepageConfig: data.homepageConfig as object | undefined,
        branding,
        themeId: data.themeId as string | undefined,
        themeConfig: data.themeConfig as object | undefined,
        deliverySchedule: data.deliverySchedule as object | undefined,
        manualDeliverSlaMinutes:
          data.manualDeliverSlaMinutes != null ? Number(data.manualDeliverSlaMinutes) : undefined,
      },
    });
  }

  async listCategories(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    return this.prisma.category.findMany({
      where: { workspaceId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async createCategory(
    userId: string,
    workspaceId: string,
    body: { name: string; description?: string; icon?: string },
  ) {
    await this.access.requireMember(userId, workspaceId);
    if (!body.name?.trim()) throw new BadRequestException('name required');
    return this.prisma.category.create({
      data: {
        workspaceId,
        name: body.name.trim(),
        description: body.description,
        icon: body.icon || null,
      },
    });
  }

  async updateCategory(userId: string, workspaceId: string, id: string, body: Record<string, unknown>) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.CATALOG_MANAGE);
    const result = await this.prisma.category.updateMany({
      where: { id, workspaceId },
      data: {
        name: body.name as string | undefined,
        description: body.description as string | undefined,
        icon: body.icon !== undefined ? ((body.icon as string) || null) : undefined,
        sortOrder: body.sortOrder as number | undefined,
        visible: body.visible as boolean | undefined,
        enabled: body.enabled as boolean | undefined,
      },
    });
    if (!result.count) throw new NotFoundException('Category not found');
    return this.prisma.category.findFirstOrThrow({ where: { id, workspaceId } });
  }

  async deleteCategory(userId: string, workspaceId: string, id: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.CATALOG_MANAGE);
    const result = await this.prisma.category.deleteMany({ where: { id, workspaceId } });
    if (!result.count) throw new NotFoundException('Category not found');
    return { ok: true };
  }

  async listBlueprints(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    return this.prisma.fulfillmentBlueprint.findMany({ where: { workspaceId } });
  }

  async createBlueprint(
    userId: string,
    workspaceId: string,
    body: { name: string; providerType: string; providerConfig?: object },
  ) {
    await this.access.requireMember(userId, workspaceId);
    const delivery = this.host.getDelivery(body.providerType);
    if (!delivery && !body.providerType.startsWith('neostore.delivery.')) {
      // allow known ids
      const known = this.host.list('delivery_provider').some((e) => e.id === body.providerType);
      if (!known) throw new BadRequestException('Unknown delivery provider extension');
    }
    return this.prisma.fulfillmentBlueprint.create({
      data: {
        workspaceId,
        name: body.name,
        providerType: body.providerType,
        providerConfig: body.providerConfig || {},
      },
    });
  }

  async listProducts(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    return this.prisma.product.findMany({
      where: { workspaceId },
      include: { category: true, blueprint: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createProduct(userId: string, workspaceId: string, body: Record<string, unknown>) {
    await this.access.requireMember(userId, workspaceId);
    const type = String(body.type || 'Digital');
    const typeExt = this.host.getProductType(type);
    if (!typeExt) throw new BadRequestException(`Unsupported product type: ${type}`);
    const validation =
      typeExt.validateFields?.((body.typeFields as Record<string, unknown>) || {}) || { ok: true };
    if (!validation.ok) throw new BadRequestException(validation.errors?.join(', ') || 'Invalid fields');

    const category = await this.prisma.category.findFirst({
      where: { id: String(body.categoryId), workspaceId },
    });
    if (!category) throw new BadRequestException('category not found');

    const decision = await this.policy.ensureAllowed({
      name: String(body.name || ''),
      type,
      categoryName: category.name,
    });

    const deliveryMode = (body.deliveryMode as DeliveryMode) || DeliveryMode.instant;
    const blueprint = await this.prisma.fulfillmentBlueprint.findFirst({
      where: { id: String(body.blueprintId), workspaceId },
    });
    if (!blueprint) throw new BadRequestException('blueprint not found');

    let stockUnlimited = body.stockUnlimited !== false;
    let stockCount = Number(body.stockCount || 0);
    if (deliveryMode === DeliveryMode.instant) {
      if (blueprint.providerType !== 'neostore.delivery.entitlement_code') {
        throw new BadRequestException('Instant delivery requires entitlement_code blueprint');
      }
      const cfg = (blueprint.providerConfig || {}) as { poolId?: string };
      if (!cfg.poolId) {
        throw new BadRequestException('Instant delivery requires blueprint providerConfig.poolId');
      }
      stockUnlimited = false;
      stockCount = await this.prisma.inventoryItem.count({
        where: { poolId: cfg.poolId, used: false },
      });
    }

    const status = decision.action === 'review' ? 'pending_review' : 'active';

    const product = await this.prisma.product.create({
      data: {
        workspaceId,
        categoryId: String(body.categoryId),
        blueprintId: String(body.blueprintId),
        name: String(body.name),
        description: (body.description as string) || null,
        type,
        deliveryMode,
        priceUsd: Number(body.priceUsd || 0),
        priceToman: body.priceToman != null ? Number(body.priceToman) : null,
        quotaUnits: BigInt(Number(body.quotaUnits || 0)),
        durationDays: Number(body.durationDays || 30),
        status,
        badge: (body.badge as string) || null,
        featured: Boolean(body.featured),
        visible: body.visible !== false && status === 'active',
        renewable: body.renewable !== false,
        stockUnlimited,
        stockCount,
        imageUrl: (body.imageUrl as string) || null,
        deliverWithinMinutes:
          body.deliverWithinMinutes != null ? Number(body.deliverWithinMinutes) : null,
        priceBase: String(body.priceBase || 'USD'),
        acceptedAssets: (body.acceptedAssets as object) || [],
        typeFields: (body.typeFields as object) || {},
      },
    });
    await this.events.emit('ProductUpdated', { productId: product.id, workspaceId, action: 'create' });
    return { ...product, policy: decision };
  }

  async updateProduct(userId: string, workspaceId: string, id: string, body: Record<string, unknown>) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.CATALOG_MANAGE);
    const existing = await this.prisma.product.findFirst({
      where: { id, workspaceId },
      include: { category: true },
    });
    if (!existing) throw new NotFoundException('Product not found');
    if (body.name != null || body.type != null) {
      await this.policy.ensureAllowed({
        name: String(body.name ?? existing.name),
        type: String(body.type ?? existing.type),
        categoryName: existing.category?.name,
      });
    }
    const product = await this.prisma.product.update({
      where: { id },
      data: {
        name: body.name as string | undefined,
        description: body.description as string | undefined,
        priceUsd: body.priceUsd != null ? Number(body.priceUsd) : undefined,
        priceToman: body.priceToman != null ? Number(body.priceToman) : undefined,
        visible: body.visible as boolean | undefined,
        featured: body.featured as boolean | undefined,
        status: body.status as string | undefined,
        stockCount: body.stockCount != null ? Number(body.stockCount) : undefined,
        stockUnlimited: body.stockUnlimited as boolean | undefined,
        imageUrl: body.imageUrl !== undefined ? ((body.imageUrl as string) || null) : undefined,
        deliveryMode: body.deliveryMode as DeliveryMode | undefined,
        deliverWithinMinutes:
          body.deliverWithinMinutes != null ? Number(body.deliverWithinMinutes) : undefined,
        priceBase: body.priceBase != null ? String(body.priceBase) : undefined,
        acceptedAssets: body.acceptedAssets != null ? (body.acceptedAssets as object) : undefined,
        blueprintId: body.blueprintId != null ? String(body.blueprintId) : undefined,
        categoryId: body.categoryId != null ? String(body.categoryId) : undefined,
      },
    });
    await this.events.emit('ProductUpdated', { productId: id, workspaceId, action: 'update' });
    return product;
  }

  async deleteProduct(userId: string, workspaceId: string, id: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.CATALOG_MANAGE);
    const result = await this.prisma.product.deleteMany({ where: { id, workspaceId } });
    if (!result.count) throw new NotFoundException('Product not found');
    return { ok: true };
  }

  async publicCatalog(slug: string) {
    const store = await this.prisma.storeProfile.findUnique({
      where: { slug },
    });
    if (!store?.enabled) throw new NotFoundException('Store not found');
    return this.catalogPayload(store);
  }

  /** Resolve tenant by custom domain Host header (active domains only). */
  async publicCatalogByHost(hostnameRaw: string) {
    const hostname = String(hostnameRaw || '')
      .trim()
      .toLowerCase()
      .replace(/:\d+$/, '')
      .replace(/\.$/, '');
    if (!hostname) throw new NotFoundException('Store not found');
    const domain = await this.prisma.storeDomain.findFirst({
      where: { hostname, status: 'active' },
    });
    if (!domain) throw new NotFoundException('Store not found');
    const store = await this.prisma.storeProfile.findUnique({
      where: { workspaceId: domain.workspaceId },
    });
    if (!store?.enabled) throw new NotFoundException('Store not found');
    return this.catalogPayload(store);
  }

  /** Primary shop for domain root when STORE_SLUG is empty. */
  async publicPrimaryCatalog() {
    const store = await this.prisma.storeProfile.findFirst({
      where: { enabled: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!store) throw new NotFoundException('Store not found');
    return this.catalogPayload(store);
  }

  private async catalogPayload(store: {
    workspaceId: string;
    title: string;
    slug: string;
    description: string | null;
    defaultCurrency: string;
    paymentConfig: unknown;
    homepageConfig?: unknown;
    branding?: unknown;
    themeId?: string | null;
    themeConfig?: unknown;
    themeDraft?: unknown;
    manualDeliverSlaMinutes?: number;
  }) {
    const [categories, products, platform] = await Promise.all([
      this.prisma.category.findMany({
        where: { workspaceId: store.workspaceId, visible: true, enabled: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.product.findMany({
        where: { workspaceId: store.workspaceId, visible: true, status: 'active' },
        include: { category: true },
        orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }],
      }),
      this.prisma.platformSettings.findUnique({ where: { id: 'default' } }),
    ]);
    const platformValue = (platform?.value || {}) as {
      cryptoAssets?: unknown[];
      fxBase?: string;
      googleOAuth?: { enabledForCustomers?: boolean; clientId?: string };
    };
    const checkoutMethods = await this.listCheckoutMethods(store.workspaceId);
    const homepageConfig = {
      ...((store.homepageConfig || {}) as object),
      ...((store.themeConfig || {}) as object),
    };
    const theme = resolveStoreTheme(store, 'published');
    const branding = (store.branding || {}) as Record<string, unknown>;
    const whiteLabel =
      Boolean(branding.whiteLabel) &&
      (await this.plans.hasPlanFeature(store.workspaceId, 'white_label'));
    return {
      store: {
        title: store.title,
        slug: store.slug,
        description: store.description,
        defaultCurrency: store.defaultCurrency,
        paymentConfig: store.paymentConfig,
        homepageConfig,
        branding: { ...branding, whiteLabel },
        whiteLabel,
        poweredByNeoStore: !whiteLabel,
        themeId: store.themeId || 'neostore.theme.marketplace',
        theme: {
          id: theme.id,
          version: theme.version,
          name: theme.name,
          config: theme.config,
          cssVars: theme.cssVars,
          sections: theme.sections,
          layouts: theme.layouts,
        },
        manualDeliverSlaMinutes: store.manualDeliverSlaMinutes ?? 60,
        workspaceId: store.workspaceId,
        cryptoAssets: platformValue.cryptoAssets || [],
        fxBase: platformValue.fxBase || 'USD',
        googleAuthEnabled: Boolean(
          platformValue.googleOAuth?.enabledForCustomers && platformValue.googleOAuth?.clientId,
        ),
      },
      categories,
      products: products.map((p) => ({
        ...p,
        quotaUnits: p.quotaUnits.toString(),
      })),
      productTypes: this.host.list('product_type'),
      checkoutMethods,
      paymentGateways: checkoutMethods.map((m) => ({
        id: m.gatewayId,
        name: m.name,
        type: 'payment_gateway',
      })),
    };
  }

  /** Public checkout method list with payee details. */
  private async listCheckoutMethods(workspaceId: string) {
    const methodToGateway: Record<string, string> = {
      manual_bank: 'neostore.payment.manual_bank',
      manual_crypto: 'neostore.payment.manual_crypto',
      cryptomus: 'neostore.payment.cryptomus',
      nowpayments: 'neostore.payment.nowpayments',
      telegram_stars: 'neostore.payment.telegram_stars',
      platform_crypto: PLATFORM_CRYPTO_ID,
    };
    const methods = this.host.listEnabledPayments(workspaceId).map((g) => {
      const id = g.id;
      const method =
        Object.entries(methodToGateway).find(([, gid]) => gid === id)?.[0] ||
        id.replace(/^neostore\.payment\./, '');
      const settings = (this.host.context(workspaceId, id).settings || {}) as Record<string, unknown>;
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
    return this.platformPayments.decorateCheckoutMethods(workspaceId, methods);
  }
}

@Controller('admin/workspaces/:workspaceId')
@UseGuards(AuthGuard('jwt'))
export class CatalogAdminController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('dashboard')
  dashboard(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.catalog.dashboard(req.user.id, workspaceId);
  }

  @Get('profile')
  profile(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.catalog.getProfile(req.user.id, workspaceId);
  }

  @Patch('profile')
  updateProfile(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalog.updateProfile(req.user.id, workspaceId, body);
  }

  @Get('categories')
  categories(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.catalog.listCategories(req.user.id, workspaceId);
  }

  @Post('categories')
  createCategory(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { name: string; description?: string; icon?: string },
  ) {
    return this.catalog.createCategory(req.user.id, workspaceId, body);
  }

  @Patch('categories/:id')
  updateCategory(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalog.updateCategory(req.user.id, workspaceId, id, body);
  }

  @Delete('categories/:id')
  deleteCategory(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.catalog.deleteCategory(req.user.id, workspaceId, id);
  }

  @Get('blueprints')
  blueprints(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.catalog.listBlueprints(req.user.id, workspaceId);
  }

  @Post('blueprints')
  createBlueprint(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { name: string; providerType: string; providerConfig?: object },
  ) {
    return this.catalog.createBlueprint(req.user.id, workspaceId, body);
  }

  @Get('products')
  products(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.catalog.listProducts(req.user.id, workspaceId);
  }

  @Post('products')
  createProduct(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalog.createProduct(req.user.id, workspaceId, body);
  }

  @Patch('products/:id')
  updateProduct(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.catalog.updateProduct(req.user.id, workspaceId, id, body);
  }

  @Delete('products/:id')
  deleteProduct(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.catalog.deleteProduct(req.user.id, workspaceId, id);
  }
}

@Controller('public')
export class CatalogPublicController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  getPrimaryCatalog(@Req() req: { headers?: Record<string, string | string[] | undefined> }) {
    const hostRaw = req.headers?.['x-forwarded-host'] || req.headers?.host || '';
    const host = String(Array.isArray(hostRaw) ? hostRaw[0] : hostRaw)
      .split(',')[0]
      .trim()
      .toLowerCase()
      .replace(/:\d+$/, '');
    const platformHost = String(process.env.DOMAIN || '')
      .toLowerCase()
      .replace(/:\d+$/, '');
    if (host && platformHost && host !== platformHost && !host.endsWith(`.${platformHost}`)) {
      return this.catalog.publicCatalogByHost(host).catch(() => this.catalog.publicPrimaryCatalog());
    }
    return this.catalog.publicPrimaryCatalog();
  }

  @Get('by-host')
  byHost(@Query('host') host?: string, @Req() req?: { headers?: Record<string, string | string[] | undefined> }) {
    const hostRaw = host || req?.headers?.['x-forwarded-host'] || req?.headers?.host || '';
    return this.catalog.publicCatalogByHost(String(Array.isArray(hostRaw) ? hostRaw[0] : hostRaw));
  }

  @Get(':slug')
  getPublicCatalog(@Param('slug') slug: string) {
    return this.catalog.publicCatalog(slug);
  }
}

@Module({
  imports: [ProductPolicyModule, forwardRef(() => BillingModule), forwardRef(() => PaymentsModule)],
  providers: [CatalogService, WorkspaceGuardService],
  controllers: [CatalogAdminController, CatalogPublicController],
  exports: [CatalogService, WorkspaceGuardService],
})
export class CatalogModule {}
