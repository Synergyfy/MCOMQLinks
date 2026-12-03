import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessScopeService } from '../common/business-scope.service';
import type { AuthenticatedUser } from '../common/access-control';
import { CONTENT_STATUS, TASK_STATUS } from '../common/domain.constants';

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: BusinessScopeService,
  ) {}

  async listBusinesses(user: AuthenticatedUser) {
    const ids = await this.scope.getVisibleBusinessIds(user);
    return this.prisma.businessProfile.findMany({
      where: ids === null ? undefined : { id: { in: ids } },
      include: {
        highStreet: true,
        assignments: {
          where: { active: true },
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        },
        _count: {
          select: {
            products: true,
            services: true,
            promotionalItems: true,
            tasks: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async getBusiness(user: AuthenticatedUser, id: string) {
    await this.scope.assertBusinessAccess(user, id);
    const business = await this.prisma.businessProfile.findUnique({
      where: { id },
      include: {
        highStreet: true,
        assignments: {
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        },
        products: { orderBy: { createdAt: 'desc' } },
        services: { orderBy: { createdAt: 'desc' } },
        promotionalItems: {
          include: { offerDetail: true, coupon: true },
          orderBy: { createdAt: 'desc' },
        },
        campaignRequests: { orderBy: { createdAt: 'desc' } },
        tasks: {
          include: { submissions: { orderBy: { createdAt: 'desc' } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    return business;
  }

  async performance(user: AuthenticatedUser) {
    const ids = await this.scope.getVisibleBusinessIds(user);
    const where = ids === null ? {} : { businessId: { in: ids } };

    const [businesses, promotions, tasks, approvals] = await Promise.all([
      ids === null
        ? this.prisma.businessProfile.count()
        : this.prisma.businessProfile.count({ where: { id: { in: ids } } }),
      this.prisma.promotionalItem.count({
        where: { ...where, status: CONTENT_STATUS.SUBMITTED },
      }),
      this.prisma.task.count({
        where: {
          ...(ids === null ? {} : { businessId: { in: ids } }),
          status: { in: [TASK_STATUS.OPEN, TASK_STATUS.ACCEPTED] },
        },
      }),
      this.prisma.campaignRequest.count({
        where: { ...where, status: 'submitted' },
      }),
    ]);

    return {
      businesses,
      pendingPromotions: promotions,
      openTasks: tasks,
      pendingCampaignRequests: approvals,
    };
  }
}
