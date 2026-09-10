import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../auth/audit.service';
import { can, type Permission, assertPermission } from '../auth/rbac';

export type AuthzContext = {
  userId: string;
  workspaceId: string;
  role: Role;
  membershipId?: string;
  isSuperAdmin: boolean;
};

/**
 * Central authorization: membership + scoped permission checks.
 * Never trust client-supplied store access without going through here.
 */
@Injectable()
export class AuthorizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async resolveMember(userId: string, workspaceId: string): Promise<AuthzContext> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'active') throw new NotFoundException('Workspace not found');
    if (user.role === 'customer') throw new ForbiddenException('Insufficient permissions');

    const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (workspace.status === 'suspended' && user.role !== 'super_admin') {
      throw new NotFoundException('Workspace not found');
    }

    if (user.role === 'super_admin') {
      return {
        userId,
        workspaceId,
        role: Role.super_admin,
        isSuperAdmin: true,
      };
    }

    const m = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!m) throw new NotFoundException('Workspace not found');
    return {
      userId,
      workspaceId,
      role: m.role,
      membershipId: m.id,
      isSuperAdmin: false,
    };
  }

  async require(
    userId: string,
    workspaceId: string,
    permission?: Permission,
    opts?: { reason?: string; ip?: string; auditEnter?: boolean },
  ): Promise<AuthzContext> {
    const ctx = await this.resolveMember(userId, workspaceId);
    if (permission) {
      const allowed = can({
        role: ctx.role,
        permission,
        scope: { kind: 'store', workspaceId },
        actingWorkspaceId: workspaceId,
      });
      if (!allowed) {
        assertPermission(ctx.role, permission);
      }
    }
    if (ctx.isSuperAdmin && opts?.auditEnter) {
      await this.audit.logImpersonation({
        actorUserId: userId,
        workspaceId,
        action: 'enter_store',
        reason: opts.reason || 'super_admin_store_access',
        ip: opts.ip,
        meta: { permission: permission || null },
      });
    }
    return ctx;
  }

  async requirePlatform(userId: string, permission?: Permission) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'active' || user.role !== 'super_admin') {
      throw new ForbiddenException('Super admin only');
    }
    if (permission) {
      const allowed = can({
        role: Role.super_admin,
        permission,
        scope: { kind: 'platform' },
      });
      if (!allowed) throw new ForbiddenException(`Missing permission: ${permission}`);
    }
    return user;
  }
}
