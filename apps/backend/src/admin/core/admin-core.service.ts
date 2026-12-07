import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { RotatorCacheService } from '../../storefront/rotator/rotator-cache.service';
import { McomCentralService } from '../../mcom/central/central.service';
import type { AuthenticatedUser } from '../../common/access-control';
import {
  CAMPAIGN_REQUEST_STATUS,
  canTransitionCampaignRequest,
  canTransitionContent,
} from '../../common/domain.constants';
import {
  AdminUpdateBusinessDto,
  ReviewDecisionDto,
} from './dto/admin-core.dto';

@Injectable()
export class AdminCoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly rotatorCache: RotatorCacheService,
    private readonly central: McomCentralService,
  ) {}

  // -------------------------------------------------------------------------
  // Businesses
  // -------------------------------------------------------------------------

  async listBusinesses(search?: string, status?: string) {
    return this.prisma.businessProfile.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { contactEmail: { contains: search, mode: 'insensitive' } },
                { contactPhone: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        highStreet: true,
        user: { select: { id: true, name: true, email: true, role: true } },
        _count: {
          select: {
            products: true,
            services: true,
            promotionalItems: true,
            campaignRequests: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getBusiness(id: string) {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id },
      include: {
        highStreet: true,
        user: { select: { id: true, name: true, email: true, role: true } },
        products: { orderBy: { createdAt: 'desc' } },
        services: { orderBy: { createdAt: 'desc' } },
        promotionalItems: {
          where: { archivedAt: null },
          include: { offerDetail: true, coupon: true },
          orderBy: { createdAt: 'desc' },
        },
        campaignRequests: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    return business;
  }

  async updateBusiness(
    user: AuthenticatedUser,
    id: string,
    dto: AdminUpdateBusinessDto,
  ) {
    const before = await this.prisma.businessProfile.findUnique({
      where: { id },
    });
    if (!before) throw new NotFoundException('Business not found');

    const updated = await this.prisma.businessProfile.update({
      where: { id },
      data: {
        ...dto,
        // Keep legacy subscriptionStatus and the new status column aligned
        // when the caller sets either one.
        ...(dto.status && !dto.subscriptionStatus
          ? { subscriptionStatus: dto.status === 'active' ? 'active' : dto.status }
          : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.business.updated',
      entityType: 'BusinessProfile',
      entityId: id,
      businessId: id,
      before,
      after: updated,
    });

    // Suspension/reactivation must be visible immediately in every rotator.
    this.rotatorCache.invalidateAll();
    return updated;
  }

  /**
   * Pull the business name, contact details and Central Hub location
   * assignment (city / borough / high street / local mall) from Central.
   * High Street assignment is never a free-text admin action.
   */
  async syncBusinessFromCentral(user: AuthenticatedUser, id: string) {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        user: { select: { mcomUserId: true } },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    if (!business.user.mcomUserId) {
      throw new BadRequestException(
        'This business is not linked to a Central Hub identity yet, so there is no location assignment to refresh.',
      );
    }

    try {
      const accessToken = await this.central.getValidCentralToken(
        business.userId,
      );
      const userInfo = await this.central.fetchUserInfo(accessToken);
      await this.central.syncBusinessProfile(business.userId, userInfo);
    } catch (error) {
      throw new BadRequestException(
        `Could not refresh this business from Central Hub: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    await this.audit.record({
      actor: user,
      action: 'admin.business.central_synced',
      entityType: 'BusinessProfile',
      entityId: id,
      businessId: id,
    });

    this.rotatorCache.invalidateAll();
    return this.getBusiness(id);
  }

  // -------------------------------------------------------------------------
  // Catalog review
  // -------------------------------------------------------------------------

  listProducts(status?: string) {
    return this.prisma.businessProduct.findMany({
      where: status ? { status } : undefined,
      include: { business: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  listServices(status?: string) {
    return this.prisma.businessService.findMany({
      where: status ? { status } : undefined,
      include: { business: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async setProductStatus(
    user: AuthenticatedUser,
    id: string,
    status: string,
  ) {
    const product = await this.prisma.businessProduct.findUnique({
      where: { id },
    });
    if (!product) throw new NotFoundException('Product not found');
    const updated = await this.prisma.businessProduct.update({
      where: { id },
      data: { status },
    });
    await this.notifications.create({
      userId: (
        await this.prisma.businessProfile.findUnique({
          where: { id: product.businessId },
          select: { userId: true },
        })
      )!.userId,
      type: 'approval',
      title: `Product ${status}`,
      body: `"${product.name}" was marked ${status}.`,
      link: '/dashboard/products',
    });
    await this.audit.record({
      actor: user,
      action: 'admin.product.status_changed',
      entityType: 'BusinessProduct',
      entityId: id,
      businessId: product.businessId,
      before: { status: product.status },
      after: { status },
    });
    return updated;
  }

  async setServiceStatus(
    user: AuthenticatedUser,
    id: string,
    status: string,
  ) {
    const service = await this.prisma.businessService.findUnique({
      where: { id },
    });
    if (!service) throw new NotFoundException('Service not found');
    const updated = await this.prisma.businessService.update({
      where: { id },
      data: { status },
    });
    await this.audit.record({
      actor: user,
      action: 'admin.service.status_changed',
      entityType: 'BusinessService',
      entityId: id,
      businessId: service.businessId,
      before: { status: service.status },
      after: { status },
    });
    return updated;
  }

  // -------------------------------------------------------------------------
  // Promotions and approvals
  // -------------------------------------------------------------------------

  listPromotions(status?: string, businessId?: string) {
    return this.prisma.promotionalItem.findMany({
      where: {
        archivedAt: null,
        ...(status ? { status } : {}),
        ...(businessId ? { businessId } : {}),
      },
      include: {
        business: { select: { id: true, name: true } },
        offerDetail: true,
        coupon: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async decidePromotion(
    user: AuthenticatedUser,
    id: string,
    dto: ReviewDecisionDto,
  ) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: { business: true, coupon: true, offerDetail: true },
    });
    if (!item) throw new NotFoundException('Promotion not found');

    if (!canTransitionContent(item.status, dto.status)) {
      throw new BadRequestException(
        `Cannot move a promotion from "${item.status}" to "${dto.status}"`,
      );
    }

    if (dto.status === 'approved' && item.revisionOfId) {
      return this.applyRevisionApproval(user, item, dto);
    }

    const approvalStatus =
      dto.status === 'approved'
        ? 'approved'
        : dto.status === 'rejected'
          ? 'rejected'
          : 'changes_requested';

    const updated = await this.prisma.promotionalItem.update({
      where: { id },
      data: {
        status: dto.status,
        approvedAt: dto.status === 'approved' ? new Date() : item.approvedAt,
        approvedById: dto.status === 'approved' ? user.id : item.approvedById,
        rejectionReason:
          dto.status === 'rejected' ? dto.notes ?? 'Not approved' : null,
        changesRequested:
          dto.status === 'changes_required'
            ? dto.notes ?? 'Changes requested'
            : null,
        ...(dto.status === 'approved'
          ? { pausedAt: null, pauseReason: null }
          : {}),
      },
    });

    const pending = await this.prisma.approval.findFirst({
      where: { entityType: 'PROMOTIONAL_ITEM', entityId: id, status: 'pending' },
      orderBy: { createdAt: 'desc' },
    });

    if (pending) {
      await this.prisma.approval.update({
        where: { id: pending.id },
        data: {
          status: approvalStatus,
          reviewerId: user.id,
          decisionNotes: dto.notes,
          changesRequested:
            dto.status === 'changes_required' ? dto.notes : null,
          decidedAt: new Date(),
        },
      });
    } else {
      await this.prisma.approval.create({
        data: {
          entityType: 'PROMOTIONAL_ITEM',
          entityId: id,
          status: approvalStatus,
          reviewerId: user.id,
          decisionNotes: dto.notes,
          changesRequested:
            dto.status === 'changes_required' ? dto.notes : null,
          decidedAt: new Date(),
        },
      });
    }

    await this.notifyBusiness(
      item.businessId,
      `Promotion ${dto.status.replace('_', ' ')}`,
      dto.notes
        ? `"${item.title}": ${dto.notes}`
        : `"${item.title}" was marked ${dto.status.replace('_', ' ')}.`,
      '/dashboard/offers',
    );

    await this.audit.record({
      actor: user,
      action: 'admin.promotion.decided',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: { status: item.status },
      after: { status: updated.status, notes: dto.notes },
    });

    this.rotatorCache.invalidateAll();
    return updated;
  }

  /**
   * A revision approved by 247GBS is copied onto the live parent row. Rotator
   * items continue to point at the parent, so the live experience is replaced
   * atomically only after approval.
   */
  private async applyRevisionApproval(
    user: AuthenticatedUser,
    revision: any,
    dto: ReviewDecisionDto,
  ) {
    const parent = await this.prisma.promotionalItem.findUnique({
      where: { id: revision.revisionOfId },
    });
    if (!parent) throw new NotFoundException('Live promotion not found');

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const live = await tx.promotionalItem.update({
        where: { id: parent.id },
        data: {
          title: revision.title,
          shortDescription: revision.shortDescription,
          imageUrl: revision.imageUrl,
          mediaType: revision.mediaType,
          destinationType: revision.destinationType,
          destinationUrl: revision.destinationUrl,
          ctaLabel: revision.ctaLabel,
          ctaType: revision.ctaType,
          startDate: revision.startDate,
          endDate: revision.endDate,
          version: parent.version + 1,
          approvedAt: now,
          approvedById: user.id,
          publishedAt: now,
          rejectionReason: null,
          changesRequested: null,
          pausedAt: null,
          pauseReason: null,
          offerDetail: revision.offerDetail
            ? {
                upsert: {
                  create: {
                    offerType: revision.offerDetail.offerType,
                    price: revision.offerDetail.price,
                    originalPrice: revision.offerDetail.originalPrice,
                    terms: revision.offerDetail.terms,
                    redemptionInstructions:
                      revision.offerDetail.redemptionInstructions,
                    validityNotes: revision.offerDetail.validityNotes,
                  },
                  update: {
                    offerType: revision.offerDetail.offerType,
                    price: revision.offerDetail.price,
                    originalPrice: revision.offerDetail.originalPrice,
                    terms: revision.offerDetail.terms,
                    redemptionInstructions:
                      revision.offerDetail.redemptionInstructions,
                    validityNotes: revision.offerDetail.validityNotes,
                  },
                },
              }
            : undefined,
          coupon: revision.coupon
            ? {
                upsert: {
                  create: {
                    code: revision.coupon.code,
                    maxRedemptions: revision.coupon.maxRedemptions,
                    perCustomerLimit: revision.coupon.perCustomerLimit,
                    terms: revision.coupon.terms,
                  },
                  update: {
                    code: revision.coupon.code,
                    maxRedemptions: revision.coupon.maxRedemptions,
                    perCustomerLimit: revision.coupon.perCustomerLimit,
                    terms: revision.coupon.terms,
                  },
                },
              }
            : undefined,
        },
        include: { offerDetail: true, coupon: true },
      });

      await tx.promotionalItem.update({
        where: { id: revision.id },
        data: {
          status: 'completed',
          archivedAt: now,
        },
      });

      return live;
    });

    const pending = await this.prisma.approval.findFirst({
      where: {
        entityType: 'PROMOTIONAL_ITEM',
        entityId: revision.id,
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
    });
    if (pending) {
      await this.prisma.approval.update({
        where: { id: pending.id },
        data: {
          status: 'approved',
          reviewerId: user.id,
          decisionNotes: dto.notes,
          decidedAt: now,
        },
      });
    }

    await this.notifyBusiness(
      parent.businessId,
      'Promotion changes approved',
      `The new version of "${updated.title}" is now live.`,
      '/dashboard/offers',
    );
    await this.audit.record({
      actor: user,
      action: 'admin.promotion.revision_approved',
      entityType: 'PromotionalItem',
      entityId: parent.id,
      businessId: parent.businessId,
      before: { version: parent.version },
      after: { version: updated.version, revisionId: revision.id },
    });

    this.rotatorCache.invalidateAll();
    return updated;
  }

  async pausePromotion(
    user: AuthenticatedUser,
    id: string,
    reason?: string,
  ) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: { business: true },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    if (
      !['approved', 'scheduled', 'active'].includes(item.status)
    ) {
      throw new BadRequestException(
        `A promotion in "${item.status}" cannot be paused`,
      );
    }
    if (!canTransitionContent(item.status, 'paused')) {
      throw new BadRequestException('Invalid status transition');
    }

    const updated = await this.prisma.promotionalItem.update({
      where: { id },
      data: {
        status: 'paused',
        pausedAt: new Date(),
        pauseReason: reason ?? null,
      },
    });

    await this.notifyBusiness(
      item.businessId,
      'Promotion paused',
      reason ? `"${item.title}": ${reason}` : `"${item.title}" was paused.`,
      '/dashboard/offers',
    );

    await this.audit.record({
      actor: user,
      action: 'admin.promotion.paused',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: { status: item.status },
      after: { status: updated.status, reason },
    });

    this.rotatorCache.invalidateAll();
    return updated;
  }

  async resumePromotion(user: AuthenticatedUser, id: string) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: { business: true },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    if (item.status !== 'paused') {
      throw new BadRequestException('Only paused promotions can be resumed');
    }
    if (!canTransitionContent(item.status, 'active')) {
      throw new BadRequestException('Invalid status transition');
    }

    const updated = await this.prisma.promotionalItem.update({
      where: { id },
      data: {
        status: 'active',
        pausedAt: null,
        pauseReason: null,
      },
    });

    await this.notifyBusiness(
      item.businessId,
      'Promotion resumed',
      `"${item.title}" is active again.`,
      '/dashboard/offers',
    );

    await this.audit.record({
      actor: user,
      action: 'admin.promotion.resumed',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: { status: item.status },
      after: { status: updated.status },
    });

    this.rotatorCache.invalidateAll();
    return updated;
  }

  async archivePromotion(
    user: AuthenticatedUser,
    id: string,
    reason?: string,
  ) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: { business: true },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    if (item.archivedAt) return item;

    const updated = await this.prisma.promotionalItem.update({
      where: { id },
      data: {
        archivedAt: new Date(),
        status: 'completed',
        pauseReason: reason ?? 'Archived by admin',
      },
    });

    await this.notifyBusiness(
      item.businessId,
      'Promotion archived',
      reason
        ? `"${item.title}": ${reason}`
        : `"${item.title}" was archived.`,
      '/dashboard/offers',
    );
    await this.audit.record({
      actor: user,
      action: 'admin.promotion.archived',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: { status: item.status },
      after: { status: updated.status, reason },
    });

    this.rotatorCache.invalidateAll();
    return updated;
  }

  listApprovals(status?: string) {
    return this.prisma.approval.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  // -------------------------------------------------------------------------
  // Campaign requests
  // -------------------------------------------------------------------------

  listCampaignRequests(status?: string) {
    return this.prisma.campaignRequest.findMany({
      where: status ? { status } : undefined,
      include: {
        business: { select: { id: true, name: true } },
        items: {
          include: {
            promotionalItem: {
              select: { id: true, title: true, status: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async decideCampaignRequest(
    user: AuthenticatedUser,
    id: string,
    dto: ReviewDecisionDto,
  ) {
    const request = await this.prisma.campaignRequest.findUnique({
      where: { id },
      include: { business: true },
    });
    if (!request) throw new NotFoundException('Campaign request not found');

    if (!canTransitionCampaignRequest(request.status, dto.status)) {
      throw new BadRequestException(
        `Cannot move a campaign request from "${request.status}" to "${dto.status}"`,
      );
    }

    const approvalStatus =
      dto.status === 'approved'
        ? 'approved'
        : dto.status === 'rejected'
          ? 'rejected'
          : 'changes_requested';

    const updated = await this.prisma.campaignRequest.update({
      where: { id },
      data: {
        status: dto.status,
        adminNotes: dto.notes,
        reviewedById: user.id,
        decidedAt: new Date(),
      },
    });

    const pending = await this.prisma.approval.findFirst({
      where: {
        entityType: 'CAMPAIGN_REQUEST',
        entityId: id,
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
    });
    if (pending) {
      await this.prisma.approval.update({
        where: { id: pending.id },
        data: {
          status: approvalStatus,
          reviewerId: user.id,
          decisionNotes: dto.notes,
          changesRequested:
            dto.status === 'changes_required' ? dto.notes : null,
          decidedAt: new Date(),
        },
      });
    }

    await this.notifications.create({
      userId: request.business.userId,
      type: 'campaign',
      title: `Campaign request ${dto.status.replace('_', ' ')}`,
      body: dto.notes
        ? `"${request.title}": ${dto.notes}`
        : `"${request.title}" was marked ${dto.status.replace('_', ' ')}.`,
      link: '/dashboard/campaigns',
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign_request.decided',
      entityType: 'CampaignRequest',
      entityId: id,
      businessId: request.businessId,
      before: { status: request.status },
      after: { status: updated.status, notes: dto.notes },
    });

    return updated;
  }

  // -------------------------------------------------------------------------
  // Audit
  // -------------------------------------------------------------------------

  async listAuditLogs(businessId?: string, entityType?: string, limit = 200) {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(businessId ? { businessId } : {}),
        ...(entityType ? { entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500),
    });
    if (!rows.length) return [];

    const businessIds = [
      ...new Set(
        rows
          .map((row) => row.businessId)
          .filter((value): value is string => Boolean(value)),
      ),
    ];
    const actorIds = [
      ...new Set(
        rows
          .map((row) => row.actorId)
          .filter((value): value is string => Boolean(value)),
      ),
    ];

    const [businesses, actors, entityLabels] = await Promise.all([
      businessIds.length
        ? this.prisma.businessProfile.findMany({
            where: { id: { in: businessIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      actorIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, name: true, email: true },
          })
        : Promise.resolve([]),
      this.auditEntityLabels(rows),
    ]);

    const businessNames = new Map(
      businesses.map((row) => [row.id, row.name]),
    );
    const actorNames = new Map(
      actors.map((row) => [row.id, row.name ?? row.email]),
    );

    return rows.map((row) => ({
      ...row,
      businessName: row.businessId
        ? businessNames.get(row.businessId) ?? null
        : null,
      actorName: row.actorId ? actorNames.get(row.actorId) ?? null : null,
      entityLabel: row.entityId
        ? entityLabels.get(`${row.entityType}:${row.entityId}`) ?? null
        : null,
    }));
  }

  private async auditEntityLabels(
    rows: Array<{ entityType: string; entityId: string | null }>,
  ): Promise<Map<string, string>> {
    const idsByType = new Map<string, Set<string>>();
    for (const row of rows) {
      if (!row.entityId) continue;
      const set = idsByType.get(row.entityType) ?? new Set<string>();
      set.add(row.entityId);
      idsByType.set(row.entityType, set);
    }

    const labels = new Map<string, string>();
    const add = (
      type: string,
      found: Array<{ id: string; label: string | null }>,
    ) => {
      for (const row of found) {
        if (row.label) labels.set(`${type}:${row.id}`, row.label);
      }
    };

    await Promise.all(
      [...idsByType.entries()].map(async ([type, idSet]) => {
        const ids = [...idSet];
        switch (type) {
          case 'PromotionalItem':
          case 'PROMOTIONAL_ITEM': {
            const found = await this.prisma.promotionalItem.findMany({
              where: { id: { in: ids } },
              select: { id: true, title: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.title })));
            break;
          }
          case 'CAMPAIGN_REQUEST':
          case 'CampaignRequest': {
            const found = await this.prisma.campaignRequest.findMany({
              where: { id: { in: ids } },
              select: { id: true, title: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.title })));
            break;
          }
          case 'BusinessProduct':
          case 'PRODUCT': {
            const found = await this.prisma.businessProduct.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.name })));
            break;
          }
          case 'BusinessService':
          case 'SERVICE': {
            const found = await this.prisma.businessService.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.name })));
            break;
          }
          case 'BusinessProfile': {
            const found = await this.prisma.businessProfile.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.name })));
            break;
          }
          case 'CustomerProfile': {
            const found = await this.prisma.customerProfile.findMany({
              where: { id: { in: ids } },
              select: {
                id: true,
                displayName: true,
                user: { select: { name: true, email: true } },
              },
            });
            add(
              type,
              found.map((row) => ({
                id: row.id,
                label:
                  row.displayName ??
                  row.user?.name ??
                  row.user?.email ??
                  null,
              })),
            );
            break;
          }
          case 'Campaign': {
            const found = await this.prisma.campaign.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.name })));
            break;
          }
          case 'Group': {
            const found = await this.prisma.group.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.name })));
            break;
          }
          case 'GroupMembership': {
            const found = await this.prisma.groupMembership.findMany({
              where: { id: { in: ids } },
              select: {
                id: true,
                group: { select: { name: true } },
                business: { select: { name: true } },
              },
            });
            add(
              type,
              found.map((row) => ({
                id: row.id,
                label: `${row.business?.name ?? 'Business'} · ${row.group?.name ?? 'Group'}`,
              })),
            );
            break;
          }
          case 'CampaignParticipant': {
            const found = await this.prisma.campaignParticipant.findMany({
              where: { id: { in: ids } },
              select: {
                id: true,
                promotionalItem: { select: { title: true } },
              },
            });
            add(
              type,
              found.map((row) => ({
                id: row.id,
                label: row.promotionalItem?.title ?? null,
              })),
            );
            break;
          }
          case 'RotatorItem': {
            const found = await this.prisma.rotatorItem.findMany({
              where: { id: { in: ids } },
              select: {
                id: true,
                promotionalItem: { select: { title: true } },
              },
            });
            add(
              type,
              found.map((row) => ({
                id: row.id,
                label: row.promotionalItem?.title ?? null,
              })),
            );
            break;
          }
          case 'CampaignTarget': {
            const found = await this.prisma.campaignTarget.findMany({
              where: { id: { in: ids } },
              select: { id: true, campaign: { select: { name: true } } },
            });
            add(
              type,
              found.map((row) => ({
                id: row.id,
                label: row.campaign?.name ?? null,
              })),
            );
            break;
          }
          case 'Brand': {
            const found = await this.prisma.brand.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.name })));
            break;
          }
          case 'Rotator': {
            const found = await this.prisma.rotator.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.name })));
            break;
          }
          case 'HighStreet': {
            const found = await this.prisma.highStreet.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.name })));
            break;
          }
          case 'QRCode': {
            const found = await this.prisma.qRCode.findMany({
              where: { id: { in: ids } },
              select: { id: true, label: true },
            });
            add(type, found.map((row) => ({ id: row.id, label: row.label })));
            break;
          }
          case 'SupportThread': {
            const found = await this.prisma.supportThread.findMany({
              where: { id: { in: ids } },
              select: { id: true, subject: true },
            });
            add(
              type,
              found.map((row) => ({ id: row.id, label: row.subject })),
            );
            break;
          }
          case 'User': {
            const found = await this.prisma.user.findMany({
              where: { id: { in: ids } },
              select: { id: true, name: true, email: true },
            });
            add(
              type,
              found.map((row) => ({
                id: row.id,
                label: row.name ?? row.email,
              })),
            );
            break;
          }
          default:
            break;
        }
      }),
    );

    return labels;
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private async notifyBusiness(
    businessId: string | null,
    title: string,
    body: string,
    link: string,
  ) {
    if (!businessId) return;
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      select: { userId: true },
    });
    if (business?.userId) {
      await this.notifications.create({
        userId: business.userId,
        type: 'approval',
        title,
        body,
        link,
      });
    }
  }
}
