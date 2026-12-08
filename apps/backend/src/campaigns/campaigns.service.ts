import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';
import { BusinessScopeService } from '../common/business-scope.service';
import { NotificationsService } from '../notifications/notifications.service';
import { QrService } from '../qr/qr.service';
import { PlanService } from '../mcom/plan/plan.service';
import { RotatorCacheService } from '../storefront/rotator/rotator-cache.service';
import type { AuthenticatedUser } from '../common/access-control';
import {
  CAMPAIGN_CONTENT_TYPE,
  CAMPAIGN_EDITABLE_STATUSES,
  CAMPAIGN_PLACEMENT,
  CAMPAIGN_STATUS,
  CONTENT_STATUS,
  QR_DESTINATION_TYPE,
  ROTATOR_ELIGIBLE_CONTENT_STATUSES,
  ROTATOR_ITEM_STATUS,
  ROTATOR_STATUS,
  ROTATOR_TYPE,
  USER_ROLES,
  canTransitionCampaign,
} from '../common/domain.constants';
import {
  CampaignDecisionDto,
  CreateCampaignDto,
  UpdateCampaignDto,
} from './dto/campaign.dto';

const CAMPAIGN_INCLUDE = {
  business: { select: { id: true, name: true, logoUrl: true } },
  highStreet: { select: { id: true, name: true, slug: true } },
  steps: { orderBy: { position: 'asc' as const } },
  collectionItems: {
    orderBy: { position: 'asc' as const },
    include: {
      includedCampaign: {
        select: {
          id: true,
          slug: true,
          name: true,
          title: true,
          contentType: true,
          status: true,
          imageUrl: true,
          imageUrls: true,
          shortDescription: true,
          ctaLabel: true,
          destinationUrl: true,
          externalCouponCode: true,
        },
      },
    },
  },
  _count: { select: { rotatorItems: true } },
};

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: BusinessScopeService,
    private readonly notifications: NotificationsService,
    private readonly cache: RotatorCacheService,
    private readonly qr: QrService,
    private readonly plans: PlanService,
  ) {}

  // -------------------------------------------------------------------------
  // Business campaign authoring
  // -------------------------------------------------------------------------

  async getBusinessCampaigns(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const [campaigns, eligible] = await Promise.all([
      this.prisma.campaign.findMany({
        where: { businessId },
        include: CAMPAIGN_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.eligibleCollectionCampaigns(businessId),
    ]);
    return { campaigns, collectionEligible: eligible };
  }

  async getBusinessCampaign(user: AuthenticatedUser, id: string) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: CAMPAIGN_INCLUDE,
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (campaign.businessId !== businessId) {
      throw new ForbiddenException('You do not have access to this campaign');
    }
    return campaign;
  }

  async createBusinessCampaign(
    user: AuthenticatedUser,
    dto: CreateCampaignDto,
  ) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    return this.createCampaign(user, dto, businessId);
  }

  async updateBusinessCampaign(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateCampaignDto,
  ) {
    const campaign = await this.getBusinessCampaign(user, id);
    const isLiveHighStreet =
      campaign.placement === CAMPAIGN_PLACEMENT.HIGH_STREET &&
      [CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.SCHEDULED].includes(
        campaign.status as never,
      );
    if (
      !isLiveHighStreet &&
      !CAMPAIGN_EDITABLE_STATUSES.includes(campaign.status as never)
    ) {
      throw new BadRequestException(
        `A campaign in "${campaign.status}" can no longer be edited`,
      );
    }
    if (dto.contentType && dto.contentType !== campaign.contentType) {
      throw new BadRequestException(
        'Campaign type cannot be changed after creation',
      );
    }
    if (dto.placement && dto.placement !== campaign.placement) {
      throw new BadRequestException(
        'Campaign placement cannot be changed after creation',
      );
    }

    const quotas = await this.plans.getQuotasForBusiness(campaign.businessId);
    let galleryUpdate: { imageUrl: string | null; imageUrls: string[] } | null =
      null;
    if (dto.imageUrls !== undefined || dto.imageUrl !== undefined) {
      const gallery = this.normalizeGallery(
        dto.imageUrl ?? campaign.imageUrl,
        dto.imageUrls ?? campaign.imageUrls,
        quotas.maxImagesPerCampaign,
      );
      galleryUpdate = {
        imageUrl: gallery[0] ?? null,
        imageUrls: gallery,
      };
    }

    const data: Record<string, unknown> = {
      name: dto.name ?? undefined,
      title: dto.title ?? undefined,
      category: dto.category ?? undefined,
      duration: dto.duration ?? undefined,
      shortDescription: dto.description ?? undefined,
      ...(galleryUpdate
        ? {
            imageUrl: galleryUpdate.imageUrl,
            imageUrls: galleryUpdate.imageUrls,
          }
        : {}),
      destinationType: dto.destinationType ?? undefined,
      destinationUrl: dto.destinationUrl ?? undefined,
      ctaLabel: dto.ctaLabel ?? undefined,
      ctaType: dto.ctaType ?? undefined,
      offerType: dto.offerType ?? undefined,
      price:
        campaign.contentType === CAMPAIGN_CONTENT_TYPE.COUPON
          ? undefined
          : dto.price ?? undefined,
      originalPrice:
        campaign.contentType === CAMPAIGN_CONTENT_TYPE.OFFER
          ? dto.originalPrice ?? undefined
          : undefined,
      externalCouponCode:
        dto.externalCouponCode !== undefined
          ? this.normalizeCouponCode(dto.externalCouponCode)
          : undefined,
      terms: dto.terms ?? undefined,
      validityNotes: dto.validityNotes ?? undefined,
      startDate:
        dto.startDate === undefined
          ? undefined
          : dto.startDate
            ? new Date(dto.startDate)
            : null,
      endDate:
        dto.endDate === undefined
          ? undefined
          : dto.endDate
            ? new Date(dto.endDate)
            : null,
      ...(isLiveHighStreet
        ? {}
        : {
            status: CAMPAIGN_STATUS.PENDING,
            reviewNotes: null,
            reviewedById: null,
            reviewedAt: null,
          }),
    };

    if (dto.destinationUrl !== undefined) {
      this.assertDestinationUrl(dto.destinationUrl);
    }
    const nextStart =
      dto.startDate !== undefined
        ? dto.startDate
        : campaign.startDate
          ? campaign.startDate.toISOString()
          : null;
    const nextEnd =
      dto.endDate !== undefined
        ? dto.endDate
        : campaign.endDate
          ? campaign.endDate.toISOString()
          : null;
    // An already-running campaign legitimately has a start date in the past.
    // Only validate the date when it is actually being changed.
    const startChanged =
      dto.startDate !== undefined &&
      (campaign.startDate?.toISOString().slice(0, 10) ?? '') !==
        (dto.startDate ?? '').slice(0, 10);
    if (nextStart && (startChanged || !campaign.startDate)) {
      this.assertStartNotPast(nextStart);
    }
    if (nextStart && nextEnd) {
      this.assertDateRange(nextStart, nextEnd);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.campaign.update({ where: { id }, data });

      if (dto.instructions !== undefined) {
        await this.syncSteps(tx, id, dto.instructions);
      }
      if (dto.includedCampaignIds !== undefined) {
        if (campaign.contentType !== CAMPAIGN_CONTENT_TYPE.COLLECTION) {
          throw new BadRequestException(
            'Only collection campaigns can include other campaigns',
          );
        }
        await this.syncCollection(
          tx,
          campaign.businessId,
          id,
          dto.includedCampaignIds,
        );
      }
      return row;
    });

    if (isLiveHighStreet) {
      const now = new Date();
      const nextStatus =
        updated.startDate && updated.startDate > now
          ? CAMPAIGN_STATUS.SCHEDULED
          : CAMPAIGN_STATUS.ACTIVE;
      await this.prisma.$transaction([
        this.prisma.campaign.update({
          where: { id },
          data: { status: nextStatus },
        }),
        this.prisma.rotatorItem.updateMany({
          where: { campaignId: id },
          data: {
            startDate: updated.startDate,
            endDate: updated.endDate,
            status: ROTATOR_ITEM_STATUS.INCLUDED,
            pausedAt: null,
            pauseReason: null,
          },
        }),
      ]);
      this.cache.invalidateAll();
    }

    await this.audit.record({
      actor: user,
      action: 'campaign.updated',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
      before: campaign,
      after: updated,
    });

    return this.getAdminCampaign(id);
  }

  async cancelBusinessCampaign(user: AuthenticatedUser, id: string) {
    const campaign = await this.getBusinessCampaign(user, id);
    if (
      [
        CAMPAIGN_STATUS.COMPLETED,
        CAMPAIGN_STATUS.CANCELLED,
      ].includes(campaign.status as never)
    ) {
      throw new BadRequestException('This campaign can no longer be cancelled');
    }

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CAMPAIGN_STATUS.CANCELLED,
        cancelledAt: new Date(),
      },
    });
    await this.prisma.rotatorItem.updateMany({
      where: { campaignId: id },
      data: { status: ROTATOR_ITEM_STATUS.REMOVED, pausedAt: new Date() },
    });
    this.cache.invalidateAll();

    await this.audit.record({
      actor: user,
      action: 'campaign.cancelled',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
      before: { status: campaign.status },
      after: { status: updated.status },
    });
    return updated;
  }

  async previewBusinessCampaign(user: AuthenticatedUser, id: string) {
    const campaign = await this.getBusinessCampaign(user, id);
    return this.toPublicProjection(campaign);
  }

  /**
   * Returns the public destination link for a campaign plus its trackable QR
   * code. High Street campaigns share the High Street rotator link/QR; every
   * independent campaign (collection or single campaign) has its own.
   */
  async getBusinessCampaignQr(user: AuthenticatedUser, id: string) {
    const campaign = await this.getBusinessCampaign(user, id);
    const live = [
      CAMPAIGN_STATUS.ACTIVE,
      CAMPAIGN_STATUS.SCHEDULED,
    ].includes(campaign.status as never);

    if (campaign.placement === CAMPAIGN_PLACEMENT.HIGH_STREET) {
      if (!campaign.highStreet) {
        throw new BadRequestException(
          'This campaign is not attached to a High Street QLink yet',
        );
      }
      const link = `/h/${campaign.highStreet.slug}`;
      const qr = live ? await this.ensureHighStreetQr(campaign, user) : null;
      return this.campaignSharePayload(campaign, link, qr, live);
    }

    if (campaign.placement === CAMPAIGN_PLACEMENT.INDEPENDENT) {
      const link = `/i/${campaign.slug}`;
      const qr = live ? await this.ensureIndependentQr(campaign, user) : null;
      return this.campaignSharePayload(campaign, link, qr, live);
    }

    throw new BadRequestException(
      'This campaign does not have a public link yet',
    );
  }

  private campaignSharePayload(
    campaign: any,
    link: string,
    qr: any | null,
    live: boolean,
  ) {
    return {
      link,
      placement: campaign.placement,
      ready: Boolean(live && qr),
      message: live
        ? null
        : 'This campaign will get its public link and QR code once it is approved.',
      publicCode: qr?.publicCode ?? null,
      qrId: qr?.id ?? null,
      qr: qr
        ? {
            id: qr.id,
            publicCode: qr.publicCode,
            publicUrl: this.qr.publicUrl(qr.publicCode),
            artworkPath: `/public/q/${qr.publicCode}/artwork.svg`,
            artworkPngPath: `/public/q/${qr.publicCode}/artwork.png`,
            status: qr.status,
            scanCount: qr.scanCount ?? 0,
            lastScanAt: qr.lastScanAt ?? null,
          }
        : null,
    };
  }

  private async ensureHighStreetQr(campaign: any, user: AuthenticatedUser) {
    const highStreet = campaign.highStreet;
    if (!highStreet) {
      throw new BadRequestException(
        'This campaign is not attached to a High Street QLink yet',
      );
    }
    const existing = await this.prisma.qRCode.findFirst({
      where: {
        destinationType: QR_DESTINATION_TYPE.HIGH_STREET,
        highStreetId: highStreet.id,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (existing) {
      if (existing.status === 'draft') {
        try {
          return await this.qr.activate(user, existing.id);
        } catch {
          return existing;
        }
      }
      return existing;
    }

    const created = await this.qr.create(
      user,
      {
        label: `${highStreet.name} High Street`,
        destinationType: QR_DESTINATION_TYPE.HIGH_STREET,
        targetId: highStreet.id,
      } as any,
      `high-street-${highStreet.id}`,
    );
    try {
      return await this.qr.activate(user, created.id);
    } catch {
      return created;
    }
  }

  async getEligibleCollectionCampaigns(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    return this.eligibleCollectionCampaigns(businessId);
  }

  private eligibleCollectionCampaigns(businessId: string) {
    return this.prisma.campaign.findMany({
      where: {
        businessId,
        status: { in: [CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.SCHEDULED] },
        contentType: { not: CAMPAIGN_CONTENT_TYPE.COLLECTION },
      },
      select: {
        id: true,
        slug: true,
        name: true,
        title: true,
        contentType: true,
        imageUrl: true,
        imageUrls: true,
        shortDescription: true,
        startDate: true,
        endDate: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // -------------------------------------------------------------------------
  // Admin campaign management
  // -------------------------------------------------------------------------

  async list(filters: {
    status?: string;
    placement?: string;
    contentType?: string;
    businessId?: string;
    highStreetId?: string;
    search?: string;
  }) {
    return this.prisma.campaign.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.placement ? { placement: filters.placement } : {}),
        ...(filters.contentType ? { contentType: filters.contentType } : {}),
        ...(filters.businessId ? { businessId: filters.businessId } : {}),
        ...(filters.highStreetId ? { highStreetId: filters.highStreetId } : {}),
        ...(filters.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: 'insensitive' } },
                { title: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: CAMPAIGN_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAdminCampaign(id: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: {
        ...CAMPAIGN_INCLUDE,
        rotatorItems: {
          include: {
            rotator: { select: { id: true, name: true, slug: true } },
          },
          orderBy: { position: 'asc' },
        },
      },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  async getHighStreetLocationTree() {
    const [highStreets, grouped] = await Promise.all([
      this.prisma.highStreet.findMany({
        where: { status: { not: 'archived' } },
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          borough: true,
          status: true,
        },
        orderBy: [{ city: 'asc' }, { borough: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.campaign.groupBy({
        by: ['highStreetId', 'status'],
        where: {
          placement: CAMPAIGN_PLACEMENT.HIGH_STREET,
          highStreetId: { not: null },
          status: {
            in: [
              CAMPAIGN_STATUS.ACTIVE,
              CAMPAIGN_STATUS.SCHEDULED,
              CAMPAIGN_STATUS.PENDING,
            ],
          },
        },
        _count: { _all: true },
      }),
    ]);

    const counts = new Map<
      string,
      { campaignCount: number; pendingCount: number }
    >();
    for (const row of grouped) {
      if (!row.highStreetId) continue;
      const entry = counts.get(row.highStreetId) ?? {
        campaignCount: 0,
        pendingCount: 0,
      };
      if (row.status === CAMPAIGN_STATUS.PENDING) {
        entry.pendingCount += row._count._all;
      } else {
        entry.campaignCount += row._count._all;
      }
      counts.set(row.highStreetId, entry);
    }

    const cities = new Map<
      string,
      {
        name: string;
        campaignCount: number;
        pendingCount: number;
        boroughs: Map<
          string,
          {
            name: string;
            campaignCount: number;
            pendingCount: number;
            highStreets: Array<{
              id: string;
              name: string;
              slug: string;
              status: string;
              campaignCount: number;
              pendingCount: number;
            }>;
          }
        >;
      }
    >();

    for (const highStreet of highStreets) {
      const cityName = highStreet.city?.trim() || 'Unassigned';
      const boroughName = highStreet.borough?.trim() || 'Unassigned';
      const count = counts.get(highStreet.id) ?? {
        campaignCount: 0,
        pendingCount: 0,
      };

      let city = cities.get(cityName);
      if (!city) {
        city = {
          name: cityName,
          campaignCount: 0,
          pendingCount: 0,
          boroughs: new Map(),
        };
        cities.set(cityName, city);
      }

      let borough = city.boroughs.get(boroughName);
      if (!borough) {
        borough = {
          name: boroughName,
          campaignCount: 0,
          pendingCount: 0,
          highStreets: [],
        };
        city.boroughs.set(boroughName, borough);
      }

      city.campaignCount += count.campaignCount;
      city.pendingCount += count.pendingCount;
      borough.campaignCount += count.campaignCount;
      borough.pendingCount += count.pendingCount;
      borough.highStreets.push({
        id: highStreet.id,
        name: highStreet.name,
        slug: highStreet.slug,
        status: highStreet.status,
        ...count,
      });
    }

    const cityRows = Array.from(cities.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((city) => ({
        name: city.name,
        campaignCount: city.campaignCount,
        pendingCount: city.pendingCount,
        boroughs: Array.from(city.boroughs.values())
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((borough) => ({
            name: borough.name,
            campaignCount: borough.campaignCount,
            pendingCount: borough.pendingCount,
            highStreets: borough.highStreets.sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
          })),
      }));

    return {
      cities: cityRows,
      totals: {
        cities: cityRows.length,
        highStreets: highStreets.length,
        campaignCount: cityRows.reduce((sum, city) => sum + city.campaignCount, 0),
        pendingCount: cityRows.reduce((sum, city) => sum + city.pendingCount, 0),
      },
    };
  }

  async getHighStreetLocationDetail(highStreetId: string) {
    const highStreet = await this.prisma.highStreet.findUnique({
      where: { id: highStreetId },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        borough: true,
        postcode: true,
        status: true,
        isActive: true,
        rotators: {
          where: { rotatorType: ROTATOR_TYPE.HIGH_STREET },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            name: true,
            slug: true,
            strategy: true,
            status: true,
          },
        },
      },
    });
    if (!highStreet) throw new NotFoundException('High Street not found');
    const { rotators, ...highStreetDetails } = highStreet;

    const campaigns = await this.prisma.campaign.findMany({
      where: {
        highStreetId,
        placement: CAMPAIGN_PLACEMENT.HIGH_STREET,
        status: {
          in: [
            CAMPAIGN_STATUS.ACTIVE,
            CAMPAIGN_STATUS.SCHEDULED,
            CAMPAIGN_STATUS.PENDING,
          ],
        },
      },
      include: {
        business: { select: { id: true, name: true, logoUrl: true } },
        highStreet: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const active = campaigns.filter((campaign) =>
      [CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.SCHEDULED].includes(
        campaign.status as never,
      ),
    );
    const pending = campaigns
      .filter((campaign) => campaign.status === CAMPAIGN_STATUS.PENDING)
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );

    return {
      highStreet: highStreetDetails,
      rotator: rotators[0] ?? null,
      active,
      pending,
      counts: { active: active.length, pending: pending.length },
    };
  }

  async getHighStreetShare(
    user: AuthenticatedUser,
    highStreetId: string,
  ) {
    const highStreet = await this.prisma.highStreet.findUnique({
      where: { id: highStreetId },
      select: { id: true, name: true, slug: true, status: true },
    });
    if (!highStreet) throw new NotFoundException('High Street not found');

    const qr = await this.ensureHighStreetQr({ highStreet }, user);
    return this.campaignSharePayload(
      { placement: CAMPAIGN_PLACEMENT.HIGH_STREET },
      `/h/${highStreet.slug}`,
      qr,
      true,
    );
  }

  async bulkApproveHighStreetCampaigns(
    user: AuthenticatedUser,
    dto: { highStreetId: string; campaignIds?: string[]; notes?: string },
  ) {
    const now = new Date();
    const highStreet = await this.prisma.highStreet.findUnique({
      where: { id: dto.highStreetId },
      include: {
        rotators: {
          where: { rotatorType: ROTATOR_TYPE.HIGH_STREET },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!highStreet) throw new NotFoundException('High Street not found');
    if (highStreet.status === 'archived') {
      throw new BadRequestException(
        `The High Street "${highStreet.name}" is archived. Restore it before approving campaigns.`,
      );
    }
    if (highStreet.status === 'paused' || highStreet.status === 'closed') {
      throw new BadRequestException(
        `The High Street "${highStreet.name}" is ${highStreet.status}. Activate it before approving campaigns.`,
      );
    }

    const requestedIds = dto.campaignIds?.length
      ? Array.from(new Set(dto.campaignIds.filter(Boolean)))
      : undefined;

    const campaigns = await this.prisma.campaign.findMany({
      where: {
        highStreetId: highStreet.id,
        placement: CAMPAIGN_PLACEMENT.HIGH_STREET,
        status: CAMPAIGN_STATUS.PENDING,
        ...(requestedIds ? { id: { in: requestedIds } } : {}),
      },
      select: {
        id: true,
        name: true,
        title: true,
        contentType: true,
        placement: true,
        businessId: true,
        startDate: true,
        endDate: true,
        createdById: true,
      },
    });

    if (!campaigns.length) {
      return {
        approved: 0,
        active: 0,
        scheduled: 0,
        skipped: requestedIds?.length ?? 0,
        campaignIds: [] as string[],
      };
    }

    const campaignIds = campaigns.map((campaign) => campaign.id);
    const businessIds = Array.from(
      new Set(campaigns.map((campaign) => campaign.businessId)),
    );
    const businesses = await this.prisma.businessProfile.findMany({
      where: { id: { in: businessIds } },
      select: {
        id: true,
        userId: true,
        name: true,
        status: true,
        subscriptionStatus: true,
        planExpiresAt: true,
      },
    });
    const businessMap = new Map(
      businesses.map((business) => [business.id, business]),
    );
    const priorityByBusiness = new Map<string, number>();
    await Promise.all(
      businessIds.map(async (businessId) => {
        const quotas = await this.plans.getQuotasForBusiness(businessId);
        priorityByBusiness.set(businessId, quotas.highStreetPriority);
      }),
    );

    for (const campaign of campaigns) {
      const business = businessMap.get(campaign.businessId);
      if (!business) {
        throw new BadRequestException(
          `"${campaign.name}" is not attached to a business that can be approved.`,
        );
      }
      if (business.status !== 'active') {
        throw new BadRequestException(
          `"${campaign.name}" belongs to "${business.name}", which is not active.`,
        );
      }
      if (business.subscriptionStatus !== 'active') {
        throw new BadRequestException(
          `"${campaign.name}" belongs to "${business.name}", whose subscription is not active.`,
        );
      }
      if (business.planExpiresAt && business.planExpiresAt < now) {
        throw new BadRequestException(
          `"${campaign.name}" belongs to "${business.name}", whose plan has expired.`,
        );
      }
    }

    if (highStreet.status !== 'active' || !highStreet.isActive) {
      await this.prisma.highStreet.update({
        where: { id: highStreet.id },
        data: { status: 'active', isActive: true, archivedAt: null },
      });
      await this.audit.record({
        actor: user,
        action: 'admin.high_street.auto_activated',
        entityType: 'HighStreet',
        entityId: highStreet.id,
        before: { status: highStreet.status, isActive: highStreet.isActive },
        after: { status: 'active', isActive: true },
      });
    }

    let rotator = highStreet.rotators[0] ?? null;
    if (!rotator) {
      const slug = await this.uniqueRotatorSlug(
        `${highStreet.slug}-rotator`,
      );
      rotator = await this.prisma.rotator.create({
        data: {
          slug,
          name: `${highStreet.name} QLink`,
          rotatorType: ROTATOR_TYPE.HIGH_STREET,
          highStreetId: highStreet.id,
          status: ROTATOR_STATUS.ACTIVE,
          // Weighted round-robin keeps higher plan priorities more frequent
          // while guaranteeing every participant still appears.
          strategy: 'split',
          createdById: user.id,
          activatedById: user.id,
          activatedAt: now,
        },
      });
      await this.audit.record({
        actor: user,
        action: 'admin.rotator.auto_created',
        entityType: 'Rotator',
        entityId: rotator.id,
        after: { status: rotator.status, highStreetId: highStreet.id },
      });
    } else if (rotator.status !== ROTATOR_STATUS.ACTIVE) {
      if (
        rotator.status === ROTATOR_STATUS.PAUSED ||
        rotator.status === ROTATOR_STATUS.CLOSED
      ) {
        throw new BadRequestException(
          `The QLink for "${highStreet.name}" is ${rotator.status}. Resume it before approving campaigns.`,
        );
      }
      rotator = await this.prisma.rotator.update({
        where: { id: rotator.id },
        data: {
          status: ROTATOR_STATUS.ACTIVE,
          activatedById: rotator.activatedById ?? user.id,
          activatedAt: rotator.activatedAt ?? now,
          pausedAt: null,
          pauseReason: null,
          closedAt: null,
        },
      });
    }

    const scheduledIds = campaigns
      .filter(
        (campaign) => campaign.startDate && campaign.startDate > now,
      )
      .map((campaign) => campaign.id);
    const activeIds = campaignIds.filter(
      (id) => !scheduledIds.includes(id),
    );

    const approvalData = campaigns.map((campaign) => ({
      entityType: 'CAMPAIGN',
      entityId: campaign.id,
      status: 'approved',
      version: 1,
      snapshot: JSON.stringify({
        name: campaign.name,
        title: campaign.title,
        contentType: campaign.contentType,
        placement: campaign.placement,
      }),
      requestedById: campaign.createdById,
      reviewerId: user.id,
      decisionNotes: dto.notes ?? null,
      decidedAt: now,
    }));

    await this.prisma.$transaction(async (tx) => {
      const sharedReview = {
        reviewedById: user.id,
        reviewedAt: now,
        reviewNotes: dto.notes ?? null,
        approvedById: user.id,
        approvedAt: now,
        activatedById: user.id,
        activatedAt: now,
        pausedAt: null,
        pausedReason: null,
      };

      if (activeIds.length) {
        await tx.campaign.updateMany({
          where: {
            id: { in: activeIds },
            status: CAMPAIGN_STATUS.PENDING,
          },
          data: { ...sharedReview, status: CAMPAIGN_STATUS.ACTIVE },
        });
      }
      if (scheduledIds.length) {
        await tx.campaign.updateMany({
          where: {
            id: { in: scheduledIds },
            status: CAMPAIGN_STATUS.PENDING,
          },
          data: { ...sharedReview, status: CAMPAIGN_STATUS.SCHEDULED },
        });
      }

      const max = await tx.rotatorItem.aggregate({
        where: { rotatorId: rotator!.id },
        _max: { position: true },
      });
      const existingItems = await tx.rotatorItem.findMany({
        where: {
          rotatorId: rotator!.id,
          campaignId: { in: campaignIds },
        },
        select: { campaignId: true },
      });
      const existingIds = new Set(
        existingItems.map((item) => item.campaignId),
      );
      if (existingIds.size) {
        await tx.rotatorItem.updateMany({
          where: {
            rotatorId: rotator!.id,
            campaignId: { in: [...existingIds] },
          },
          data: {
            status: ROTATOR_ITEM_STATUS.INCLUDED,
            pausedAt: null,
            pauseReason: null,
          },
        });

        // Refresh the frequency weight from each business's current plan so a
        // plan upgrade/downgrade is reflected the next time campaigns are
        // approved.
        for (const [businessId, priority] of priorityByBusiness) {
          await tx.rotatorItem.updateMany({
            where: {
              rotatorId: rotator!.id,
              businessId,
              campaignId: { in: [...existingIds] },
            },
            data: { weight: priority },
          });
        }
      }

      let position = (max._max.position ?? -1) + 1;
      const newItems = campaigns
        .filter((campaign) => !existingIds.has(campaign.id))
        .map((campaign) => ({
          rotatorId: rotator!.id,
          campaignId: campaign.id,
          businessId: campaign.businessId,
          position: position++,
          weight: priorityByBusiness.get(campaign.businessId) ?? 1,
          priority: 0,
          status: ROTATOR_ITEM_STATUS.INCLUDED,
          startDate: campaign.startDate,
          endDate: campaign.endDate,
          createdById: user.id,
        }));
      if (newItems.length) {
        await tx.rotatorItem.createMany({
          data: newItems,
          skipDuplicates: true,
        });
      }

      await tx.approval.createMany({ data: approvalData });
    });

    const notifications = Array.from(businessIds)
      .map((businessId) => {
        const business = businessMap.get(businessId);
        if (!business?.userId) return null;
        const count = campaigns.filter(
          (campaign) => campaign.businessId === businessId,
        ).length;
        return {
          userId: business.userId,
          type: 'campaign',
          title:
            count === 1 ? 'Campaign approved' : `${count} campaigns approved`,
          body:
            count === 1
              ? `Your campaign is now live in ${highStreet.name}.`
              : `${count} campaigns are now live in ${highStreet.name}.`,
          link: '/dashboard/campaigns',
        };
      })
      .filter(
        (
          row,
        ): row is {
          userId: string;
          type: string;
          title: string;
          body: string;
          link: string;
        } => Boolean(row),
      );
    if (notifications.length) {
      await this.notifications.createMany(notifications);
    }

    await this.audit.record({
      actor: user,
      action: 'campaign.bulk_approved',
      entityType: 'HighStreet',
      entityId: highStreet.id,
      metadata: {
        highStreetId: highStreet.id,
        campaignIds,
        approved: campaigns.length,
        active: activeIds.length,
        scheduled: scheduledIds.length,
        skipped: requestedIds ? requestedIds.length - campaigns.length : 0,
      },
    });
    this.cache.invalidateAll();

    return {
      approved: campaigns.length,
      active: activeIds.length,
      scheduled: scheduledIds.length,
      skipped: requestedIds ? requestedIds.length - campaigns.length : 0,
      campaignIds,
    };
  }

  async createForBusiness(
    user: AuthenticatedUser,
    dto: CreateCampaignDto,
    businessId: string,
  ) {
    return this.createCampaign(user, dto, businessId);
  }

  /**
   * Admin edit path. Admins can correct any campaign, including the schedule of
   * an already-live campaign, without sending it back through approval.
   */
  async updateByAdmin(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateCampaignDto,
  ) {
    const campaign = await this.getAdminCampaign(id);

    if (dto.contentType && dto.contentType !== campaign.contentType) {
      throw new BadRequestException(
        'Campaign type cannot be changed after creation',
      );
    }
    if (dto.placement && dto.placement !== campaign.placement) {
      throw new BadRequestException(
        'Campaign placement cannot be changed after creation',
      );
    }

    const quotas = await this.plans.getQuotasForBusiness(campaign.businessId);
    let galleryUpdate: { imageUrl: string | null; imageUrls: string[] } | null =
      null;
    if (dto.imageUrls !== undefined || dto.imageUrl !== undefined) {
      const gallery = this.normalizeGallery(
        dto.imageUrl ?? campaign.imageUrl,
        dto.imageUrls ?? campaign.imageUrls,
        quotas.maxImagesPerCampaign,
      );
      galleryUpdate = {
        imageUrl: gallery[0] ?? null,
        imageUrls: gallery,
      };
    }

    const data: Record<string, unknown> = {
      name: dto.name ?? undefined,
      title: dto.title ?? undefined,
      category: dto.category ?? undefined,
      duration: dto.duration ?? undefined,
      shortDescription: dto.description ?? undefined,
      ...(galleryUpdate
        ? {
            imageUrl: galleryUpdate.imageUrl,
            imageUrls: galleryUpdate.imageUrls,
          }
        : {}),
      destinationType: dto.destinationType ?? undefined,
      destinationUrl: dto.destinationUrl ?? undefined,
      ctaLabel: dto.ctaLabel ?? undefined,
      ctaType: dto.ctaType ?? undefined,
      offerType: dto.offerType ?? undefined,
      price:
        campaign.contentType === CAMPAIGN_CONTENT_TYPE.COUPON
          ? undefined
          : dto.price ?? undefined,
      originalPrice:
        campaign.contentType === CAMPAIGN_CONTENT_TYPE.OFFER
          ? dto.originalPrice ?? undefined
          : undefined,
      externalCouponCode:
        dto.externalCouponCode !== undefined
          ? this.normalizeCouponCode(dto.externalCouponCode)
          : undefined,
      terms: dto.terms ?? undefined,
      validityNotes: dto.validityNotes ?? undefined,
      startDate:
        dto.startDate === undefined
          ? undefined
          : dto.startDate
            ? new Date(dto.startDate)
            : null,
      endDate:
        dto.endDate === undefined
          ? undefined
          : dto.endDate
            ? new Date(dto.endDate)
            : null,
    };

    if (dto.destinationUrl !== undefined) {
      this.assertDestinationUrl(dto.destinationUrl);
    }

    const nextStart =
      dto.startDate !== undefined
        ? dto.startDate
        : campaign.startDate
          ? campaign.startDate.toISOString()
          : null;
    const nextEnd =
      dto.endDate !== undefined
        ? dto.endDate
        : campaign.endDate
          ? campaign.endDate.toISOString()
          : null;
    const startChanged =
      dto.startDate !== undefined &&
      (campaign.startDate?.toISOString().slice(0, 10) ?? '') !==
        (dto.startDate ?? '').slice(0, 10);
    if (nextStart && (startChanged || !campaign.startDate)) {
      this.assertStartNotPast(nextStart);
    }
    if (nextStart && nextEnd) {
      this.assertDateRange(nextStart, nextEnd);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.campaign.update({ where: { id }, data });

      if (dto.instructions !== undefined) {
        await this.syncSteps(tx, id, dto.instructions);
      }
      if (dto.includedCampaignIds !== undefined) {
        if (campaign.contentType !== CAMPAIGN_CONTENT_TYPE.COLLECTION) {
          throw new BadRequestException(
            'Only collection campaigns can include other campaigns',
          );
        }
        await this.syncCollection(
          tx,
          campaign.businessId,
          id,
          dto.includedCampaignIds,
        );
      }
      return row;
    });

    if (campaign.placement === CAMPAIGN_PLACEMENT.HIGH_STREET) {
      const now = new Date();
      const isLive = [
        CAMPAIGN_STATUS.ACTIVE,
        CAMPAIGN_STATUS.SCHEDULED,
      ].includes(campaign.status as never);
      if (isLive) {
        const nextStatus =
          updated.endDate && updated.endDate < now
            ? CAMPAIGN_STATUS.COMPLETED
            : updated.startDate && updated.startDate > now
              ? CAMPAIGN_STATUS.SCHEDULED
              : CAMPAIGN_STATUS.ACTIVE;
        await this.prisma.$transaction([
          this.prisma.campaign.update({
            where: { id },
            data: {
              status: nextStatus,
              ...(nextStatus === CAMPAIGN_STATUS.COMPLETED
                ? { completedAt: now }
                : {}),
            },
          }),
          this.prisma.rotatorItem.updateMany({
            where: { campaignId: id },
            data: {
              startDate: updated.startDate,
              endDate: updated.endDate,
              status:
                nextStatus === CAMPAIGN_STATUS.COMPLETED
                  ? ROTATOR_ITEM_STATUS.REMOVED
                  : ROTATOR_ITEM_STATUS.INCLUDED,
            },
          }),
        ]);
      } else {
        // A pending/scheduled campaign still needs its delivery window synced.
        await this.prisma.rotatorItem.updateMany({
          where: { campaignId: id },
          data: {
            startDate: updated.startDate,
            endDate: updated.endDate,
          },
        });
      }
    }

    this.cache.invalidateAll();
    await this.audit.record({
      actor: user,
      action: 'campaign.updated',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
      before: campaign,
      after: updated,
    });

    return this.getAdminCampaign(id);
  }

  async approve(
    user: AuthenticatedUser,
    id: string,
    dto: CampaignDecisionDto = {},
  ) {
    const campaign = await this.getAdminCampaign(id);
    if (campaign.status !== CAMPAIGN_STATUS.PENDING) {
      throw new BadRequestException(
        `A campaign in "${campaign.status}" cannot be approved`,
      );
    }
    if (campaign.placement === CAMPAIGN_PLACEMENT.GROUP) {
      throw new BadRequestException('Group campaigns are coming soon');
    }

    const quotas = await this.plans.getQuotasForBusiness(campaign.businessId);
    await this.assertCampaignAllowanceForCampaign(campaign, quotas);

    const now = new Date();
    const scheduled =
      campaign.startDate !== null && campaign.startDate > now;
    const nextStatus = scheduled
      ? CAMPAIGN_STATUS.SCHEDULED
      : CAMPAIGN_STATUS.ACTIVE;

    let deliveryHighStreetId: string | null = campaign.highStreetId ?? null;
    if (campaign.placement === CAMPAIGN_PLACEMENT.HIGH_STREET) {
      const ready = await this.ensureHighStreetDeliveryReady(campaign, user);
      deliveryHighStreetId = ready.highStreetId;
      campaign.highStreetId = ready.highStreetId;
      await this.placeInHighStreetRotator(
        campaign,
        user.id,
        ready.rotatorId,
      );
    } else if (campaign.placement === CAMPAIGN_PLACEMENT.INDEPENDENT) {
      if (campaign.contentType === CAMPAIGN_CONTENT_TYPE.COLLECTION) {
        this.assertCollectionReady(campaign);
      }
    }

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: nextStatus,
        ...(deliveryHighStreetId
          ? { highStreetId: deliveryHighStreetId }
          : {}),
        reviewedById: user.id,
        reviewedAt: now,
        reviewNotes: dto.notes ?? null,
        approvedById: user.id,
        approvedAt: now,
        activatedById: campaign.activatedById ?? user.id,
        activatedAt: campaign.activatedAt ?? now,
        pausedAt: null,
        pausedReason: null,
      },
    });

    if (campaign.placement === CAMPAIGN_PLACEMENT.INDEPENDENT) {
      await this.ensureIndependentQr(campaign, user);
    }

    await this.recordApproval(
      user,
      campaign,
      CAMPAIGN_STATUS.ACTIVE,
      dto.notes,
    );
    await this.notifyBusiness(
      campaign.businessId,
      'Campaign approved',
      `"${campaign.name}" is now ${nextStatus}.`,
      '/dashboard/campaigns',
    );
    await this.audit.record({
      actor: user,
      action: 'campaign.approved',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
      before: { status: campaign.status },
      after: { status: updated.status, placement: campaign.placement },
    });
    this.cache.invalidateAll();
    return this.getAdminCampaign(id);
  }

  async reject(
    user: AuthenticatedUser,
    id: string,
    dto: CampaignDecisionDto = {},
  ) {
    return this.decideNegative(user, id, CAMPAIGN_STATUS.REJECTED, dto.notes);
  }

  async requestChanges(
    user: AuthenticatedUser,
    id: string,
    dto: CampaignDecisionDto = {},
  ) {
    return this.decideNegative(
      user,
      id,
      CAMPAIGN_STATUS.CHANGES_REQUIRED,
      dto.notes,
    );
  }

  private async decideNegative(
    user: AuthenticatedUser,
    id: string,
    status: string,
    notes?: string,
  ) {
    const campaign = await this.getAdminCampaign(id);
    if (campaign.status !== CAMPAIGN_STATUS.PENDING) {
      throw new BadRequestException(
        `A campaign in "${campaign.status}" cannot be decided`,
      );
    }
    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status,
        reviewedById: user.id,
        reviewedAt: new Date(),
        reviewNotes: notes ?? null,
      },
    });
    await this.recordApproval(user, campaign, status, notes);
    await this.notifyBusiness(
      campaign.businessId,
      `Campaign ${status.replace('_', ' ')}`,
      notes ? `"${campaign.name}": ${notes}` : `"${campaign.name}" was ${status}.`,
      '/dashboard/campaigns',
    );
    await this.audit.record({
      actor: user,
      action: `campaign.${status}`,
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
      before: { status: campaign.status },
      after: { status: updated.status, notes },
    });
    return this.getAdminCampaign(id);
  }

  async pause(user: AuthenticatedUser, id: string, reason?: string) {
    const campaign = await this.getAdminCampaign(id);
    if (
      ![
        CAMPAIGN_STATUS.ACTIVE,
        CAMPAIGN_STATUS.SCHEDULED,
      ].includes(campaign.status as never)
    ) {
      throw new BadRequestException(
        `A campaign in "${campaign.status}" cannot be paused`,
      );
    }
    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id },
        data: {
          status: CAMPAIGN_STATUS.PAUSED,
          pausedAt: new Date(),
          pausedReason: reason ?? null,
        },
      }),
      this.prisma.rotatorItem.updateMany({
        where: { campaignId: id },
        data: {
          status: ROTATOR_ITEM_STATUS.PAUSED,
          pausedAt: new Date(),
          pauseReason: reason ?? null,
        },
      }),
    ]);
    await this.audit.record({
      actor: user,
      action: 'campaign.paused',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
      before: { status: campaign.status },
      after: { status: CAMPAIGN_STATUS.PAUSED, reason },
    });
    this.cache.invalidateAll();
    return this.getAdminCampaign(id);
  }

  async resume(user: AuthenticatedUser, id: string) {
    const campaign = await this.getAdminCampaign(id);
    if (campaign.status !== CAMPAIGN_STATUS.PAUSED) {
      throw new BadRequestException(
        `A campaign in "${campaign.status}" cannot be resumed`,
      );
    }
    const quotas = await this.plans.getQuotasForBusiness(campaign.businessId);
    await this.assertCampaignAllowanceForCampaign(campaign, quotas);
    const now = new Date();
    const nextStatus =
      campaign.startDate && campaign.startDate > now
        ? CAMPAIGN_STATUS.SCHEDULED
        : CAMPAIGN_STATUS.ACTIVE;
    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id },
        data: { status: nextStatus, pausedAt: null, pausedReason: null },
      }),
      this.prisma.rotatorItem.updateMany({
        where: { campaignId: id },
        data: {
          status: ROTATOR_ITEM_STATUS.INCLUDED,
          pausedAt: null,
          pauseReason: null,
        },
      }),
    ]);
    await this.audit.record({
      actor: user,
      action: 'campaign.resumed',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
      before: { status: campaign.status },
      after: { status: nextStatus },
    });
    this.cache.invalidateAll();
    return this.getAdminCampaign(id);
  }

  async complete(user: AuthenticatedUser, id: string) {
    const campaign = await this.getAdminCampaign(id);
    if (
      ![
        CAMPAIGN_STATUS.ACTIVE,
        CAMPAIGN_STATUS.SCHEDULED,
        CAMPAIGN_STATUS.PAUSED,
      ].includes(campaign.status as never)
    ) {
      throw new BadRequestException(
        `A campaign in "${campaign.status}" cannot be completed`,
      );
    }
    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id },
        data: { status: CAMPAIGN_STATUS.COMPLETED, completedAt: new Date() },
      }),
      this.prisma.rotatorItem.updateMany({
        where: { campaignId: id },
        data: { status: ROTATOR_ITEM_STATUS.REMOVED },
      }),
    ]);
    await this.audit.record({
      actor: user,
      action: 'campaign.completed',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
    });
    this.cache.invalidateAll();
    return this.getAdminCampaign(id);
  }

  async cancelByAdmin(user: AuthenticatedUser, id: string) {
    const campaign = await this.getAdminCampaign(id);
    if (
      [CAMPAIGN_STATUS.COMPLETED, CAMPAIGN_STATUS.CANCELLED].includes(
        campaign.status as never,
      )
    ) {
      throw new BadRequestException('This campaign is already closed');
    }
    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id },
        data: {
          status: CAMPAIGN_STATUS.CANCELLED,
          cancelledAt: new Date(),
        },
      }),
      this.prisma.rotatorItem.updateMany({
        where: { campaignId: id },
        data: { status: ROTATOR_ITEM_STATUS.REMOVED },
      }),
    ]);
    await this.audit.record({
      actor: user,
      action: 'campaign.cancelled',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
    });
    this.cache.invalidateAll();
    return this.getAdminCampaign(id);
  }

  // -------------------------------------------------------------------------
  // Public projections
  // -------------------------------------------------------------------------

  async getPublicCampaignBySlug(slug: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { slug },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            status: true,
            subscriptionStatus: true,
            planExpiresAt: true,
            user: {
              select: {
                membership: {
                  select: { isActive: true, expiresAt: true },
                },
              },
            },
          },
        },
        highStreet: { select: { id: true, name: true, slug: true } },
        steps: { orderBy: { position: 'asc' } },
      },
    });
    if (!campaign || !this.isPublicCampaign(campaign)) {
      throw new NotFoundException('Campaign not found');
    }
    return this.toPublicProjection(campaign);
  }

  async getPublicCollection(slug: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { slug },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            status: true,
            subscriptionStatus: true,
            planExpiresAt: true,
            user: {
              select: {
                membership: {
                  select: { isActive: true, expiresAt: true },
                },
              },
            },
          },
        },
        steps: { orderBy: { position: 'asc' } },
        collectionItems: {
          orderBy: { position: 'asc' },
          include: {
            includedCampaign: {
              include: {
                business: {
                  select: {
                    id: true,
                    name: true,
                    logoUrl: true,
                    status: true,
                    subscriptionStatus: true,
                    planExpiresAt: true,
                    user: {
                      select: {
                        membership: {
                          select: { isActive: true, expiresAt: true },
                        },
                      },
                    },
                  },
                },
                steps: { orderBy: { position: 'asc' } },
              },
            },
          },
        },
      },
    });
    if (
      !campaign ||
      campaign.placement !== CAMPAIGN_PLACEMENT.INDEPENDENT ||
      !this.isPublicCampaign(campaign)
    ) {
      throw new NotFoundException('Independent campaign not found');
    }

    // Collections expose their included campaigns. A standalone independent
    // campaign reuses the same public route but has no child items.
    const items =
      campaign.contentType === CAMPAIGN_CONTENT_TYPE.COLLECTION
        ? campaign.collectionItems
            .map((row) => row.includedCampaign)
            .filter((item) => this.isPublicCampaign(item))
            .map((item) => this.toPublicProjection(item))
        : [];

    return {
      campaign: this.toPublicProjection(campaign),
      items,
    };
  }

  private isPublicCampaign(campaign: {
    status: string;
    startDate: Date | null;
    endDate: Date | null;
    business?: {
      status: string;
      subscriptionStatus: string;
      planExpiresAt: Date | null;
      user?: {
        membership?: {
          isActive: boolean;
          expiresAt: Date | null;
        } | null;
      } | null;
    } | null;
  }) {
    const now = new Date();
    if (
      ![
        CAMPAIGN_STATUS.ACTIVE,
        CAMPAIGN_STATUS.SCHEDULED,
      ].includes(campaign.status as never)
    ) {
      return false;
    }
    if (campaign.startDate && campaign.startDate > now) return false;
    if (campaign.endDate && campaign.endDate < now) return false;
    if (campaign.business) {
      if (campaign.business.status !== 'active') return false;
      if (campaign.business.subscriptionStatus !== 'active') return false;
      if (
        campaign.business.planExpiresAt &&
        campaign.business.planExpiresAt <= now
      ) {
        return false;
      }
      // The membership row is the source of truth for paid access. If it is
      // cancelled or expired, hide the campaign even if the profile snapshot
      // still says active.
      const membership = campaign.business.user?.membership;
      if (
        membership &&
        (!membership.isActive ||
          (membership.expiresAt && membership.expiresAt <= now))
      ) {
        return false;
      }
    }
    return true;
  }

  private toPublicProjection(campaign: any) {
    return {
      id: campaign.id,
      slug: campaign.slug,
      name: campaign.name,
      title: campaign.title,
      description: campaign.shortDescription,
      shortDescription: campaign.shortDescription,
      imageUrl: campaign.imageUrl,
      imageUrls:
        Array.isArray(campaign.imageUrls) && campaign.imageUrls.length
          ? campaign.imageUrls
          : campaign.imageUrl
            ? [campaign.imageUrl]
            : [],
      contentType: campaign.contentType,
      placement: campaign.placement,
      status: campaign.status,
      businessId: campaign.businessId,
      businessName: campaign.business?.name ?? 'MCOMLINKS',
      businessLogoUrl: campaign.business?.logoUrl ?? null,
      highStreet: campaign.highStreet ?? null,
      destinationType: campaign.destinationType,
      destinationUrl: campaign.destinationUrl,
      ctaLabel: campaign.ctaLabel,
      ctaType: campaign.ctaType,
      category: campaign.category,
      duration: campaign.duration,
      externalCouponCode: campaign.externalCouponCode,
      offerType: campaign.offerType,
      price: campaign.price,
      originalPrice: campaign.originalPrice,
      terms: campaign.terms,
      validityNotes: campaign.validityNotes,
      startDate: campaign.startDate,
      endDate: campaign.endDate,
      steps: (campaign.steps ?? []).map((step: any) => ({
        title: step.title,
        body: step.body,
      })),
    };
  }

  // -------------------------------------------------------------------------
  // Creation / validation helpers
  // -------------------------------------------------------------------------

  /**
   * Merges the legacy single `imageUrl` field with the ordered gallery and
   * enforces the plan's image allowance. The first image is mirrored into
   * `imageUrl` so older consumers keep working.
   */
  private normalizeGallery(
    imageUrl: string | null | undefined,
    imageUrls: string[] | undefined,
    maxImages: number,
  ): string[] {
    const merged = [
      ...(Array.isArray(imageUrls) ? imageUrls : []),
      ...(imageUrl ? [imageUrl] : []),
    ]
      .map((url) => (url || '').trim())
      .filter(Boolean);

    const unique = Array.from(new Set(merged));
    const limit = Number.isFinite(maxImages) ? maxImages : 1;
    if (unique.length > limit) {
      throw new BadRequestException(
        `Your plan allows up to ${limit} image${limit === 1 ? '' : 's'} per campaign. Remove ${unique.length - limit} image${unique.length - limit === 1 ? '' : 's'} to continue.`,
      );
    }
    return unique;
  }

  /**
   * A business may only author campaigns while its plan is live. This mirrors
   * the public visibility rule: no payment = no visibility, and no new work.
   */
  private async assertBusinessHasActivePlan(businessId: string) {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      select: {
        status: true,
        subscriptionStatus: true,
        planExpiresAt: true,
        userId: true,
      },
    });
    if (!business) throw new NotFoundException('Business not found');

    const now = new Date();
    const membership = await this.prisma.membership.findUnique({
      where: { userId: business.userId },
      select: { isActive: true, expiresAt: true },
    });
    const membershipActive =
      !membership ||
      (membership.isActive &&
        (!membership.expiresAt || membership.expiresAt > now));

    const active =
      business.status === 'active' &&
      business.subscriptionStatus === 'active' &&
      (!business.planExpiresAt || business.planExpiresAt > now) &&
      membershipActive;

    if (!active) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          'Your plan is not active. Renew or upgrade your plan to create campaigns.',
        code: 'SUBSCRIPTION_EXPIRED',
      });
    }
  }

  private campaignQuotaKey(
    placement: string,
  ):
    | 'maxHighStreetCampaigns'
    | 'maxIndependentCampaigns'
    | 'maxGroupCampaigns'
    | null {
    switch (placement) {
      case CAMPAIGN_PLACEMENT.HIGH_STREET:
        return 'maxHighStreetCampaigns';
      case CAMPAIGN_PLACEMENT.INDEPENDENT:
        return 'maxIndependentCampaigns';
      case CAMPAIGN_PLACEMENT.GROUP:
        return 'maxGroupCampaigns';
      default:
        return null;
    }
  }

  private campaignPlacementLabel(placement: string): string {
    switch (placement) {
      case CAMPAIGN_PLACEMENT.HIGH_STREET:
        return 'High Street';
      case CAMPAIGN_PLACEMENT.INDEPENDENT:
        return 'independent';
      case CAMPAIGN_PLACEMENT.GROUP:
        return 'group';
      default:
        return 'campaign';
    }
  }

  private async assertCampaignAllowance(
    businessId: string,
    placement: string,
    limit: number,
    excludeCampaignId?: string,
  ) {
    if (limit === -1) return;
    const quotaKey = this.campaignQuotaKey(placement);
    if (!quotaKey) return;

    const used = await this.prisma.campaign.count({
      where: {
        businessId,
        placement,
        status: { not: CAMPAIGN_STATUS.CANCELLED },
        ...(excludeCampaignId ? { id: { not: excludeCampaignId } } : {}),
      },
    });
    if (used >= limit) {
      const label = this.campaignPlacementLabel(placement);
      throw new ForbiddenException({
        statusCode: 403,
        message: `Your plan allows ${limit} ${label} campaign${limit === 1 ? '' : 's'} and you have already created ${used}. Cancel one or upgrade your plan to create another.`,
        code: 'CAMPAIGN_ALLOWANCE_EXCEEDED',
        quotaKey,
        currentCount: used,
        limit,
      });
    }
  }

  private async assertCampaignAllowanceForCampaign(
    campaign: { id: string; businessId: string; placement: string },
    quotas: {
      maxHighStreetCampaigns: number;
      maxIndependentCampaigns: number;
      maxGroupCampaigns: number;
    },
  ) {
    const quotaKey = this.campaignQuotaKey(campaign.placement);
    if (!quotaKey) return;
    await this.assertCampaignAllowance(
      campaign.businessId,
      campaign.placement,
      quotas[quotaKey],
      campaign.id,
    );
  }

  private async createCampaign(
    user: AuthenticatedUser,
    dto: CreateCampaignDto,
    businessId: string,
  ) {
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Campaign name is required');
    if (
      !Object.values(CAMPAIGN_CONTENT_TYPE).includes(
        dto.contentType as never,
      )
    ) {
      throw new BadRequestException('Invalid campaign content type');
    }
    if (dto.placement === CAMPAIGN_PLACEMENT.GROUP) {
      throw new BadRequestException('Group campaigns are coming soon');
    }
    if (
      ![CAMPAIGN_PLACEMENT.HIGH_STREET, CAMPAIGN_PLACEMENT.INDEPENDENT].includes(
        dto.placement as never,
      )
    ) {
      throw new BadRequestException('Invalid campaign placement');
    }
    if (dto.startDate) this.assertStartNotPast(dto.startDate);
    if (dto.startDate && dto.endDate) {
      this.assertDateRange(dto.startDate, dto.endDate);
    }

    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      select: { id: true, highStreetId: true },
    });
    if (!business) throw new NotFoundException('Business not found');

    await this.assertBusinessHasActivePlan(businessId);

    const quotas = await this.plans.getQuotasForBusiness(businessId);

    // A collection is a curated list of existing campaigns and always lives
    // independently. Any other campaign type may also be independent: it is
    // reviewed by an admin and then managed by its owner outside a High Street
    // rotator.
    const isCollection =
      dto.contentType === CAMPAIGN_CONTENT_TYPE.COLLECTION;
    const placement = isCollection
      ? CAMPAIGN_PLACEMENT.INDEPENDENT
      : dto.placement;
    const quotaKey = this.campaignQuotaKey(placement);
    if (quotaKey) {
      await this.assertCampaignAllowance(
        businessId,
        placement,
        quotas[quotaKey],
      );
    }
    if (
      placement === CAMPAIGN_PLACEMENT.HIGH_STREET &&
      !business.highStreetId
    ) {
      throw new BadRequestException(
        'Your business is not attached to a High Street yet',
      );
    }

    const content = this.resolveContent(
      businessId,
      dto,
      quotas.maxImagesPerCampaign,
    );
    const slug = await this.uniqueSlug(dto.name);
    const includedIds = isCollection
      ? await this.validateCollectionItems(
          businessId,
          dto.includedCampaignIds ?? [],
        )
      : [];

    const isHighStreet = placement === CAMPAIGN_PLACEMENT.HIGH_STREET;
    let highStreetReady: { highStreetId: string; rotatorId: string } | null =
      null;
    let initialStatus: string = CAMPAIGN_STATUS.PENDING;
    if (isHighStreet) {
      highStreetReady = await this.ensureHighStreetDeliveryReady(
        {
          id: 'pending',
          businessId,
          highStreetId: business.highStreetId,
        },
        user,
        'business',
      );
      const scheduled =
        dto.startDate !== undefined &&
        dto.startDate !== null &&
        new Date(dto.startDate) > new Date();
      initialStatus = scheduled
        ? CAMPAIGN_STATUS.SCHEDULED
        : CAMPAIGN_STATUS.ACTIVE;
    }

    const now = new Date();
    const campaign = await this.prisma.campaign.create({
      data: {
        slug,
        name,
        campaignType: 'BUSINESS',
        contentType: dto.contentType,
        placement,
        businessId,
        highStreetId: highStreetReady?.highStreetId ?? null,
        status: initialStatus,
        title: content.title,
        shortDescription: content.description,
        imageUrl: content.imageUrl,
        imageUrls: content.imageUrls,
        destinationType: content.destinationType,
        destinationUrl: content.destinationUrl,
        ctaLabel: content.ctaLabel,
        ctaType: content.ctaType,
        category: content.category,
        duration: content.duration,
        externalCouponCode: content.externalCouponCode,
        offerType: content.offerType,
        price: content.price,
        originalPrice: content.originalPrice,
        terms: content.terms,
        validityNotes: content.validityNotes,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        createdById: user.id,
        ...(isHighStreet
          ? {
              approvedAt: now,
              activatedById: user.id,
              activatedAt: now,
            }
          : {}),
        steps: dto.instructions?.length
          ? {
              create: dto.instructions.map((step, index) => ({
                position: index,
                title: step.title,
                body: step.body ?? '',
              })),
            }
          : undefined,
        collectionItems: includedIds.length
          ? {
              create: includedIds.map((includedCampaignId, index) => ({
                includedCampaignId,
                position: index,
              })),
            }
          : undefined,
      },
      include: CAMPAIGN_INCLUDE,
    });

    if (isHighStreet && highStreetReady) {
      await this.placeInHighStreetRotator(
        campaign,
        user.id,
        highStreetReady.rotatorId,
      );
      await this.notifyAdmins(
        'High Street campaign auto-activated',
        `"${campaign.name}" was created by a High Street business and is now ${initialStatus}.`,
        '/admin/campaigns',
      );
      await this.audit.record({
        actor: user,
        action: 'campaign.auto_activated',
        entityType: 'Campaign',
        entityId: campaign.id,
        businessId,
        after: {
          status: initialStatus,
          highStreetId: highStreetReady.highStreetId,
        },
      });
      return user.role === USER_ROLES.ADMIN
        ? this.getAdminCampaign(campaign.id)
        : this.getBusinessCampaign(user, campaign.id);
    }

    await this.notifyAdmins(
      'Campaign awaiting approval',
      `"${campaign.name}" was submitted by a business.`,
      '/admin/campaigns?status=pending',
    );
    await this.audit.record({
      actor: user,
      action: 'campaign.created',
      entityType: 'Campaign',
      entityId: campaign.id,
      businessId,
      after: campaign,
    });
    return campaign;
  }

  private resolveContent(
    _businessId: string,
    dto: CreateCampaignDto,
    maxImages: number,
  ) {
    const imageUrls = this.normalizeGallery(
      dto.imageUrl,
      dto.imageUrls,
      maxImages,
    );
    const base = {
      title: dto.title?.trim() || dto.name.trim(),
      description: dto.description ?? '',
      imageUrl: imageUrls[0] ?? dto.imageUrl,
      imageUrls,
      destinationType: dto.destinationType ?? 'EXTERNAL',
      destinationUrl: dto.destinationUrl,
      ctaLabel: dto.ctaLabel ?? 'Find out more',
      ctaType: dto.ctaType ?? 'redirect',
      category: dto.category,
      duration: dto.duration,
      externalCouponCode: undefined as string | undefined,
      offerType: dto.offerType,
      // Coupons do not carry a price. Offers keep the promotional and original
      // price pair; product/service campaigns keep their single price.
      price: dto.contentType === CAMPAIGN_CONTENT_TYPE.COUPON ? undefined : dto.price,
      originalPrice:
        dto.contentType === CAMPAIGN_CONTENT_TYPE.OFFER
          ? dto.originalPrice
          : undefined,
      terms: dto.terms,
      validityNotes: dto.validityNotes,
    };

    if (dto.contentType === CAMPAIGN_CONTENT_TYPE.PRODUCT) {
      if (!base.title) {
        throw new BadRequestException('A product name is required');
      }
      return {
        ...base,
        ctaLabel: dto.ctaLabel ?? 'View product',
      };
    }

    if (dto.contentType === CAMPAIGN_CONTENT_TYPE.SERVICE) {
      if (!base.title) {
        throw new BadRequestException('A service name is required');
      }
      return {
        ...base,
        ctaLabel: dto.ctaLabel ?? 'Book now',
      };
    }

    if (
      dto.contentType === CAMPAIGN_CONTENT_TYPE.COUPON ||
      dto.contentType === CAMPAIGN_CONTENT_TYPE.OFFER
    ) {
      if (!dto.destinationUrl) {
        throw new BadRequestException(
          'A destination URL is required for coupon and offer campaigns',
        );
      }
      this.assertDestinationUrl(dto.destinationUrl);
      return {
        ...base,
        destinationType: 'EXTERNAL',
        ctaType: 'redirect',
        externalCouponCode:
          dto.contentType === CAMPAIGN_CONTENT_TYPE.COUPON
            ? this.normalizeCouponCode(dto.externalCouponCode)
            : undefined,
      };
    }

    if (dto.contentType === CAMPAIGN_CONTENT_TYPE.COLLECTION) {
      return base;
    }

    throw new BadRequestException('Unsupported campaign content type');
  }

  private async validateCollectionItems(
    businessId: string,
    ids: string[],
  ) {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (!unique.length) {
      throw new BadRequestException(
        'Select at least one past campaign for this collection',
      );
    }
    const rows = await this.prisma.campaign.findMany({
      where: { id: { in: unique }, businessId },
      select: { id: true, contentType: true, status: true },
    });
    if (rows.length !== unique.length) {
      throw new BadRequestException(
        'One or more selected campaigns could not be found',
      );
    }
    const invalid = rows.find(
      (row) =>
        row.contentType === CAMPAIGN_CONTENT_TYPE.COLLECTION ||
        ![CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.SCHEDULED].includes(
          row.status as never,
        ),
    );
    if (invalid) {
      throw new BadRequestException(
        'Collections can only include active, non-collection campaigns',
      );
    }
    return unique;
  }

  private assertCollectionReady(campaign: any) {
    if (!campaign.collectionItems?.length) {
      throw new BadRequestException(
        'This collection has no campaigns and cannot be approved',
      );
    }
    const invalid = campaign.collectionItems.find(
      (row: any) =>
        ![
          CAMPAIGN_STATUS.ACTIVE,
          CAMPAIGN_STATUS.SCHEDULED,
        ].includes(row.includedCampaign?.status as never),
    );
    if (invalid) {
      throw new BadRequestException(
        'One or more campaigns in this collection are no longer active',
      );
    }
  }

  private async ensureHighStreetDeliveryReady(
    campaign: any,
    user: AuthenticatedUser,
    auditPrefix: 'admin' | 'business' = 'admin',
  ): Promise<{ highStreetId: string; rotatorId: string }> {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: campaign.businessId },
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
    if (business.status !== 'active') {
      throw new BadRequestException('The business is not active');
    }
    if (business.subscriptionStatus !== 'active') {
      throw new BadRequestException('The business subscription is not active');
    }
    if (business.planExpiresAt && business.planExpiresAt < new Date()) {
      throw new BadRequestException('The business plan has expired');
    }
    if (!business.highStreetId || !business.highStreet) {
      throw new BadRequestException(
        'The business is not attached to a High Street',
      );
    }

    const highStreet = business.highStreet;
    if (highStreet.status === 'archived') {
      throw new BadRequestException(
        `The High Street "${highStreet.name}" is archived. Restore it before approving High Street campaigns.`,
      );
    }
    if (highStreet.status === 'paused' || highStreet.status === 'closed') {
      throw new BadRequestException(
        `The High Street "${highStreet.name}" is ${highStreet.status}. Activate it from High Street QLinks before approving this campaign.`,
      );
    }

    // Central auto-imports a High Street as draft. Approval is the point where
    // a linked business makes it operational, so activate it automatically.
    if (highStreet.status !== 'active' || !highStreet.isActive) {
      await this.prisma.highStreet.update({
        where: { id: highStreet.id },
        data: { status: 'active', isActive: true, archivedAt: null },
      });
      await this.audit.record({
        actor: user,
        action: `${auditPrefix}.high_street.auto_activated`,
        entityType: 'HighStreet',
        entityId: highStreet.id,
        businessId: business.id,
        before: {
          status: highStreet.status,
          isActive: highStreet.isActive,
        },
        after: { status: 'active', isActive: true },
      });
    }

    let rotator = highStreet.rotators[0] ?? null;
    if (!rotator) {
      const slug = await this.uniqueRotatorSlug(
        `${highStreet.slug}-rotator`,
      );
      rotator = await this.prisma.rotator.create({
        data: {
          slug,
          name: `${highStreet.name} QLink`,
          rotatorType: ROTATOR_TYPE.HIGH_STREET,
          highStreetId: highStreet.id,
          status: ROTATOR_STATUS.ACTIVE,
          // Weighted round-robin keeps higher plan priorities more frequent
          // while guaranteeing every participant still appears.
          strategy: 'split',
          createdById: user.id,
          activatedById: user.id,
          activatedAt: new Date(),
        },
      });
      await this.audit.record({
        actor: user,
        action: `${auditPrefix}.rotator.auto_created`,
        entityType: 'Rotator',
        entityId: rotator.id,
        businessId: business.id,
        after: { status: rotator.status, highStreetId: highStreet.id },
      });
    } else if (rotator.status !== ROTATOR_STATUS.ACTIVE) {
      if (
        rotator.status === ROTATOR_STATUS.PAUSED ||
        rotator.status === ROTATOR_STATUS.CLOSED
      ) {
        throw new BadRequestException(
          `The High Street QLink for "${highStreet.name}" is ${rotator.status}. Resume it from High Street QLinks before approving this campaign.`,
        );
      }
      const previousRotatorStatus = rotator.status;
      rotator = await this.prisma.rotator.update({
        where: { id: rotator.id },
        data: {
          status: ROTATOR_STATUS.ACTIVE,
          activatedById: rotator.activatedById ?? user.id,
          activatedAt: rotator.activatedAt ?? new Date(),
          pausedAt: null,
          pauseReason: null,
          closedAt: null,
        },
      });
      await this.audit.record({
        actor: user,
        action: `${auditPrefix}.rotator.auto_activated`,
        entityType: 'Rotator',
        entityId: rotator.id,
        businessId: business.id,
        before: { status: previousRotatorStatus },
        after: { status: rotator.status },
      });
    }

    return { highStreetId: highStreet.id, rotatorId: rotator.id };
  }

  private async placeInHighStreetRotator(
    campaign: any,
    userId: string,
    rotatorId: string,
  ) {
    const max = await this.prisma.rotatorItem.aggregate({
      where: { rotatorId },
      _max: { position: true },
    });
    const position = (max._max.position ?? -1) + 1;
    const quotas = await this.plans.getQuotasForBusiness(campaign.businessId);

    await this.prisma.rotatorItem.upsert({
      where: {
        rotatorId_campaignId: {
          rotatorId,
          campaignId: campaign.id,
        },
      },
      create: {
        rotatorId,
        campaignId: campaign.id,
        businessId: campaign.businessId,
        position,
        weight: quotas.highStreetPriority,
        priority: 0,
        status: ROTATOR_ITEM_STATUS.INCLUDED,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        createdById: userId,
      },
      update: {
        status: ROTATOR_ITEM_STATUS.INCLUDED,
        weight: quotas.highStreetPriority,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        pausedAt: null,
        pauseReason: null,
      },
    });
    this.cache.invalidateAll();
  }

  private async uniqueRotatorSlug(value: string) {
    const base =
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'rotator';
    let candidate = base;
    let suffix = 1;
    while (await this.prisma.rotator.findUnique({ where: { slug: candidate } })) {
      candidate = `${base}-${suffix++}`;
    }
    return candidate;
  }

  private async ensureIndependentQr(
    campaign: any,
    user: AuthenticatedUser,
  ) {
    const existing = await this.prisma.qRCode.findFirst({
      where: {
        campaignId: campaign.id,
        destinationType: QR_DESTINATION_TYPE.INDEPENDENT_CAMPAIGN,
      },
    });
    if (existing) {
      if (existing.status === 'draft') {
        await this.qr.activate(user, existing.id);
      }
      return existing;
    }

    const created = await this.qr.create(
      user,
      {
        label: campaign.name,
        destinationType: QR_DESTINATION_TYPE.INDEPENDENT_CAMPAIGN,
        targetId: campaign.id,
        assignedBusinessId: campaign.businessId,
      } as any,
      `campaign-${campaign.id}`,
    );
    await this.qr.activate(user, created.id);
    return created;
  }

  private async syncSteps(tx: any, campaignId: string, steps: any[]) {
    await tx.campaignInstructionStep.deleteMany({ where: { campaignId } });
    if (steps.length) {
      await tx.campaignInstructionStep.createMany({
        data: steps.map((step, index) => ({
          campaignId,
          position: index,
          title: step.title,
          body: step.body ?? '',
        })),
      });
    }
  }

  private async syncCollection(
    tx: any,
    businessId: string,
    campaignId: string,
    includedCampaignIds: string[],
  ) {
    const ids = await this.validateCollectionItems(
      businessId,
      includedCampaignIds,
    );
    await tx.campaignCollectionItem.deleteMany({ where: { campaignId } });
    if (ids.length) {
      await tx.campaignCollectionItem.createMany({
        data: ids.map((includedCampaignId, index) => ({
          campaignId,
          includedCampaignId,
          position: index,
        })),
      });
    }
  }

  private assertDestinationUrl(value: string) {
    if (!value) return;
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('invalid protocol');
      }
    } catch {
      throw new BadRequestException('Destination URL must be a valid http(s) URL');
    }
  }

  private assertStartNotPast(start: string) {
    const startDay = start.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(startDay) && startDay < this.todayDateString()) {
      throw new BadRequestException(
        'Campaign start date cannot be in the past',
      );
    }
  }

  private assertDateRange(start: string, end: string) {
    const startDay = start.slice(0, 10);
    const endDay = end.slice(0, 10);
    if (endDay <= startDay) {
      throw new BadRequestException(
        'Campaign end date must be after its start date',
      );
    }
  }

  private todayDateString() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate(),
    ).padStart(2, '0')}`;
  }

  private normalizeCouponCode(value?: string) {
    if (!value) return undefined;
    return value.trim().toUpperCase();
  }

  private async uniqueSlug(value: string) {
    const base =
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'campaign';
    let candidate = base;
    let suffix = 1;
    while (
      await this.prisma.campaign.findUnique({ where: { slug: candidate } })
    ) {
      candidate = `${base}-${suffix++}`;
    }
    return candidate;
  }

  private async recordApproval(
    user: AuthenticatedUser,
    campaign: any,
    status: string,
    notes?: string,
  ) {
    const approvalStatus =
      status === CAMPAIGN_STATUS.ACTIVE || status === CAMPAIGN_STATUS.SCHEDULED
        ? 'approved'
        : status === CAMPAIGN_STATUS.REJECTED
          ? 'rejected'
          : 'changes_requested';
    await this.prisma.approval.create({
      data: {
        entityType: 'CAMPAIGN',
        entityId: campaign.id,
        status: approvalStatus,
        version: 1,
        snapshot: JSON.stringify({
          name: campaign.name,
          title: campaign.title,
          contentType: campaign.contentType,
          placement: campaign.placement,
        }),
        reviewerId: user.id,
        decisionNotes: notes,
        changesRequested:
          status === CAMPAIGN_STATUS.CHANGES_REQUIRED ? notes : null,
        decidedAt: new Date(),
      },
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
    if (!business) return;
    await this.notifications.create({
      userId: business.userId,
      type: 'campaign',
      title,
      body,
      link,
    });
  }

  private async notifyAdmins(title: string, body: string, link: string) {
    const admins = await this.prisma.user.findMany({
      where: { role: USER_ROLES.ADMIN },
      select: { id: true },
    });
    if (!admins.length) return;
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
}
