import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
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

    return updated;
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

    // Project approved offers/coupons into the legacy Offer table so the
    // Phase 0 storefront keeps serving the same content until Phase 2 moves
    // the rotator onto PromotionalItem.
    if (
      dto.status === 'approved' &&
      (item.itemType === 'OFFER' || item.itemType === 'COUPON')
    ) {
      await this.projectToLegacyOffer(item);
    }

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

    if (item.legacyOfferId) {
      await this.prisma.offer.update({
        where: { id: item.legacyOfferId },
        data: { status: 'paused' },
      });
    }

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

    if (item.legacyOfferId) {
      await this.prisma.offer.update({
        where: { id: item.legacyOfferId },
        data: { status: 'approved' },
      });
    }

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
      include: { business: { select: { id: true, name: true } } },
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

  listAuditLogs(businessId?: string, entityType?: string, limit = 200) {
    return this.prisma.auditLog.findMany({
      where: {
        ...(businessId ? { businessId } : {}),
        ...(entityType ? { entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500),
    });
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private async projectToLegacyOffer(item: {
    id: string;
    businessId: string;
    business: { name: string };
    legacyOfferId: string | null;
    itemType: string;
    title: string;
    shortDescription: string;
    imageUrl: string | null;
    destinationUrl: string | null;
    ctaType: string;
    startDate: Date;
    endDate: Date | null;
    coupon: { code: string } | null;
    offerDetail: { redemptionInstructions: string | null } | null;
  }) {
    const data = {
      businessId: item.businessId,
      businessName: item.business.name,
      headline: item.title,
      description: item.shortDescription || item.title,
      imageUrl:
        item.imageUrl ||
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&h=400&fit=crop',
      startDate: item.startDate,
      endDate: item.endDate ?? new Date('2030-12-31T23:59:59Z'),
      ctaLabel: item.itemType === 'COUPON' ? 'Redeem Coupon' : 'Claim Offer',
      ctaType: item.ctaType,
      leadDestination: item.destinationUrl ?? '',
      redemptionCode: item.coupon?.code ?? null,
      redemptionInstructions:
        item.offerDetail?.redemptionInstructions ?? null,
      status: 'approved',
    };

    if (item.legacyOfferId) {
      await this.prisma.offer.update({
        where: { id: item.legacyOfferId },
        data,
      });
      return;
    }

    const offer = await this.prisma.offer.create({ data });
    await this.prisma.promotionalItem.update({
      where: { id: item.id },
      data: { legacyOfferId: offer.id },
    });
  }

  private async notifyBusiness(
    businessId: string,
    title: string,
    body: string,
    link: string,
  ) {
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
