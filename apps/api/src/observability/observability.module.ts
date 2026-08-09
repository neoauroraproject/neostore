import { Injectable, Logger, NestMiddleware, Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Request, Response, NextFunction } from 'express';

const SENSITIVE = /password|secret|token|authorization|api[_-]?key|private[_-]?key|cookie/i;

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const incoming = String(req.headers['x-request-id'] || '').trim();
    const requestId = incoming || randomUUID();
    (req as any).requestId = requestId;
    res.setHeader('x-request-id', requestId);

    const started = Date.now();
    res.on('finish', () => {
      const userId = (req as any).user?.id;
      const workspaceId = (req as any).params?.workspaceId;
      const meta = {
        requestId,
        method: req.method,
        path: req.originalUrl?.split('?')[0],
        status: res.statusCode,
        ms: Date.now() - started,
        userId: userId || undefined,
        workspaceId: workspaceId || undefined,
      };
      // Never log bodies/headers that may contain secrets
      this.logger.log(JSON.stringify(meta));
    });
    next();
  }
}

export function redactForLog(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(redactForLog);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE.test(k) ? '[REDACTED]' : redactForLog(v);
  }
  return out;
}

@Module({})
export class ObservabilityModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
