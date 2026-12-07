import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BusinessScopeService } from '../../common/business-scope.service';
import type { AuthenticatedUser } from '../../common/access-control';

@Injectable()
export class BusinessAuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly businessScope: BusinessScopeService,
  ) {}

  async list(
    user: AuthenticatedUser,
    query: { entityType?: string; limit?: number },
  ) {
    const businessId = await this.businessScope.resolveBusinessId(user.id);
    const take = Math.min(Math.max(Number(query.limit) || 100, 1), 200);

    const rows = await this.prisma.auditLog.findMany({
      where: {
        businessId,
        ...(query.entityType && query.entityType !== 'all'
          ? { entityType: query.entityType }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });

    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      actorRole: row.actorRole,
      createdAt: row.createdAt,
      // Before/after payloads may contain internal data; expose only the
      // action summary to the business.
    }));
  }
}
