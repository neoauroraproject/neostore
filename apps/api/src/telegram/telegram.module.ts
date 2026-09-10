import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  OnModuleInit,
  Param,
  Post,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceGuardService, CatalogModule } from '../catalog/catalog.module';
import { OrdersService, OrdersModule } from '../orders/orders.module';
import { EventBus } from '../extensions/event-bus';
import { ExtensionsModule } from '../extensions/extensions.module';
import { decryptSecret, encryptSecret, telegramApi } from './telegram-crypto';
import { PERMISSIONS } from '../auth/rbac';

@Injectable()
export class TelegramBotService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: WorkspaceGuardService,
    private readonly orders: OrdersService,
    private readonly events: EventBus,
  ) {}

  onModuleInit() {
    this.events.on('OrderCreated', (payload) => this.notifyOrder(payload));
    this.events.on('PaymentCompleted', (payload) => this.notifyOrder(payload));
  }

  async saveSettings(
    userId: string,
    workspaceId: string,
    body: { enabled?: boolean; botToken?: string; welcomeText?: string; adminChatId?: string },
  ) {
    await this.access.requireMember(userId, workspaceId);
    const secret = body.botToken ? Buffer.from(body.botToken).toString('base64url').slice(0, 24) : undefined;
    let botUsername: string | undefined;
    if (body.botToken) {
      try {
        const me = (await telegramApi(body.botToken, 'getMe', {})) as { username?: string };
        botUsername = me.username || undefined;
      } catch {
        /* ignore — token may still be valid for webhooks later */
      }
    }
    return this.prisma.storeProfile.update({
      where: { workspaceId },
      data: {
        telegramBotEnabled: body.enabled,
        telegramBotTokenEnc: body.botToken ? encryptSecret(body.botToken) : undefined,
        telegramWelcomeText: body.welcomeText,
        telegramAdminChatId: body.adminChatId,
        ...(botUsername ? { telegramBotUsername: botUsername } : {}),
        ...(secret ? { telegramWebhookSecret: secret } : {}),
      },
    });
  }

  private async botTokenForWorkspace(workspaceId: string) {
    const store = await this.prisma.storeProfile.findUnique({ where: { workspaceId } });
    const token = decryptSecret(store?.telegramBotTokenEnc);
    if (!token) {
      // Fall back to platform env token
      return process.env.TELEGRAM_BOT_TOKEN || null;
    }
    return token;
  }

  private storefrontBase() {
    return (
      process.env.STOREFRONT_PUBLIC_URL ||
      process.env.STOREFRONT_URL ||
      process.env.PUBLIC_WEB_URL ||
      process.env.PUBLIC_BASE_URL ||
      ''
    ).replace(/\/$/, '');
  }

  private miniAppUrl(slug: string, path = '') {
    const base = this.storefrontBase();
    const p = path.startsWith('/') ? path : path ? `/${path}` : '';
    const url = `${base}/tma/${slug}${p}`;
    return base ? url : `/tma/${slug}${p}`;
  }

  async sendMessage(
    workspaceId: string,
    chatId: string,
    text: string,
    replyMarkup?: Record<string, unknown>,
  ) {
    const token = await this.botTokenForWorkspace(workspaceId);
    if (!token) throw new BadRequestException('Telegram bot token not configured');
    return telegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }

  private async replyAndReturn(
    workspaceId: string,
    chatId: string,
    text: string,
    replyMarkup?: Record<string, unknown>,
  ) {
    if (chatId) {
      try {
        await this.sendMessage(workspaceId, chatId, text, replyMarkup);
      } catch {
        // still return payload for debugging
      }
    }
    return { ok: true, reply: text };
  }

  async miniAppInfo(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    const store = await this.prisma.storeProfile.findUniqueOrThrow({ where: { workspaceId } });
    const url = this.miniAppUrl(store.slug);
    return {
      slug: store.slug,
      miniAppUrl: url,
      webStoreUrl: `${this.storefrontBase()}/${store.slug}`,
      menuButtonHint:
        'In BotFather → Bot Settings → Menu Button → set the Mini App URL above. Catalog in chat and on the website use the same products.',
      botUsername: store.telegramBotUsername || null,
      botEnabled: store.telegramBotEnabled,
    };
  }

  async createSellerLink(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    const linkToken = randomBytes(16).toString('hex');
    const row = await this.prisma.sellerTelegramLink.create({
      data: {
        workspaceId,
        userId,
        chatId: `pending:${linkToken}`,
        linkToken,
        enabled: true,
      },
    });
    const store = await this.prisma.storeProfile.findUnique({ where: { workspaceId } });
    const bot = store?.telegramBotUsername || 'YourBot';
    return {
      ...row,
      deepLink: `https://t.me/${bot.replace(/^@/, '')}?start=link_${linkToken}`,
    };
  }

  async listSellerLinks(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    return this.prisma.sellerTelegramLink.findMany({
      where: { workspaceId, OR: [{ userId }, { userId: null }] },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async notifyOrder(payload: Record<string, unknown>) {
    const orderId = String(payload.orderId || '');
    const workspaceId = String(payload.workspaceId || '');
    if (!orderId || !workspaceId) return;
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { product: true, customer: true, payment: true },
    });
    if (!order) return;
    const store = await this.prisma.storeProfile.findUnique({ where: { workspaceId } });
    if (!store?.telegramBotEnabled) return;
    const links = await this.prisma.sellerTelegramLink.findMany({
      where: { workspaceId, enabled: true, NOT: { chatId: { startsWith: 'pending:' } } },
    });
    const chatIds = new Set<string>();
    for (const l of links) chatIds.add(l.chatId);
    if (store?.telegramAdminChatId) chatIds.add(store.telegramAdminChatId);
    const text = [
      `New order #${order.trackingCode}`,
      `${order.product.name} · ${order.amount} ${order.currency}`,
      `Payment: ${order.payment?.method || '—'} (${order.payment?.status || '—'})`,
      `Customer: ${order.customer.name || order.customer.email || 'Customer'}`,
    ].join('\n');

    let sent = 0;
    for (const chatId of chatIds) {
      try {
        await this.sendMessage(workspaceId, chatId, text);
        sent += 1;
      } catch {
        // continue other chats
      }
    }
    await this.prisma.orderTimelineEvent.create({
      data: {
        orderId,
        status: 'TELEGRAM_NOTIFY',
        message: sent
          ? `Telegram notice sent to ${sent} chat(s)`
          : `Telegram notice failed (token/chats). Queued text: ${text.slice(0, 120)}`,
        actor: 'system',
      },
    });
  }

  async webhook(slug: string, secret: string, update: Record<string, unknown>) {
    const store = await this.prisma.storeProfile.findUnique({ where: { slug } });
    if (!store || store.telegramWebhookSecret !== secret) {
      throw new BadRequestException('Invalid webhook');
    }
    const message = update.message as { text?: string; chat?: { id: number } } | undefined;
    const callback = update.callback_query as
      | { data?: string; message?: { chat?: { id: number } } }
      | undefined;
    const text = message?.text || '';
    const chatId = String(message?.chat?.id || callback?.message?.chat?.id || '');

    if (text.startsWith('/admin') || text.startsWith('/setadmin')) {
      await this.prisma.storeProfile.update({
        where: { id: store.id },
        data: { telegramAdminChatId: chatId },
      });
      return this.replyAndReturn(store.workspaceId, chatId, 'Admin chat bound');
    }

    if (text.startsWith('/start') || text.startsWith('/menu') || text === '/help') {
      const payload = text.replace(/^\/start\s*/, '').trim();
      if (payload.startsWith('link_')) {
        const token = payload.slice('link_'.length);
        const link = await this.prisma.sellerTelegramLink.findUnique({ where: { linkToken: token } });
        if (link && link.workspaceId === store.workspaceId) {
          await this.prisma.sellerTelegramLink.update({
            where: { id: link.id },
            data: { chatId, enabled: true },
          });
          return this.replyAndReturn(
            store.workspaceId,
            chatId,
            'Seller Telegram linked for order notifications.',
          );
        }
      }
      const welcome =
        store.telegramWelcomeText ||
        `Welcome to ${store.title}\n\nSame catalog as the website.\n\n/products — browse\n/categories — categories\nOr open the Mini App below.`;
      return this.replyAndReturn(store.workspaceId, chatId, welcome, {
        inline_keyboard: [
          [{ text: 'Open shop', web_app: { url: this.miniAppUrl(store.slug) } }],
        ],
      });
    }

    if (text.startsWith('/products') || text.startsWith('/catalog')) {
      const products = await this.prisma.product.findMany({
        where: { workspaceId: store.workspaceId, visible: true, status: 'active' },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        take: 12,
      });
      if (!products.length) {
        return this.replyAndReturn(store.workspaceId, chatId, 'No products available right now.');
      }
      const lines = products.map(
        (p, i) =>
          `${i + 1}. ${p.name} — $${Number(p.priceUsd).toFixed(2)}\n   /buy_${p.id.slice(0, 8)}`,
      );
      const rows = products.slice(0, 6).map((p) => [
        {
          text: p.name.slice(0, 32),
          web_app: { url: this.miniAppUrl(store.slug, `/p/${p.id}`) },
        },
      ]);
      rows.push([{ text: 'Open full shop', web_app: { url: this.miniAppUrl(store.slug) } }]);
      return this.replyAndReturn(
        store.workspaceId,
        chatId,
        `Catalog (same as website)\n\n${lines.join('\n\n')}`,
        { inline_keyboard: rows },
      );
    }

    if (text.startsWith('/categories')) {
      const cats = await this.prisma.category.findMany({
        where: { workspaceId: store.workspaceId, visible: true, enabled: true },
        orderBy: { sortOrder: 'asc' },
        take: 20,
      });
      const msg = cats.length
        ? cats.map((c) => `• ${c.name}`).join('\n')
        : 'No categories yet.';
      return this.replyAndReturn(store.workspaceId, chatId, msg, {
        inline_keyboard: [
          [{ text: 'Browse in Mini App', web_app: { url: this.miniAppUrl(store.slug, '/browse') } }],
        ],
      });
    }

    if (text.startsWith('/buy_')) {
      const prefix = text.slice('/buy_'.length).trim();
      const product = await this.prisma.product.findFirst({
        where: {
          workspaceId: store.workspaceId,
          visible: true,
          id: { startsWith: prefix },
        },
      });
      if (!product) {
        return this.replyAndReturn(store.workspaceId, chatId, 'Product not found. Try /products');
      }
      return this.replyAndReturn(
        store.workspaceId,
        chatId,
        `${product.name}\n$${Number(product.priceUsd).toFixed(2)}\n\nOpen checkout in the Mini App (same product as the website).`,
        {
          inline_keyboard: [
            [
              {
                text: 'Buy in Mini App',
                web_app: { url: this.miniAppUrl(store.slug, `/checkout?product=${product.id}`) },
              },
            ],
            [
              {
                text: 'View product',
                web_app: { url: this.miniAppUrl(store.slug, `/p/${product.id}`) },
              },
            ],
          ],
        },
      );
    }

    if (callback?.data?.startsWith('approve:')) {
      const orderId = callback.data.slice('approve:'.length);
      await this.orders.approve('telegram', store.workspaceId, orderId);
      return this.replyAndReturn(store.workspaceId, chatId, `Approved ${orderId}`);
    }
    if (callback?.data?.startsWith('reject:')) {
      const orderId = callback.data.slice('reject:'.length);
      await this.orders.reject('telegram', store.workspaceId, orderId, 'Rejected via Telegram');
      return this.replyAndReturn(store.workspaceId, chatId, `Rejected ${orderId}`);
    }

    return { ok: true };
  }

  async broadcast(
    userId: string,
    workspaceId: string,
    body: { text: string; audience: 'all' | 'with_service' | 'without_service' },
  ) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.TELEGRAM_MANAGE);
    const customers = await this.prisma.customer.findMany({
      where: { workspaceId, telegramUserId: { not: null } },
      include: { entitlements: true },
    });
    const now = Date.now();
    let recipients = customers;
    if (body.audience === 'with_service') {
      recipients = customers.filter((c) =>
        c.entitlements.some((e) => e.enable && (!e.expiresAt || e.expiresAt.getTime() > now)),
      );
    }
    if (body.audience === 'without_service') {
      recipients = customers.filter(
        (c) => !c.entitlements.some((e) => e.enable && (!e.expiresAt || e.expiresAt.getTime() > now)),
      );
    }
    let sent = 0;
    let failed = 0;
    for (const c of recipients) {
      const chatId = String(c.telegramUserId || '');
      if (!chatId) continue;
      try {
        await this.sendMessage(workspaceId, chatId, body.text);
        sent += 1;
      } catch {
        failed += 1;
      }
    }
    return {
      ok: true,
      audience: body.audience,
      recipientCount: recipients.length,
      sent,
      failed,
      preview: body.text.slice(0, 200),
    };
  }
}

@Controller('admin/workspaces/:workspaceId/telegram')
@UseGuards(AuthGuard('jwt'))
export class TelegramAdminController {
  constructor(private readonly tg: TelegramBotService) {}

  @Get('mini-app')
  miniApp(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.tg.miniAppInfo(req.user.id, workspaceId);
  }

  @Post()
  save(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { enabled?: boolean; botToken?: string; welcomeText?: string; adminChatId?: string },
  ) {
    return this.tg.saveSettings(req.user.id, workspaceId, body);
  }

  @Post('broadcast')
  broadcast(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { text: string; audience: 'all' | 'with_service' | 'without_service' },
  ) {
    return this.tg.broadcast(req.user.id, workspaceId, body);
  }

  @Get('links')
  links(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.tg.listSellerLinks(req.user.id, workspaceId);
  }

  @Post('links')
  createLink(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.tg.createSellerLink(req.user.id, workspaceId);
  }
}

@Controller('store/telegram/webhook')
export class TelegramWebhookController {
  constructor(private readonly tg: TelegramBotService) {}

  @Post(':slug/:secret')
  hook(
    @Param('slug') slug: string,
    @Param('secret') secret: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.tg.webhook(slug, secret, body);
  }
}

@Module({
  imports: [CatalogModule, OrdersModule, ExtensionsModule],
  providers: [TelegramBotService],
  controllers: [TelegramAdminController, TelegramWebhookController],
  exports: [TelegramBotService],
})
export class TelegramModule {}
