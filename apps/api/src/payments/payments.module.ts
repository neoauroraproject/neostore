import { Global, Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { PlatformModule } from '../platform/platform.module';
import { FeeEngineService } from './fee-engine.service';
import { PlatformPaymentsController } from './platform-payments.controller';
import { PlatformPaymentsService } from './platform-payments.service';

@Global()
@Module({
  imports: [AuthModule, PlatformModule, forwardRef(() => BillingModule)],
  providers: [PlatformPaymentsService, FeeEngineService],
  controllers: [PlatformPaymentsController],
  exports: [PlatformPaymentsService, FeeEngineService],
})
export class PaymentsModule {}
