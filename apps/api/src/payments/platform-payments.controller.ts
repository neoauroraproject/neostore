import { Body, Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PlatformPaymentsService } from './platform-payments.service';

@Controller('admin/platform/payments')
@UseGuards(AuthGuard('jwt'))
export class PlatformPaymentsController {
  constructor(private readonly payments: PlatformPaymentsService) {}

  @Get()
  get(@Req() req: { user: { id: string } }) {
    return this.payments.getForSuper(req.user.id);
  }

  @Get('providers')
  providers(@Req() req: { user: { id: string } }) {
    return this.payments.getForSuper(req.user.id);
  }

  @Patch()
  patch(@Req() req: { user: { id: string } }, @Body() body: Record<string, unknown>) {
    return this.payments.patch(req.user.id, body);
  }

  @Patch('providers')
  patchProviders(@Req() req: { user: { id: string } }, @Body() body: Record<string, unknown>) {
    return this.payments.patch(req.user.id, body);
  }

  @Post('providers/platform_crypto/test')
  test(@Req() req: { user: { id: string } }) {
    return this.payments.testProvider(req.user.id);
  }
}
