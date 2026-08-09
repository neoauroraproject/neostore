import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async check() {
    const started = Date.now();
    let database: 'up' | 'down' = 'down';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = 'up';
    } catch {
      database = 'down';
    }

    let redis: 'up' | 'down' | 'skipped' = 'skipped';
    const redisUrl = process.env.REDIS_URL || '';
    if (redisUrl) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Redis = require('ioredis');
        const client = new Redis(redisUrl, {
          connectTimeout: 1500,
          maxRetriesPerRequest: 1,
          lazyConnect: true,
        });
        await client.connect();
        const pong = await client.ping();
        await client.quit();
        redis = pong === 'PONG' ? 'up' : 'down';
      } catch {
        redis = 'down';
      }
    }

    const ok = database === 'up';
    return {
      ok,
      status: ok ? 'healthy' : 'degraded',
      version: process.env.NEOSTORE_VERSION || '0.5.0',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - started,
      checks: {
        api: 'up',
        database,
        redis,
      },
    };
  }
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'System health (API + database + optional Redis)' })
  async get() {
    return this.health.check();
  }

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe' })
  live() {
    return { ok: true };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe' })
  async ready() {
    return this.health.check();
  }
}

@Module({
  providers: [HealthService],
  controllers: [HealthController],
  exports: [HealthService],
})
export class HealthModule {}
