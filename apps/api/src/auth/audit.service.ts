import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: {
    actorUserId?: string | null;
    actorType?: string;
    workspaceId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    meta?: Record<string, unknown>;
    ip?: string | null;
    userAgent?: string | null;
  }) {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorUserId: input.actorUserId || null,
          actorType: input.actorType || 'user',
          workspaceId: input.workspaceId || null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId || null,
          before: (input.before || undefined) as Prisma.InputJsonValue | undefined,
          after: (input.after || undefined) as Prisma.InputJsonValue | undefined,
          meta: (input.meta || {}) as object,
          ip: input.ip || null,
          userAgent: input.userAgent || null,
        },
      });
    } catch {
      // never fail primary action on audit write
    }
  }

  /** Super Admin entering or acting inside a seller store context. */
  async logImpersonation(input: {
    actorUserId: string;
    workspaceId: string;
    action: string;
    entityType?: string;
    entityId?: string | null;
    reason?: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    meta?: Record<string, unknown>;
    ip?: string | null;
    userAgent?: string | null;
  }) {
    return this.log({
      actorUserId: input.actorUserId,
      actorType: 'super_admin',
      workspaceId: input.workspaceId,
      action: input.action.startsWith('impersonation.') ? input.action : `impersonation.${input.action}`,
      entityType: input.entityType || 'Workspace',
      entityId: input.entityId || input.workspaceId,
      before: input.before,
      after: input.after,
      meta: { reason: input.reason, ...(input.meta || {}) },
      ip: input.ip,
      userAgent: input.userAgent,
    });
  }
}
