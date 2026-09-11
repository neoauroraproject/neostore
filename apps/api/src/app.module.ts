import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.service';
import { ExtensionsModule } from './extensions/extensions.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { OrdersModule } from './orders/orders.module';
import { PortalModule } from './portal/portal.module';
import { WalletModule } from './wallet/wallet.module';
import { TelegramModule } from './telegram/telegram.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { MediaModule } from './media/media.module';
import { InventoryModule } from './inventory/inventory.module';
import { PlatformModule } from './platform/platform.module';
import { MailerModule } from './mailer/mailer.module';
import { TicketsModule } from './tickets/tickets.module';
import { GoogleOAuthModule } from './oauth/google-oauth.module';
import { SellersAdminModule } from './sellers/sellers-admin.module';
import { ThemeModule } from './theme/theme.module';
import { HealthModule } from './health/health.module';
import { ObservabilityModule } from './observability/observability.module';
import { NotificationsModule } from './notifications/notifications.module';
import { DomainsModule } from './domains/domains.module';
import { BillingModule } from './billing/billing.module';
import { PaymentsModule } from './payments/payments.module';
import { DeveloperModule } from './developer/developer.module';
import { ProductPolicyModule } from './policy/product-policy.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ObservabilityModule,
    PrismaModule,
    ExtensionsModule,
    AuthModule,
    BillingModule,
    PaymentsModule,
    DeveloperModule,
    ProductPolicyModule,
    CatalogModule,
    OrdersModule,
    PortalModule,
    WalletModule,
    TelegramModule,
    AnalyticsModule,
    MediaModule,
    InventoryModule,
    PlatformModule,
    MailerModule,
    TicketsModule,
    GoogleOAuthModule,
    SellersAdminModule,
    ThemeModule,
    HealthModule,
    NotificationsModule,
    DomainsModule,
  ],
})
export class AppModule {}