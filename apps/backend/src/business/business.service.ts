import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';
import { BusinessScopeService } from '../common/business-scope.service';
import type { AuthenticatedUser } from '../common/access-control';
import {
  CAMPAIGN_REQUEST_STATUS,
  CONTENT_STATUS,
  canTransitionCampaignRequest,
  canTransitionContent,
  ITEM_TYPES,
  normalizeRole,
  USER_ROLES,
} from '../common/domain.constants';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreateCampaignRequestDto,
  CreateProductDto,
  CreatePromotionalItemDto,
  CreateServiceDto,
  UpdateBusinessProfileDto,
  UpdateCampaignRequestDto,
  UpdateProductDto,
  UpdatePromotionalItemDto,
  UpdateServiceDto,
} from './dto/business.dto';

const EDITABLE_CONTENT_STATUSES = [
  CONTENT_STATUS.DRAFT,
  CONTENT_STATUS.CHANGES_REQUIRED,
  CONTENT_STATUS.REJECTED,
];

@Injectable()
export class BusinessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: BusinessScopeService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // -------------------------------------------------------------------------
  // Scope helpers
  // -------------------------------------------------------------------------

  private async targetBusinessId(
    user: AuthenticatedUser,
    requestedBusinessId?: string,
  ): Promise<string> {
    if (this.scope.isBusiness(user)) {
      const ownedId = await this.scope.resolveBusinessId(user.id);
      if (requestedBusinessId && requestedBusinessId !== ownedId) {
        throw new ForbiddenException(
          'You cannot operate on another business',
        );
      }
      return ownedId;
    }

    if (!requestedBusinessId) {
      throw new BadRequestException(
        'businessId is required when acting on behalf of a business',
      );
    }

    await this.scope.assertBusinessAccess(user, requestedBusinessId);
    return requestedBusinessId;
  }

  private async notifyAdmins(title: string, body: string, link: string) {
    const admins = await this.prisma.user.findMany({
      where: { role: USER_ROLES.ADMIN },
      select: { id: true },
    });
    await this.notifications.createMany(
      admins.map((admin) => ({
        userId: admin.id,
        type: 'workflow',
        title,
        body,
        link,
      })),
    );
  }

  // -------------------------------------------------------------------------
  // Business profile
  // -------------------------------------------------------------------------

  async getMe(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      include: {
        highStreet: true,
        assignments: {
          where: { active: true },
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        },
      },
    });

    if (!business) throw new NotFoundException('Business not found');
    return business;
  }

  async updateMe(
    user: AuthenticatedUser,
    dto: UpdateBusinessProfileDto,
  ) {
    const businessId =
      normalizeRole(user.role) === USER_ROLES.ADMIN
        ? undefined
        : await this.scope.resolveBusinessId(user.id);

    if (!businessId) {
      throw new BadRequestException(
        'Admin profile updates must use the admin endpoint',
      );
    }

    const before = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
    });
    if (!before) throw new NotFoundException('Business not found');

    const updated = await this.prisma.businessProfile.update({
      where: { id: businessId },
      data: {
        name: dto.name,
        description: dto.description,
        logoUrl: dto.logoUrl,
        contactEmail: dto.contactEmail,
        contactPhone: dto.contactPhone,
        address: dto.address,
        ownerName: dto.ownerName,
        borough: dto.borough,
        city: dto.city,
        postcode: dto.postcode,
        highStreetId: dto.highStreetId,
        primaryColor: dto.primaryColor,
        secondaryColor: dto.secondaryColor,
      },
    });

    await this.audit.record({
      actor: user,
      action: 'business.profile.updated',
      entityType: 'BusinessProfile',
      entityId: businessId,
      businessId,
      before,
      after: updated,
    });

    return updated;
  }

  // -------------------------------------------------------------------------
  // Products
  // -------------------------------------------------------------------------

  listProducts(user: AuthenticatedUser, businessId?: string) {
    return this.listCatalog('businessProduct', user, businessId);
  }

  async createProduct(user: AuthenticatedUser, dto: CreateProductDto) {
    const businessId = await this.targetBusinessId(user, dto.businessId);
    const product = await this.prisma.businessProduct.create({
      data: {
        businessId,
        name: dto.name,
        description: dto.description ?? '',
        category: dto.category,
        price: dto.price,
        imageUrl: dto.imageUrl,
        status: CONTENT_STATUS.DRAFT,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'product.created',
      entityType: 'BusinessProduct',
      entityId: product.id,
      businessId,
      after: product,
    });
    return product;
  }

  async updateProduct(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateProductDto,
  ) {
    const product = await this.findCatalogItem('businessProduct', user, id);
    const updated = await this.prisma.businessProduct.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        category: dto.category,
        price: dto.price,
        imageUrl: dto.imageUrl,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'product.updated',
      entityType: 'BusinessProduct',
      entityId: id,
      businessId: product.businessId,
      before: product,
      after: updated,
    });
    return updated;
  }

  async deleteProduct(user: AuthenticatedUser, id: string) {
    const product = await this.findCatalogItem('businessProduct', user, id);
    await this.prisma.businessProduct.delete({ where: { id } });
    await this.audit.record({
      actor: user,
      action: 'product.deleted',
      entityType: 'BusinessProduct',
      entityId: id,
      businessId: product.businessId,
      before: product,
    });
    return { deleted: true };
  }

  // -------------------------------------------------------------------------
  // Services
  // -------------------------------------------------------------------------

  listServices(user: AuthenticatedUser, businessId?: string) {
    return this.listCatalog('businessService', user, businessId);
  }

  async createService(user: AuthenticatedUser, dto: CreateServiceDto) {
    const businessId = await this.targetBusinessId(user, dto.businessId);
    const service = await this.prisma.businessService.create({
      data: {
        businessId,
        name: dto.name,
        description: dto.description ?? '',
        category: dto.category,
        price: dto.price,
        duration: dto.duration,
        imageUrl: dto.imageUrl,
        status: CONTENT_STATUS.DRAFT,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'service.created',
      entityType: 'BusinessService',
      entityId: service.id,
      businessId,
      after: service,
    });
    return service;
  }

  async updateService(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateServiceDto,
  ) {
    const service = await this.findCatalogItem('businessService', user, id);
    const updated = await this.prisma.businessService.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        category: dto.category,
        price: dto.price,
        duration: dto.duration,
        imageUrl: dto.imageUrl,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'service.updated',
      entityType: 'BusinessService',
      entityId: id,
      businessId: service.businessId,
      before: service,
      after: updated,
    });
    return updated;
  }

  async deleteService(user: AuthenticatedUser, id: string) {
    const service = await this.findCatalogItem('businessService', user, id);
    await this.prisma.businessService.delete({ where: { id } });
    await this.audit.record({
      actor: user,
      action: 'service.deleted',
      entityType: 'BusinessService',
      entityId: id,
      businessId: service.businessId,
      before: service,
    });
    return { deleted: true };
  }

  private async listCatalog(
    model: 'businessProduct' | 'businessService',
    user: AuthenticatedUser,
    requestedBusinessId?: string,
  ) {
    const businessId = await this.targetBusinessId(user, requestedBusinessId);
    return (this.prisma[model] as any).findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async findCatalogItem(
    model: 'businessProduct' | 'businessService',
    user: AuthenticatedUser,
    id: string,
  ) {
    const item = await (this.prisma[model] as any).findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Item not found');
    await this.scope.assertBusinessAccess(user, item.businessId);
    return item;
  }

  // -------------------------------------------------------------------------
  // Promotional items / offers / coupons
  // -------------------------------------------------------------------------

  async listPromotions(
    user: AuthenticatedUser,
    requestedBusinessId?: string,
    status?: string,
  ) {
    const businessId = await this.targetBusinessId(
      user,
      requestedBusinessId,
    );
    return this.prisma.promotionalItem.findMany({
      where: {
        businessId,
        ...(status ? { status } : {}),
      },
      include: { offerDetail: true, coupon: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getPromotion(user: AuthenticatedUser, id: string) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: {
        offerDetail: true,
        coupon: true,
        business: { select: { id: true, name: true } },
      },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    await this.scope.assertBusinessAccess(user, item.businessId);
    return item;
  }

  async createPromotion(
    user: AuthenticatedUser,
    dto: CreatePromotionalItemDto,
  ) {
    const businessId = await this.targetBusinessId(user, dto.businessId);

    if (dto.itemType === ITEM_TYPES.COUPON && !dto.coupon?.code) {
      throw new BadRequestException('A coupon code is required');
    }
    if (
      (dto.itemType === ITEM_TYPES.OFFER ||
        dto.itemType === ITEM_TYPES.COUPON) &&
      !dto.ctaType
    ) {
      dto.ctaType = dto.itemType === ITEM_TYPES.COUPON ? 'redeem' : 'claim';
    }

    const isWorkspace =
      normalizeRole(user.role) === USER_ROLES.AGENT ||
      normalizeRole(user.role) === USER_ROLES.ACCOUNT_MANAGER;

    const created = await this.prisma.promotionalItem.create({
      data: {
        businessId,
        itemType: dto.itemType,
        title: dto.title,
        shortDescription: dto.shortDescription ?? '',
        imageUrl: dto.imageUrl,
        mediaType: dto.mediaType ?? 'image',
        destinationType: dto.destinationType ?? 'INTERNAL',
        destinationUrl: dto.destinationUrl,
        ctaLabel: dto.ctaLabel ?? 'Find out more',
        ctaType: dto.ctaType ?? 'redirect',
        productId: dto.productId,
        serviceId: dto.serviceId,
        startDate: dto.startDate ? new Date(dto.startDate) : new Date(),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        status: CONTENT_STATUS.DRAFT,
        createdById: user.id,
        preparedByAgentId: isWorkspace ? user.id : null,
        offerDetail: dto.offer
          ? {
              create: {
                price: dto.offer.price,
                terms: dto.offer.terms,
                redemptionInstructions: dto.offer.redemptionInstructions,
                validityNotes: dto.offer.validityNotes,
              },
            }
          : undefined,
        coupon: dto.coupon
          ? {
              create: {
                code: dto.coupon.code,
                maxRedemptions: dto.coupon.maxRedemptions,
                perCustomerLimit: dto.coupon.perCustomerLimit ?? 1,
                terms: dto.coupon.terms,
              },
            }
          : undefined,
      },
      include: { offerDetail: true, coupon: true },
    });

    await this.audit.record({
      actor: user,
      action: 'promotion.created',
      entityType: 'PromotionalItem',
      entityId: created.id,
      businessId,
      after: created,
    });

    return created;
  }

  async updatePromotion(
    user: AuthenticatedUser,
    id: string,
    dto: UpdatePromotionalItemDto,
  ) {
    const item = await this.findPromotionForWrite(user, id);

    const updated = await this.prisma.promotionalItem.update({
      where: { id: item.id },
      data: {
        title: dto.title,
        shortDescription: dto.shortDescription,
        imageUrl: dto.imageUrl,
        mediaType: dto.mediaType,
        destinationType: dto.destinationType,
        destinationUrl: dto.destinationUrl,
        ctaLabel: dto.ctaLabel,
        ctaType: dto.ctaType,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        offerDetail: dto.offer
          ? {
              upsert: {
                create: {
                  price: dto.offer.price,
                  terms: dto.offer.terms,
                  redemptionInstructions: dto.offer.redemptionInstructions,
                  validityNotes: dto.offer.validityNotes,
                },
                update: {
                  price: dto.offer.price,
                  terms: dto.offer.terms,
                  redemptionInstructions: dto.offer.redemptionInstructions,
                  validityNotes: dto.offer.validityNotes,
                },
              },
            }
          : undefined,
        coupon: dto.coupon
          ? {
              upsert: {
                create: {
                  code: dto.coupon.code,
                  maxRedemptions: dto.coupon.maxRedemptions,
                  perCustomerLimit: dto.coupon.perCustomerLimit ?? 1,
                  terms: dto.coupon.terms,
                },
                update: {
                  code: dto.coupon.code,
                  maxRedemptions: dto.coupon.maxRedemptions,
                  perCustomerLimit: dto.coupon.perCustomerLimit ?? 1,
                  terms: dto.coupon.terms,
                },
              },
            }
          : undefined,
      },
      include: { offerDetail: true, coupon: true },
    });

    await this.audit.record({
      actor: user,
      action: 'promotion.updated',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: item,
      after: updated,
    });

    return updated;
  }

  async deletePromotion(user: AuthenticatedUser, id: string) {
    const item = await this.findPromotionForWrite(user, id);
    if (![CONTENT_STATUS.DRAFT, CONTENT_STATUS.REJECTED].includes(item.status as any)) {
      throw new BadRequestException(
        'Only draft or rejected promotions can be deleted',
      );
    }
    await this.prisma.promotionalItem.delete({ where: { id } });
    await this.audit.record({
      actor: user,
      action: 'promotion.deleted',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: item,
    });
    return { deleted: true };
  }

  async submitPromotion(user: AuthenticatedUser, id: string) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: { business: true },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    await this.scope.assertBusinessAccess(user, item.businessId);

    if (
      ![CONTENT_STATUS.DRAFT, CONTENT_STATUS.CHANGES_REQUIRED, CONTENT_STATUS.REJECTED].includes(
        item.status as any,
      )
    ) {
      throw new BadRequestException(
        `A promotion in "${item.status}" cannot be submitted`,
      );
    }
    if (!canTransitionContent(item.status, CONTENT_STATUS.SUBMITTED)) {
      throw new BadRequestException('Invalid status transition');
    }

    const updated = await this.prisma.promotionalItem.update({
      where: { id },
      data: {
        status: CONTENT_STATUS.SUBMITTED,
        submittedAt: new Date(),
        rejectionReason: null,
        changesRequested: null,
      },
    });

    await this.prisma.approval.create({
      data: {
        entityType: 'PROMOTIONAL_ITEM',
        entityId: id,
        status: 'pending',
        requestedById: user.id,
      },
    });

    await this.notifyAdmins(
      'Promotion awaiting review',
      `${item.business.name} submitted "${item.title}" for approval.`,
      '/admin/approvals',
    );

    await this.audit.record({
      actor: user,
      action: 'promotion.submitted',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: { status: item.status },
      after: { status: updated.status },
    });

    return updated;
  }

  private async findPromotionForWrite(
    user: AuthenticatedUser,
    id: string,
  ) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: { offerDetail: true, coupon: true },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    await this.scope.assertBusinessAccess(user, item.businessId);

    if (!EDITABLE_CONTENT_STATUSES.includes(item.status as any)) {
      throw new BadRequestException(
        `A promotion in "${item.status}" can no longer be edited. Request changes instead.`,
      );
    }
    return item;
  }

  // -------------------------------------------------------------------------
  // Participation
  // -------------------------------------------------------------------------

  async getParticipation(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      include: {
        highStreet: true,
        assignments: {
          where: { active: true },
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        },
      },
    });
    if (!business) throw new NotFoundException('Business not found');

    const items = await this.prisma.promotionalItem.groupBy({
      by: ['status'],
      where: { businessId },
      _count: { status: true },
    });

    return {
      highStreet: business.highStreet
        ? {
            id: business.highStreet.id,
            name: business.highStreet.name,
            city: business.highStreet.city,
            status: 'participation_requested',
          }
        : null,
      groups: [],
      assignments: business.assignments,
      contentByStatus: items.reduce<Record<string, number>>((acc, row) => {
        acc[row.status] = row._count.status;
        return acc;
      }, {}),
      notes:
        'High Street and group participation requests are reviewed by 247GBS. Rotator configuration is managed centrally.',
    };
  }

  // -------------------------------------------------------------------------
  // Campaign requests
  // -------------------------------------------------------------------------

  async listCampaignRequests(
    user: AuthenticatedUser,
    requestedBusinessId?: string,
  ) {
    const businessId = await this.targetBusinessId(
      user,
      requestedBusinessId,
    );
    return this.prisma.campaignRequest.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getCampaignRequest(user: AuthenticatedUser, id: string) {
    const request = await this.prisma.campaignRequest.findUnique({
      where: { id },
    });
    if (!request) throw new NotFoundException('Campaign request not found');
    await this.scope.assertBusinessAccess(user, request.businessId);
    return request;
  }

  async createCampaignRequest(
    user: AuthenticatedUser,
    dto: CreateCampaignRequestDto,
  ) {
    const businessId = await this.targetBusinessId(user, dto.businessId);
    const request = await this.prisma.campaignRequest.create({
      data: {
        businessId,
        title: dto.title,
        objective: dto.objective ?? '',
        audience: dto.audience,
        highStreetId: dto.highStreetId,
        requestedStartDate: dto.requestedStartDate
          ? new Date(dto.requestedStartDate)
          : null,
        requestedEndDate: dto.requestedEndDate
          ? new Date(dto.requestedEndDate)
          : null,
        budget: dto.budget,
        notes: dto.notes,
        status: CAMPAIGN_REQUEST_STATUS.DRAFT,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'campaign_request.created',
      entityType: 'CampaignRequest',
      entityId: request.id,
      businessId,
      after: request,
    });
    return request;
  }

  async updateCampaignRequest(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateCampaignRequestDto,
  ) {
    const request = await this.findCampaignForWrite(user, id);
    const updated = await this.prisma.campaignRequest.update({
      where: { id },
      data: {
        title: dto.title,
        objective: dto.objective,
        audience: dto.audience,
        highStreetId: dto.highStreetId,
        requestedStartDate: dto.requestedStartDate
          ? new Date(dto.requestedStartDate)
          : undefined,
        requestedEndDate: dto.requestedEndDate
          ? new Date(dto.requestedEndDate)
          : undefined,
        budget: dto.budget,
        notes: dto.notes,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'campaign_request.updated',
      entityType: 'CampaignRequest',
      entityId: id,
      businessId: request.businessId,
      before: request,
      after: updated,
    });
    return updated;
  }

  async submitCampaignRequest(user: AuthenticatedUser, id: string) {
    const request = await this.findCampaignForWrite(user, id);
    if (
      !canTransitionCampaignRequest(
        request.status,
        CAMPAIGN_REQUEST_STATUS.SUBMITTED,
      )
    ) {
      throw new BadRequestException('Invalid status transition');
    }

    const updated = await this.prisma.campaignRequest.update({
      where: { id },
      data: {
        status: CAMPAIGN_REQUEST_STATUS.SUBMITTED,
        submittedAt: new Date(),
      },
    });

    await this.prisma.approval.create({
      data: {
        entityType: 'CAMPAIGN_REQUEST',
        entityId: id,
        status: 'pending',
        requestedById: user.id,
      },
    });

    await this.notifyAdmins(
      'Campaign request submitted',
      `"${request.title}" is waiting for review.`,
      '/admin/campaign-requests',
    );

    await this.audit.record({
      actor: user,
      action: 'campaign_request.submitted',
      entityType: 'CampaignRequest',
      entityId: id,
      businessId: request.businessId,
      before: { status: request.status },
      after: { status: updated.status },
    });

    return updated;
  }

  async cancelCampaignRequest(user: AuthenticatedUser, id: string) {
    const request = await this.findCampaignForWrite(user, id);
    if (
      !canTransitionCampaignRequest(
        request.status,
        CAMPAIGN_REQUEST_STATUS.CANCELLED,
      )
    ) {
      throw new BadRequestException('This request cannot be cancelled');
    }
    const updated = await this.prisma.campaignRequest.update({
      where: { id },
      data: { status: CAMPAIGN_REQUEST_STATUS.CANCELLED },
    });
    await this.audit.record({
      actor: user,
      action: 'campaign_request.cancelled',
      entityType: 'CampaignRequest',
      entityId: id,
      businessId: request.businessId,
      before: { status: request.status },
      after: { status: updated.status },
    });
    return updated;
  }

  private async findCampaignForWrite(user: AuthenticatedUser, id: string) {
    const request = await this.prisma.campaignRequest.findUnique({
      where: { id },
    });
    if (!request) throw new NotFoundException('Campaign request not found');
    await this.scope.assertBusinessAccess(user, request.businessId);
    if (
      ![
        CAMPAIGN_REQUEST_STATUS.DRAFT,
        CAMPAIGN_REQUEST_STATUS.CHANGES_REQUIRED,
      ].includes(request.status as any)
    ) {
      throw new BadRequestException(
        `A campaign request in "${request.status}" can no longer be edited`,
      );
    }
    return request;
  }
}
