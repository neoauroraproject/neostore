import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: {
    actorUserId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    meta?: Record<string, unknown>;
    ip?: string | null;
  }) {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorUserId: input.actorUserId || null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId || null,
          meta: (input.meta || {}) as object,
          ip: input.ip || null,
        },
      });
    } catch {
      // never fail primary action on audit write
    }
  }
}
