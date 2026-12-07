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
  ROTATOR_TYPE,
  USER_ROLES,
} from '../common/domain.constants';
import { NotificationsService } from '../notifications/notifications.service';
import { McomCentralService, isAllowedLinksRole } from '../mcom/central/central.service';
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

/** Approved/live statuses. Editing these starts a new approval version. */
const LIVE_CONTENT_STATUSES = [
  CONTENT_STATUS.APPROVED,
  CONTENT_STATUS.SCHEDULED,
  CONTENT_STATUS.ACTIVE,
  CONTENT_STATUS.PAUSED,
];

@Injectable()
export class BusinessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: BusinessScopeService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly central: McomCentralService,
  ) {}

  // -------------------------------------------------------------------------
  // Scope helpers
  // -------------------------------------------------------------------------

  private async targetBusinessId(
    user: AuthenticatedUser,
    _requestedBusinessId?: string,
  ): Promise<string> {
    // There is no local workspace: every business-scoped request
    // is resolved from the authenticated BUSINESS user, never from the body.
    return this.scope.resolveBusinessId(user.id);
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

    // MCOM Central is the source of truth for the business profile. Only
    // local branding colours can be changed from MCOM Links; the canonical
    // fields are mirrored in through the profile.updated webhook.
    const centralManagedFields = [
      'name',
      'description',
      'logoUrl',
      'contactEmail',
      'contactPhone',
      'address',
      'ownerName',
      'borough',
      'city',
      'postcode',
    ] as const;
    const attempted = centralManagedFields.filter(
      (field) => dto[field] !== undefined,
    );
    if (attempted.length > 0) {
      throw new ForbiddenException(
        'Business profile details are managed in MCOM Central. Open the profile editor from MCOM Central to update them.',
      );
    }

    const before = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
    });
    if (!before) throw new NotFoundException('Business not found');

    const data = {
      ...(dto.primaryColor !== undefined
        ? { primaryColor: dto.primaryColor }
        : {}),
      ...(dto.secondaryColor !== undefined
        ? { secondaryColor: dto.secondaryColor }
        : {}),
    };
    if (Object.keys(data).length === 0) {
      return before;
    }

    const updated = await this.prisma.businessProfile.update({
      where: { id: businessId },
      data,
    });

    await this.audit.record({
      actor: user,
      action: 'business.branding.updated',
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
        linkUrl: dto.linkUrl,
        mcomProductId: dto.mcomProductId,
        mcomMallUrl: dto.mcomMallUrl,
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
        linkUrl: dto.linkUrl,
        mcomProductId: dto.mcomProductId,
        mcomMallUrl: dto.mcomMallUrl,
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
        linkUrl: dto.linkUrl,
        mcomServiceId: dto.mcomServiceId,
        mcomMallUrl: dto.mcomMallUrl,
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
        linkUrl: dto.linkUrl,
        mcomServiceId: dto.mcomServiceId,
        mcomMallUrl: dto.mcomMallUrl,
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
        archivedAt: null,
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
        offerDetail: dto.offer
          ? {
              create: {
                offerType: dto.offer.offerType ?? 'GENERAL',
                price: dto.offer.price,
                originalPrice: dto.offer.originalPrice,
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
    const isLive = LIVE_CONTENT_STATUSES.includes(item.status as any);

    if (isLive) {
      const revision = await this.prisma.promotionalItem.findFirst({
        where: {
          revisionOfId: item.id,
          status: {
            in: [
              CONTENT_STATUS.DRAFT,
              CONTENT_STATUS.CHANGES_REQUIRED,
              CONTENT_STATUS.REJECTED,
            ],
          },
        },
        include: { offerDetail: true, coupon: true },
        orderBy: { updatedAt: 'desc' },
      });

      if (revision) {
        return this.applyRevisionUpdate(user, revision, dto);
      }

      const awaitingReview = await this.prisma.promotionalItem.count({
        where: {
          revisionOfId: item.id,
          status: { in: [CONTENT_STATUS.SUBMITTED, CONTENT_STATUS.UNDER_REVIEW] },
        },
      });
      if (awaitingReview > 0) {
        throw new BadRequestException(
          'Changes to this promotion are already awaiting review',
        );
      }

      return this.createRevision(user, item, dto);
    }

    const updated = await this.prisma.promotionalItem.update({
      where: { id: item.id },
      data: this.promotionUpdateData(dto, item),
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

  private promotionUpdateData(dto: UpdatePromotionalItemDto, current: any) {
    const offer = dto.offer;
    const coupon = dto.coupon;
    return {
      title: dto.title ?? current.title,
      shortDescription: dto.shortDescription ?? current.shortDescription,
      imageUrl: dto.imageUrl !== undefined ? dto.imageUrl : current.imageUrl,
      mediaType: dto.mediaType ?? current.mediaType,
      destinationType: dto.destinationType ?? current.destinationType,
      destinationUrl: dto.destinationUrl ?? current.destinationUrl,
      ctaLabel: dto.ctaLabel ?? current.ctaLabel,
      ctaType: dto.ctaType ?? current.ctaType,
      startDate: dto.startDate ? new Date(dto.startDate) : undefined,
      endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      ...(offer
        ? {
            offerDetail: {
              upsert: {
                create: {
                  offerType: offer.offerType ?? 'GENERAL',
                  price: offer.price,
                  originalPrice: offer.originalPrice,
                  terms: offer.terms,
                  redemptionInstructions: offer.redemptionInstructions,
                  validityNotes: offer.validityNotes,
                },
                update: {
                  offerType: offer.offerType ?? 'GENERAL',
                  price: offer.price,
                  originalPrice: offer.originalPrice,
                  terms: offer.terms,
                  redemptionInstructions: offer.redemptionInstructions,
                  validityNotes: offer.validityNotes,
                },
              },
            },
          }
        : {}),
      ...(coupon
        ? {
            coupon: {
              upsert: {
                create: {
                  code: coupon.code,
                  maxRedemptions: coupon.maxRedemptions,
                  perCustomerLimit: coupon.perCustomerLimit ?? 1,
                  terms: coupon.terms,
                },
                update: {
                  code: coupon.code,
                  maxRedemptions: coupon.maxRedemptions,
                  perCustomerLimit: coupon.perCustomerLimit ?? 1,
                  terms: coupon.terms,
                },
              },
            },
          }
        : {}),
    };
  }

  private async applyRevisionUpdate(
    user: AuthenticatedUser,
    revision: any,
    dto: UpdatePromotionalItemDto,
  ) {
    const updated = await this.prisma.promotionalItem.update({
      where: { id: revision.id },
      data: this.promotionUpdateData(dto, revision),
      include: { offerDetail: true, coupon: true },
    });
    await this.audit.record({
      actor: user,
      action: 'promotion.revision_updated',
      entityType: 'PromotionalItem',
      entityId: revision.id,
      businessId: revision.businessId,
      before: revision,
      after: updated,
    });
    return updated;
  }

  private async createRevision(
    user: AuthenticatedUser,
    item: any,
    dto: UpdatePromotionalItemDto,
  ) {
    const offer = dto.offer
      ? {
          offerType: dto.offer.offerType ?? item.offerDetail?.offerType ?? 'GENERAL',
          price: dto.offer.price ?? item.offerDetail?.price,
          originalPrice:
            dto.offer.originalPrice ?? item.offerDetail?.originalPrice,
          terms: dto.offer.terms ?? item.offerDetail?.terms,
          redemptionInstructions:
            dto.offer.redemptionInstructions ??
            item.offerDetail?.redemptionInstructions,
          validityNotes:
            dto.offer.validityNotes ?? item.offerDetail?.validityNotes,
        }
      : item.offerDetail;
    const coupon = dto.coupon
      ? {
          code: dto.coupon.code,
          maxRedemptions: dto.coupon.maxRedemptions,
          perCustomerLimit: dto.coupon.perCustomerLimit ?? 1,
          terms: dto.coupon.terms ?? item.coupon?.terms,
        }
      : item.coupon;

    const revision = await this.prisma.promotionalItem.create({
      data: {
        businessId: item.businessId,
        itemType: item.itemType,
        title: dto.title ?? item.title,
        shortDescription:
          dto.shortDescription ?? item.shortDescription,
        imageUrl: dto.imageUrl !== undefined ? dto.imageUrl : item.imageUrl,
        mediaType: dto.mediaType ?? item.mediaType,
        destinationType:
          dto.destinationType ?? item.destinationType,
        destinationUrl: dto.destinationUrl ?? item.destinationUrl,
        ctaLabel: dto.ctaLabel ?? item.ctaLabel,
        ctaType: dto.ctaType ?? item.ctaType,
        productId: item.productId,
        serviceId: item.serviceId,
        startDate: dto.startDate
          ? new Date(dto.startDate)
          : item.startDate,
        endDate: dto.endDate ? new Date(dto.endDate) : item.endDate,
        revisionOfId: item.id,
        status: CONTENT_STATUS.DRAFT,
        participationInterest: item.participationInterest,
        createdById: user.id,
        ...(offer
          ? {
              offerDetail: {
                create: {
                  offerType: offer.offerType ?? 'GENERAL',
                  price: offer.price,
                  originalPrice: offer.originalPrice,
                  terms: offer.terms,
                  redemptionInstructions: offer.redemptionInstructions,
                  validityNotes: offer.validityNotes,
                },
              },
            }
          : {}),
        ...(coupon
          ? {
              coupon: {
                create: {
                  code: coupon.code,
                  maxRedemptions: coupon.maxRedemptions,
                  perCustomerLimit: coupon.perCustomerLimit ?? 1,
                  terms: coupon.terms,
                },
              },
            }
          : {}),
      },
      include: { offerDetail: true, coupon: true },
    });

    await this.audit.record({
      actor: user,
      action: 'promotion.revision_created',
      entityType: 'PromotionalItem',
      entityId: revision.id,
      businessId: item.businessId,
      before: { liveId: item.id, status: item.status },
      after: { revisionId: revision.id, status: revision.status },
    });

    return revision;
  }

  async deletePromotion(user: AuthenticatedUser, id: string) {
    const item = await this.findPromotionForWrite(user, id);
    if (![CONTENT_STATUS.DRAFT, CONTENT_STATUS.REJECTED].includes(item.status as any)) {
      throw new BadRequestException(
        'Only draft or rejected promotions can be deleted',
      );
    }
    if (item.version > 0) {
      throw new BadRequestException(
        'This promotion has a live approval history. Submit a new version or request changes instead of deleting it.',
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
      include: { business: true, offerDetail: true, coupon: true },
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

    const nextVersion = item.version + 1;
    const snapshot = JSON.stringify({
      title: item.title,
      shortDescription: item.shortDescription,
      imageUrl: item.imageUrl,
      mediaType: item.mediaType,
      destinationType: item.destinationType,
      destinationUrl: item.destinationUrl,
      ctaLabel: item.ctaLabel,
      ctaType: item.ctaType,
      startDate: item.startDate,
      endDate: item.endDate,
      offerDetail: item.offerDetail,
      coupon: item.coupon,
    });

    const updated = await this.prisma.promotionalItem.update({
      where: { id },
      data: {
        status: CONTENT_STATUS.SUBMITTED,
        version: nextVersion,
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
        version: nextVersion,
        snapshot,
        requestedById: user.id,
      },
    });

    await this.notifyAdmins(
      'Promotion awaiting review',
      `${item.business?.name ?? 'A business'} submitted "${item.title}" for approval.`,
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
    return item;
  }

  async getPromotionHistory(user: AuthenticatedUser, id: string) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      select: { id: true, businessId: true, version: true },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    await this.scope.assertBusinessAccess(user, item.businessId);

    const approvals = await this.prisma.approval.findMany({
      where: { entityType: 'PROMOTIONAL_ITEM', entityId: id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return {
      currentVersion: item.version,
      versions: approvals.map((approval) => ({
        id: approval.id,
        version: approval.version,
        status: approval.status,
        notes: approval.decisionNotes ?? approval.changesRequested,
        createdAt: approval.createdAt,
        decidedAt: approval.decidedAt,
        snapshot: approval.snapshot ? JSON.parse(approval.snapshot) : null,
      })),
    };
  }

  async setParticipationInterest(
    user: AuthenticatedUser,
    id: string,
    interested: boolean,
  ) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    await this.scope.assertBusinessAccess(user, item.businessId);

    if (
      ![CONTENT_STATUS.APPROVED, CONTENT_STATUS.ACTIVE].includes(
        item.status as any,
      )
    ) {
      throw new BadRequestException(
        'Only approved or active promotions can be nominated for rotation',
      );
    }

    const updated = await this.prisma.promotionalItem.update({
      where: { id },
      data: {
        participationInterest: interested,
        participationUpdatedAt: new Date(),
      },
    });

    await this.audit.record({
      actor: user,
      action: interested
        ? 'promotion.participation_nominated'
        : 'promotion.participation_withdrawn',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: { participationInterest: item.participationInterest },
      after: { participationInterest: updated.participationInterest },
    });

    return updated;
  }

  async syncFromCentral(user: AuthenticatedUser) {
    const accessToken = await this.central.getValidCentralToken(user.id);
    const info = await this.central.fetchUserInfo(accessToken);
    if (!isAllowedLinksRole(info.role)) {
      throw new BadRequestException(
        'Central Hub returned a non-business role for this account',
      );
    }
    await this.central.syncBusinessProfile(user.id, info);
    return this.getMe(user);
  }

  // -------------------------------------------------------------------------
  // Participation
  // -------------------------------------------------------------------------

  async getParticipation(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      include: {
        highStreet: {
          include: {
            rotators: {
              where: { rotatorType: ROTATOR_TYPE.HIGH_STREET },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });
    if (!business) throw new NotFoundException('Business not found');

    const rotator =
      business.highStreet?.rotators[0] ?? null;

    const [
      itemsByStatus,
      promotions,
      rotatorItems,
      eventCounts,
      eventsByRotator,
      groupMemberships,
    ] = await Promise.all([
        this.prisma.promotionalItem.groupBy({
          by: ['status'],
          where: { businessId, archivedAt: null },
          _count: { status: true },
        }),
        this.prisma.promotionalItem.findMany({
          where: { businessId, archivedAt: null },
          select: {
            id: true,
            title: true,
            itemType: true,
            status: true,
            version: true,
            participationInterest: true,
            participationUpdatedAt: true,
            endDate: true,
          },
          orderBy: { updatedAt: 'desc' },
          take: 100,
        }),
        rotator
          ? this.prisma.rotatorItem.findMany({
              where: { businessId, rotatorId: rotator.id },
              orderBy: { position: 'asc' },
              select: {
                id: true,
                promotionalItemId: true,
                status: true,
                position: true,
                weight: true,
                priority: true,
                startDate: true,
                endDate: true,
                scarcityLimit: true,
                deliveredCount: true,
                claimCount: true,
                pausedAt: true,
                pauseReason: true,
              },
            })
          : Promise.resolve([]),
        this.prisma.trackingEvent.groupBy({
          by: ['eventType'],
          where: {
            businessId,
            eventType: {
              in: [
                'IMPRESSION',
                'QR_SCAN',
                'OFFER_VIEW',
                'CLICK',
                'LEAD',
                'REDEMPTION',
              ],
            },
          },
          _count: { _all: true },
        }),
        this.prisma.trackingEvent.groupBy({
          by: ['rotatorId', 'eventType'],
          where: {
            businessId,
            rotatorId: { not: null },
            eventType: {
              in: [
                'IMPRESSION',
                'QR_SCAN',
                'OFFER_VIEW',
                'CLICK',
                'LEAD',
                'REDEMPTION',
              ],
            },
          },
          _count: { _all: true },
        }),
        this.prisma.groupMembership.findMany({
          where: { businessId },
          include: {
            group: {
              select: {
                id: true,
                slug: true,
                name: true,
                status: true,
                campaigns: {
                  where: {
                    campaignType: 'GROUP',
                    status: { in: ['active', 'scheduled', 'paused'] },
                  },
                  orderBy: { createdAt: 'desc' },
                  select: {
                    id: true,
                    slug: true,
                    name: true,
                    status: true,
                    startDate: true,
                    endDate: true,
                    participants: {
                      where: { businessId },
                      select: {
                        id: true,
                        promotionalItemId: true,
                        status: true,
                        promotionalItem: {
                          select: { id: true, title: true, status: true },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { joinedAt: 'desc' },
        }),
      ]);

    const inclusionByItemId = new Map(
      rotatorItems.map((item) => [item.promotionalItemId, item]),
    );

    const eventTotal = (types: string[]): number =>
      eventCounts
        .filter((row) => types.includes(row.eventType))
        .reduce((total, row) => total + row._count._all, 0);

    const rotatorIds = Array.from(
      new Set(
        eventsByRotator
          .map((row) => row.rotatorId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const rotatorNames = rotatorIds.length
      ? await this.prisma.rotator.findMany({
          where: { id: { in: rotatorIds } },
          select: { id: true, name: true },
        })
      : [];
    const nameById = new Map(rotatorNames.map((row) => [row.id, row.name]));

    const byRotatorMap = new Map<
      string,
      { rotatorId: string; name: string; impressions: number; clicks: number; claims: number }
    >();
    for (const row of eventsByRotator) {
      if (!row.rotatorId) continue;
      const entry = byRotatorMap.get(row.rotatorId) ?? {
        rotatorId: row.rotatorId,
        name: nameById.get(row.rotatorId) ?? 'Rotator',
        impressions: 0,
        clicks: 0,
        claims: 0,
      };
      if (row.eventType === 'IMPRESSION' || row.eventType === 'QR_SCAN') {
        entry.impressions += row._count._all;
      }
      if (row.eventType === 'CLICK') {
        entry.clicks += row._count._all;
      }
      if (row.eventType === 'LEAD' || row.eventType === 'REDEMPTION') {
        entry.claims += row._count._all;
      }
      byRotatorMap.set(row.rotatorId, entry);
    }

    return {
      highStreet: business.highStreet
        ? {
            id: business.highStreet.id,
            slug: business.highStreet.slug,
            name: business.highStreet.name,
            city: business.highStreet.city,
            borough: business.highStreet.borough,
            postcode: business.highStreet.postcode,
            status: business.highStreet.status,
          }
        : null,
      rotator: rotator
        ? {
            id: rotator.id,
            slug: rotator.slug,
            name: rotator.name,
            status: rotator.status,
            strategy: rotator.strategy,
          }
        : null,
      groups: groupMemberships.map((membership) => ({
        id: membership.group.id,
        slug: membership.group.slug,
        name: membership.group.name,
        status: membership.group.status,
        membership: {
          id: membership.id,
          role: membership.role,
          status: membership.status,
          joinedAt: membership.joinedAt,
        },
        campaigns: membership.group.campaigns.map((campaign) => ({
          id: campaign.id,
          slug: campaign.slug,
          name: campaign.name,
          status: campaign.status,
          startDate: campaign.startDate,
          endDate: campaign.endDate,
          participants: campaign.participants,
        })),
      })),
      items: promotions.map((item) => {
        const inclusion = inclusionByItemId.get(item.id) ?? null;
        return {
          ...item,
          inclusion: inclusion
            ? {
                rotatorItemId: inclusion.id,
                status: inclusion.status,
                position: inclusion.position,
                weight: inclusion.weight,
                priority: inclusion.priority,
                startDate: inclusion.startDate,
                endDate: inclusion.endDate,
                scarcityLimit: inclusion.scarcityLimit,
                deliveredCount: inclusion.deliveredCount,
                claimCount: inclusion.claimCount,
                pausedAt: inclusion.pausedAt,
                pauseReason: inclusion.pauseReason,
              }
            : null,
        };
      }),
      contentByStatus: itemsByStatus.reduce<Record<string, number>>((acc, row) => {
        acc[row.status] = row._count.status;
        return acc;
      }, {}),
      performance: {
        impressions: eventTotal(['IMPRESSION', 'QR_SCAN']),
        views: eventTotal(['OFFER_VIEW']),
        clicks: eventTotal(['CLICK']),
        claims: eventTotal(['LEAD', 'REDEMPTION']),
        byRotator: Array.from(byRotatorMap.values()),
      },
      notes:
        'High Street participation is reviewed and configured by 247GBS. Inclusion shows the current admin decision for each nominated item. Account Manager and field support remain in the 247GBS Affiliates platform.',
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
      include: {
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

  async getCampaignRequest(user: AuthenticatedUser, id: string) {
    const request = await this.prisma.campaignRequest.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            promotionalItem: {
              select: { id: true, title: true, status: true },
            },
          },
        },
      },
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
        desiredOutcome: dto.desiredOutcome,
        destinationUrl: dto.destinationUrl,
        contactDetails: dto.contactDetails,
        status: CAMPAIGN_REQUEST_STATUS.DRAFT,
      },
    });
    await this.syncCampaignRequestItems(
      businessId,
      request.id,
      dto.promotionalItemIds,
    );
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
        desiredOutcome: dto.desiredOutcome,
        destinationUrl: dto.destinationUrl,
        contactDetails: dto.contactDetails,
      },
    });
    await this.syncCampaignRequestItems(
      request.businessId,
      id,
      dto.promotionalItemIds,
    );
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

  private async syncCampaignRequestItems(
    businessId: string,
    requestId: string,
    promotionalItemIds?: string[],
  ) {
    if (promotionalItemIds === undefined) return;
    const ids = Array.from(new Set(promotionalItemIds.filter(Boolean)));

    if (ids.length > 0) {
      const items = await this.prisma.promotionalItem.findMany({
        where: { id: { in: ids }, businessId },
        select: { id: true, status: true, title: true },
      });
      if (items.length !== ids.length) {
        throw new BadRequestException(
          'One or more selected promotions could not be found',
        );
      }
      const ineligible = items.find(
        (item) =>
          ![CONTENT_STATUS.APPROVED, CONTENT_STATUS.ACTIVE].includes(
            item.status as any,
          ),
      );
      if (ineligible) {
        throw new BadRequestException(
          `"${ineligible.title}" is ${ineligible.status} and cannot be included`,
        );
      }
    }

    await this.prisma.$transaction([
      this.prisma.campaignRequestItem.deleteMany({
        where: { requestId },
      }),
      ...(ids.length
        ? [
            this.prisma.campaignRequestItem.createMany({
              data: ids.map((promotionalItemId) => ({
                requestId,
                promotionalItemId,
                businessId,
              })),
            }),
          ]
        : []),
    ]);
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
