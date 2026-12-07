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
import type { AuthenticatedUser } from '../common/access-control';
import {
  CAMPAIGN_PARTICIPANT_STATUS,
  CAMPAIGN_STATUS,
  CAMPAIGN_TYPE,
  CONTENT_STATUS,
  GROUP_MEMBERSHIP_STATUS,
  ROTATOR_ELIGIBLE_CONTENT_STATUSES,
  ROTATOR_ITEM_STATUS,
  ROTATOR_STATUS,
  ROTATOR_TYPE,
  canTransitionCampaign,
  canTransitionCampaignParticipant,
} from '../common/domain.constants';
import { RotatorCacheService } from '../storefront/rotator/rotator-cache.service';
import { RotatorService } from '../storefront/rotator/rotator.service';
import {
  AddCampaignParticipantsDto,
  AddCampaignTargetDto,
  ConfigureCampaignRequestDto,
  CreateCampaignDto,
  NominateGroupItemDto,
  UpdateCampaignDto,
  UpdateCampaignParticipantDto,
} from './dto/campaign.dto';

const TRACK_TYPES = [
  'IMPRESSION',
  'QR_SCAN',
  'OFFER_VIEW',
  'CLICK',
  'LEAD',
  'REDEMPTION',
] as const;

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cache: RotatorCacheService,
    private readonly rotators: RotatorService,
    private readonly scope: BusinessScopeService,
    private readonly notifications: NotificationsService,
  ) {}

  // -------------------------------------------------------------------------
  // Admin campaign management
  // -------------------------------------------------------------------------

  async list(filters: {
    campaignType?: string;
    status?: string;
    groupId?: string;
    businessId?: string;
    brandId?: string;
  }) {
    return this.prisma.campaign.findMany({
      where: {
        ...(filters.campaignType
          ? { campaignType: filters.campaignType }
          : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.groupId ? { groupId: filters.groupId } : {}),
        ...(filters.businessId ? { businessId: filters.businessId } : {}),
        ...(filters.brandId ? { brandId: filters.brandId } : {}),
      },
      include: {
        group: { select: { id: true, name: true, slug: true } },
        business: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true, slug: true } },
        rotators: {
          select: {
            id: true,
            slug: true,
            name: true,
            status: true,
            strategy: true,
            _count: { select: { items: true } },
          },
        },
        _count: { select: { participants: true, targets: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(id: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: {
        group: true,
        business: true,
        brand: true,
        sourceRequest: true,
        targets: {
          include: {
            highStreet: { select: { id: true, name: true, slug: true } },
            rotator: { select: { id: true, name: true, slug: true } },
          },
        },
        participants: {
          include: {
            promotionalItem: {
              include: { coupon: true, offerDetail: true },
            },
            business: {
              select: {
                id: true,
                name: true,
                ownerName: true,
                contactEmail: true,
              },
            },
            brand: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        rotators: {
          include: {
            items: {
              include: {
                promotionalItem: true,
                business: { select: { id: true, name: true } },
                brand: { select: { id: true, name: true } },
              },
              orderBy: [{ priority: 'desc' }, { position: 'asc' }],
            },
          },
        },
      },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  async create(user: AuthenticatedUser, dto: CreateCampaignDto) {
    this.validateOwner(dto);
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Campaign name is required');
    if (dto.startDate && dto.endDate) {
      if (new Date(dto.startDate) >= new Date(dto.endDate)) {
        throw new BadRequestException(
          'Campaign end date must be after its start date',
        );
      }
    }
    await this.requireOwnerExists(dto);

    const slug = await this.uniqueCampaignSlug(dto.slug || name);
    const rotatorSlug = await this.uniqueRotatorSlug(`${slug}-rotator`);
    const status = dto.status ?? CAMPAIGN_STATUS.DRAFT;
    const rotatorType = this.rotatorTypeFor(dto.campaignType);

    const campaign = await this.prisma.$transaction(async (tx) => {
      // New group campaigns join the bottom of the group's fallback chain.
      const groupPriority =
        dto.campaignType === CAMPAIGN_TYPE.GROUP && dto.groupId
          ? ((
              await tx.campaign.aggregate({
                where: {
                  groupId: dto.groupId,
                  campaignType: CAMPAIGN_TYPE.GROUP,
                },
                _max: { groupPriority: true },
              })
            )._max.groupPriority ?? -1) + 1
          : 0;
      const created = await tx.campaign.create({
        data: {
          slug,
          name,
          campaignType: dto.campaignType,
          groupId: dto.groupId,
          businessId: dto.businessId,
          brandId: dto.brandId,
          status,
          groupPriority,
          objective: dto.objective ?? '',
          audience: dto.audience,
          desiredOutcome: dto.desiredOutcome,
          budget: dto.budget,
          disclosure: dto.disclosure,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          endDate: dto.endDate ? new Date(dto.endDate) : null,
          createdById: user.id,
        },
      });
      await tx.rotator.create({
        data: {
          slug: rotatorSlug,
          name: `${name} Rotator`,
          rotatorType,
          campaignId: created.id,
          groupId: dto.groupId,
          businessId: dto.businessId,
          brandId: dto.brandId,
          status: ROTATOR_STATUS.DRAFT,
          strategy: 'sequential',
          createdById: user.id,
        },
      });
      return created;
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.created',
      entityType: 'Campaign',
      entityId: campaign.id,
      businessId: campaign.businessId,
      after: campaign,
    });
    this.cache.invalidateAll();
    return this.get(campaign.id);
  }

  private async orderedGroupCampaignIds(groupId: string) {
    const campaigns = await this.prisma.campaign.findMany({
      where: {
        groupId,
        campaignType: CAMPAIGN_TYPE.GROUP,
      },
      orderBy: [{ groupPriority: 'asc' }, { createdAt: 'desc' }],
      select: { id: true },
    });
    return campaigns.map((campaign) => campaign.id);
  }

  /**
   * Persist the group campaign hierarchy. The first id becomes the master
   * campaign, the remaining ids are its sub-campaigns in fallback order.
   */
  async reorderGroupCampaigns(
    user: AuthenticatedUser,
    groupId: string,
    campaignIds: string[],
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true },
    });
    if (!group) throw new NotFoundException('Group not found');

    const currentIds = await this.orderedGroupCampaignIds(groupId);
    const uniqueIds = new Set(campaignIds);
    if (
      campaignIds.length !== currentIds.length ||
      uniqueIds.size !== campaignIds.length ||
      !campaignIds.every((id) => currentIds.includes(id))
    ) {
      throw new BadRequestException(
        'The order must include every campaign in this group exactly once',
      );
    }

    await this.prisma.$transaction(
      campaignIds.map((id, index) =>
        this.prisma.campaign.update({
          where: { id },
          data: { groupPriority: index },
        }),
      ),
    );

    await this.audit.record({
      actor: user,
      action: 'admin.group.campaigns_reordered',
      entityType: 'Group',
      entityId: groupId,
      before: { campaignIds: currentIds },
      after: { campaignIds },
    });
    this.cache.invalidateAll();
    return this.list({ groupId, campaignType: CAMPAIGN_TYPE.GROUP });
  }

  /** Promote one campaign to master and shift the rest down the chain. */
  async makeGroupCampaignMaster(
    user: AuthenticatedUser,
    groupId: string,
    campaignId: string,
  ) {
    const currentIds = await this.orderedGroupCampaignIds(groupId);
    if (!currentIds.includes(campaignId)) {
      throw new NotFoundException('Campaign not found in this group');
    }
    const campaignIds = [
      campaignId,
      ...currentIds.filter((id) => id !== campaignId),
    ];
    const campaigns = await this.reorderGroupCampaigns(
      user,
      groupId,
      campaignIds,
    );
    await this.audit.record({
      actor: user,
      action: 'admin.group.master_campaign_set',
      entityType: 'Group',
      entityId: groupId,
      after: { campaignId, campaignIds },
    });
    return campaigns;
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateCampaignDto) {
    const current = await this.prisma.campaign.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Campaign not found');
    if (dto.startDate && dto.endDate) {
      if (new Date(dto.startDate) >= new Date(dto.endDate)) {
        throw new BadRequestException(
          'Campaign end date must be after its start date',
        );
      }
    }
    if (
      dto.status &&
      dto.status !== current.status &&
      !canTransitionCampaign(current.status, dto.status)
    ) {
      throw new BadRequestException(
        `Cannot move a campaign from "${current.status}" to "${dto.status}"`,
      );
    }

    const campaign = await this.prisma.campaign.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.objective !== undefined
          ? { objective: dto.objective.trim() }
          : {}),
        ...(dto.audience !== undefined ? { audience: dto.audience } : {}),
        ...(dto.desiredOutcome !== undefined
          ? { desiredOutcome: dto.desiredOutcome }
          : {}),
        ...(dto.budget !== undefined ? { budget: dto.budget } : {}),
        ...(dto.disclosure !== undefined
          ? { disclosure: dto.disclosure }
          : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.endDate !== undefined
          ? { endDate: dto.endDate ? new Date(dto.endDate) : null }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.updated',
      entityType: 'Campaign',
      entityId: id,
      businessId: campaign.businessId,
      before: current,
      after: dto,
    });
    this.cache.invalidateAll();
    return this.get(id);
  }

  async configureFromRequest(
    user: AuthenticatedUser,
    requestId: string,
    dto: ConfigureCampaignRequestDto,
  ) {
    const request = await this.prisma.campaignRequest.findUnique({
      where: { id: requestId },
      include: {
        business: { select: { id: true, name: true } },
        items: { include: { promotionalItem: true } },
      },
    });
    if (!request) throw new NotFoundException('Campaign request not found');
    if (request.status !== 'approved') {
      throw new BadRequestException(
        'Only an approved campaign request can be configured',
      );
    }
    if (request.campaignId) {
      throw new BadRequestException(
        'This campaign request has already been configured',
      );
    }

    const name = dto.name?.trim() || request.title;
    const slug = await this.uniqueCampaignSlug(
      dto.slug || `${name}-${request.business.name}`,
    );
    const rotatorSlug = await this.uniqueRotatorSlug(`${slug}-rotator`);

    const campaign = await this.prisma.$transaction(async (tx) => {
      const created = await tx.campaign.create({
        data: {
          slug,
          name,
          campaignType: CAMPAIGN_TYPE.BUSINESS,
          businessId: request.businessId,
          status: CAMPAIGN_STATUS.DRAFT,
          objective: request.objective,
          audience: request.audience,
          desiredOutcome: request.desiredOutcome,
          budget: request.budget,
          startDate: dto.startDate
            ? new Date(dto.startDate)
            : request.requestedStartDate,
          endDate: dto.endDate
            ? new Date(dto.endDate)
            : request.requestedEndDate,
          createdById: user.id,
          approvedById: user.id,
          approvedAt: new Date(),
        },
      });

      await tx.rotator.create({
        data: {
          slug: rotatorSlug,
          name: `${name} Rotator`,
          rotatorType: ROTATOR_TYPE.BUSINESS_CAMPAIGN,
          campaignId: created.id,
          businessId: request.businessId,
          status: ROTATOR_STATUS.DRAFT,
          strategy: 'sequential',
          createdById: user.id,
        },
      });

      if (request.items.length > 0) {
        await tx.campaignParticipant.createMany({
          data: request.items.map((item) => ({
            campaignId: created.id,
            businessId: request.businessId,
            promotionalItemId: item.promotionalItemId,
            status: CAMPAIGN_PARTICIPANT_STATUS.APPROVED,
            source: 'business_request',
            createdById: user.id,
            decidedById: user.id,
            decidedAt: new Date(),
          })),
        });
      }

      await tx.campaignRequest.update({
        where: { id: requestId },
        data: {
          campaignId: created.id,
          convertedAt: new Date(),
          adminNotes: dto.adminNotes ?? request.adminNotes,
        },
      });

      return created;
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.configured_from_request',
      entityType: 'Campaign',
      entityId: campaign.id,
      businessId: request.businessId,
      after: { requestId, campaignId: campaign.id },
    });
    this.cache.invalidateAll();
    return this.get(campaign.id);
  }

  async eligibleContent(campaignId: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        group: {
          include: {
            memberships: {
              where: { status: GROUP_MEMBERSHIP_STATUS.ACTIVE },
              select: { businessId: true },
            },
          },
        },
        business: true,
        brand: true,
        participants: true,
        rotators: {
          take: 1,
          include: { items: true },
        },
      },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');

    let businesses: Array<{
      id: string;
      name: string;
      status: string;
      subscriptionStatus: string;
      items: unknown[];
    }> = [];

    if (campaign.campaignType === CAMPAIGN_TYPE.GROUP && campaign.group) {
      const memberIds = campaign.group.memberships.map(
        (membership) => membership.businessId,
      );
      const members = await this.prisma.businessProfile.findMany({
        where: { id: { in: memberIds } },
        include: {
          promotionalItems: {
            where: {
              archivedAt: null,
              status: {
                in: ROTATOR_ELIGIBLE_CONTENT_STATUSES as unknown as string[],
              },
            },
            orderBy: { updatedAt: 'desc' },
            include: { coupon: true, offerDetail: true },
          },
        },
        orderBy: { name: 'asc' },
      });
      businesses = members.map((business) => ({
        id: business.id,
        name: business.name,
        status: business.status,
        subscriptionStatus: business.subscriptionStatus,
        items: this.decorateItems(
          business.promotionalItems,
          campaign.participants,
          campaign.rotators[0]?.items ?? [],
        ),
      }));
    } else if (
      campaign.campaignType === CAMPAIGN_TYPE.BUSINESS &&
      campaign.businessId
    ) {
      const business = await this.prisma.businessProfile.findUnique({
        where: { id: campaign.businessId },
        include: {
          promotionalItems: {
            where: {
              businessId: campaign.businessId,
              archivedAt: null,
              status: {
                in: ROTATOR_ELIGIBLE_CONTENT_STATUSES as unknown as string[],
              },
            },
            orderBy: { updatedAt: 'desc' },
            include: { coupon: true, offerDetail: true },
          },
        },
      });
      if (business) {
        businesses = [
          {
            id: business.id,
            name: business.name,
            status: business.status,
            subscriptionStatus: business.subscriptionStatus,
            items: this.decorateItems(
              business.promotionalItems,
              campaign.participants,
              campaign.rotators[0]?.items ?? [],
            ),
          },
        ];
      }
    } else if (
      campaign.campaignType === CAMPAIGN_TYPE.BRAND &&
      campaign.brandId
    ) {
      const brand = await this.prisma.brand.findUnique({
        where: { id: campaign.brandId },
        include: {
          promotionalItems: {
            where: {
              brandId: campaign.brandId,
              archivedAt: null,
              status: {
                in: ROTATOR_ELIGIBLE_CONTENT_STATUSES as unknown as string[],
              },
            },
            orderBy: { updatedAt: 'desc' },
            include: { coupon: true, offerDetail: true },
          },
        },
      });
      if (brand) {
        businesses = [
          {
            id: brand.id,
            name: brand.name,
            status: brand.status,
            subscriptionStatus: 'not-applicable',
            items: this.decorateItems(
              brand.promotionalItems,
              campaign.participants,
              campaign.rotators[0]?.items ?? [],
            ),
          },
        ];
      }
    }

    return {
      campaign: {
        id: campaign.id,
        slug: campaign.slug,
        name: campaign.name,
        campaignType: campaign.campaignType,
        status: campaign.status,
      },
      group: campaign.group
        ? { id: campaign.group.id, name: campaign.group.name }
        : null,
      business: campaign.business
        ? { id: campaign.business.id, name: campaign.business.name }
        : null,
      brand: campaign.brand
        ? { id: campaign.brand.id, name: campaign.brand.name }
        : null,
      businesses,
    };
  }

  async addParticipants(
    user: AuthenticatedUser,
    campaignId: string,
    dto: AddCampaignParticipantsDto,
  ) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        group: {
          include: {
            memberships: {
              where: { status: GROUP_MEMBERSHIP_STATUS.ACTIVE },
              select: { businessId: true },
            },
          },
        },
        rotators: { take: 1 },
      },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    const rotator = campaign.rotators[0];
    if (!rotator) {
      throw new BadRequestException('Campaign has no delivery rotator');
    }

    const ids = Array.from(new Set(dto.promotionalItemIds));
    const items = await this.prisma.promotionalItem.findMany({
      where: { id: { in: ids } },
    });
    if (items.length !== ids.length) {
      throw new BadRequestException(
        'One or more promotional items could not be found',
      );
    }

    const memberIds = new Set(
      campaign.group?.memberships.map((membership) => membership.businessId) ??
        [],
    );
    for (const item of items) {
      if (
        !(ROTATOR_ELIGIBLE_CONTENT_STATUSES as readonly string[]).includes(
          item.status,
        )
      ) {
        throw new BadRequestException(
          `"${item.title}" is ${item.status} and cannot be added to a campaign`,
        );
      }
      this.assertItemBelongsToCampaign(campaign, item, memberIds);
    }

    const maxPosition = await this.prisma.rotatorItem.aggregate({
      where: { rotatorId: rotator.id },
      _max: { position: true },
    });
    let nextPosition = (maxPosition._max.position ?? -1) + 1;
    const status = dto.status ?? CAMPAIGN_PARTICIPANT_STATUS.INCLUDED;

    await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        await tx.campaignParticipant.upsert({
          where: {
            campaignId_promotionalItemId: {
              campaignId,
              promotionalItemId: item.id,
            },
          },
          create: {
            campaignId,
            businessId: item.businessId,
            brandId: item.brandId,
            promotionalItemId: item.id,
            status,
            source: 'admin',
            createdById: user.id,
            decidedById: user.id,
            decidedAt: new Date(),
          },
          update: {
            status,
            businessId: item.businessId,
            brandId: item.brandId,
            decidedById: user.id,
            decidedAt: new Date(),
          },
        });

        const position = nextPosition;
        nextPosition += 1;
        await tx.rotatorItem.upsert({
          where: {
            rotatorId_promotionalItemId: {
              rotatorId: rotator.id,
              promotionalItemId: item.id,
            },
          },
          create: {
            rotatorId: rotator.id,
            promotionalItemId: item.id,
            businessId: item.businessId,
            brandId: item.brandId,
            campaignId,
            position,
            weight: 1,
            priority: 0,
            status:
              status === CAMPAIGN_PARTICIPANT_STATUS.INCLUDED
                ? ROTATOR_ITEM_STATUS.INCLUDED
                : ROTATOR_ITEM_STATUS.PAUSED,
            startDate: item.startDate,
            endDate: item.endDate,
            createdById: user.id,
          },
          update: {
            businessId: item.businessId,
            brandId: item.brandId,
            campaignId,
            status:
              status === CAMPAIGN_PARTICIPANT_STATUS.INCLUDED
                ? ROTATOR_ITEM_STATUS.INCLUDED
                : ROTATOR_ITEM_STATUS.PAUSED,
            pausedAt: null,
            pauseReason: null,
          },
        });
      }
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.participants_added',
      entityType: 'Campaign',
      entityId: campaignId,
      businessId: campaign.businessId,
      after: { promotionalItemIds: ids, status },
    });
    this.cache.invalidateAll();
    return this.get(campaignId);
  }

  async updateParticipant(
    user: AuthenticatedUser,
    campaignId: string,
    participantId: string,
    dto: UpdateCampaignParticipantDto,
  ) {
    const participant = await this.prisma.campaignParticipant.findFirst({
      where: { id: participantId, campaignId },
      include: {
        campaign: {
          include: { rotators: { take: 1 } },
        },
      },
    });
    if (!participant) throw new NotFoundException('Participant not found');
    if (
      dto.status &&
      dto.status !== participant.status &&
      !canTransitionCampaignParticipant(participant.status, dto.status)
    ) {
      throw new BadRequestException(
        `Cannot move a participant from "${participant.status}" to "${dto.status}"`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.campaignParticipant.update({
        where: { id: participantId },
        data: {
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          decidedById: user.id,
          decidedAt: new Date(),
        },
      });

      if (dto.status) {
        const rotator = participant.campaign.rotators[0];
        if (rotator) {
          const itemStatus =
            dto.status === CAMPAIGN_PARTICIPANT_STATUS.INCLUDED
              ? ROTATOR_ITEM_STATUS.INCLUDED
              : dto.status === CAMPAIGN_PARTICIPANT_STATUS.PAUSED
                ? ROTATOR_ITEM_STATUS.PAUSED
                : dto.status === CAMPAIGN_PARTICIPANT_STATUS.REMOVED ||
                    dto.status === CAMPAIGN_PARTICIPANT_STATUS.REJECTED
                  ? ROTATOR_ITEM_STATUS.REMOVED
                  : null;
          if (itemStatus) {
            await tx.rotatorItem.updateMany({
              where: {
                rotatorId: rotator.id,
                promotionalItemId: participant.promotionalItemId,
              },
              data: {
                status: itemStatus,
                ...(itemStatus === ROTATOR_ITEM_STATUS.INCLUDED
                  ? { pausedAt: null, pauseReason: null }
                  : {
                      pausedAt: new Date(),
                      pauseReason: dto.notes ?? 'Campaign participant updated',
                    }),
              },
            });
          }
        }
      }

      return row;
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.participant_updated',
      entityType: 'CampaignParticipant',
      entityId: participantId,
      businessId: participant.businessId,
      before: { status: participant.status },
      after: dto,
    });
    this.cache.invalidateAll();
    return updated;
  }

  async removeParticipant(
    user: AuthenticatedUser,
    campaignId: string,
    participantId: string,
  ) {
    return this.updateParticipant(user, campaignId, participantId, {
      status: CAMPAIGN_PARTICIPANT_STATUS.REMOVED,
      notes: 'Removed from campaign',
    });
  }

  async addTarget(
    user: AuthenticatedUser,
    campaignId: string,
    dto: AddCampaignTargetDto,
  ) {
    if ((dto.highStreetId && dto.rotatorId) || (!dto.highStreetId && !dto.rotatorId)) {
      throw new BadRequestException(
        'Provide exactly one of highStreetId or rotatorId',
      );
    }
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { id: true, campaignType: true, brandId: true },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (campaign.campaignType !== CAMPAIGN_TYPE.BRAND) {
      throw new BadRequestException(
        'Targets are only used by brand campaigns in Phase 3',
      );
    }

    if (dto.highStreetId) {
      const highStreet = await this.prisma.highStreet.findUnique({
        where: { id: dto.highStreetId },
        select: { id: true },
      });
      if (!highStreet) throw new BadRequestException('High Street not found');
    }
    if (dto.rotatorId) {
      const rotator = await this.prisma.rotator.findUnique({
        where: { id: dto.rotatorId },
        select: { id: true, rotatorType: true },
      });
      if (!rotator) throw new BadRequestException('Rotator not found');
      if (rotator.rotatorType === ROTATOR_TYPE.BRAND) {
        throw new BadRequestException(
          'A brand campaign cannot target its own rotator',
        );
      }
    }

    const target = await this.prisma.campaignTarget.upsert({
      where: dto.highStreetId
        ? {
            campaignId_highStreetId: {
              campaignId,
              highStreetId: dto.highStreetId,
            },
          }
        : {
            campaignId_rotatorId: {
              campaignId,
              rotatorId: dto.rotatorId as string,
            },
          },
      create: {
        campaignId,
        highStreetId: dto.highStreetId,
        rotatorId: dto.rotatorId,
        status: 'active',
      },
      update: { status: 'active' },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.target_added',
      entityType: 'CampaignTarget',
      entityId: target.id,
      after: dto,
    });
    this.cache.invalidateAll();
    return target;
  }

  async removeTarget(user: AuthenticatedUser, campaignId: string, targetId: string) {
    const target = await this.prisma.campaignTarget.findFirst({
      where: { id: targetId, campaignId },
    });
    if (!target) throw new NotFoundException('Campaign target not found');

    await this.prisma.campaignTarget.delete({ where: { id: targetId } });
    await this.audit.record({
      actor: user,
      action: 'admin.campaign.target_removed',
      entityType: 'CampaignTarget',
      entityId: targetId,
      before: target,
    });
    this.cache.invalidateAll();
    return { removed: true };
  }

  async placeItemInRotator(
    user: AuthenticatedUser,
    campaignId: string,
    rotatorId: string,
    promotionalItemId: string,
  ) {
    const [campaign, rotator, item] = await Promise.all([
      this.prisma.campaign.findUnique({
        where: { id: campaignId },
        include: { targets: true },
      }),
      this.prisma.rotator.findUnique({ where: { id: rotatorId } }),
      this.prisma.promotionalItem.findUnique({
        where: { id: promotionalItemId },
      }),
    ]);
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (!rotator) throw new NotFoundException('Rotator not found');
    if (!item) throw new NotFoundException('Promotional item not found');
    if (campaign.campaignType !== CAMPAIGN_TYPE.BRAND) {
      throw new BadRequestException(
        'Only brand campaigns support shared-rotator placement',
      );
    }
    if (item.brandId !== campaign.brandId) {
      throw new BadRequestException(
        'The content does not belong to this brand campaign',
      );
    }
    const targeted =
      campaign.targets.some(
        (target) =>
          target.rotatorId === rotatorId ||
          (target.highStreetId !== null &&
            target.highStreetId === rotator.highStreetId),
      );
    if (!targeted) {
      throw new BadRequestException(
        'Add the rotator or its High Street as a campaign target first',
      );
    }

    const maxPosition = await this.prisma.rotatorItem.aggregate({
      where: { rotatorId },
      _max: { position: true },
    });
    const position = (maxPosition._max.position ?? -1) + 1;

    const placement = await this.prisma.$transaction(async (tx) => {
      await tx.campaignParticipant.upsert({
        where: {
          campaignId_promotionalItemId: {
            campaignId,
            promotionalItemId,
          },
        },
        create: {
          campaignId,
          brandId: campaign.brandId,
          promotionalItemId,
          status: CAMPAIGN_PARTICIPANT_STATUS.INCLUDED,
          source: 'admin',
          createdById: user.id,
          decidedById: user.id,
          decidedAt: new Date(),
        },
        update: {
          status: CAMPAIGN_PARTICIPANT_STATUS.INCLUDED,
          decidedById: user.id,
          decidedAt: new Date(),
        },
      });

      return tx.rotatorItem.upsert({
        where: {
          rotatorId_promotionalItemId: {
            rotatorId,
            promotionalItemId,
          },
        },
        create: {
          rotatorId,
          promotionalItemId,
          brandId: campaign.brandId,
          campaignId,
          position,
          weight: 1,
          priority: 0,
          status: ROTATOR_ITEM_STATUS.INCLUDED,
          startDate: item.startDate,
          endDate: item.endDate,
          createdById: user.id,
        },
        update: {
          brandId: campaign.brandId,
          campaignId,
          status: ROTATOR_ITEM_STATUS.INCLUDED,
          pausedAt: null,
          pauseReason: null,
        },
      });
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.brand_item_placed',
      entityType: 'RotatorItem',
      entityId: placement.id,
      after: { campaignId, rotatorId, promotionalItemId },
    });
    this.cache.invalidateAll();
    return placement;
  }

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  async activate(user: AuthenticatedUser, campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);
    if (
      ![CAMPAIGN_STATUS.DRAFT, CAMPAIGN_STATUS.CONFIGURED, CAMPAIGN_STATUS.PAUSED].includes(
        campaign.status as never,
      )
    ) {
      throw new BadRequestException(
        `A campaign in "${campaign.status}" cannot be activated`,
      );
    }
    if (campaign.groupId) {
      const group = await this.prisma.group.findUnique({
        where: { id: campaign.groupId },
        select: { status: true },
      });
      if (group?.status !== 'active') {
        throw new BadRequestException(
          'The group must be active before its campaign can be activated',
        );
      }
      const otherGroupCampaign = await this.prisma.campaign.count({
        where: {
          groupId: campaign.groupId,
          id: { not: campaignId },
          campaignType: CAMPAIGN_TYPE.GROUP,
          status: { in: ['active', 'scheduled'] },
        },
      });
      if (otherGroupCampaign > 0) {
        throw new BadRequestException(
          'This group already has an active or scheduled campaign',
        );
      }
    }
    if (campaign.brandId) {
      const brand = await this.prisma.brand.findUnique({
        where: { id: campaign.brandId },
        select: { status: true },
      });
      if (brand?.status !== 'active') {
        throw new BadRequestException(
          'The brand must be active before its campaign can be activated',
        );
      }
      const otherBrandCampaign = await this.prisma.campaign.count({
        where: {
          brandId: campaign.brandId,
          id: { not: campaignId },
          campaignType: CAMPAIGN_TYPE.BRAND,
          status: { in: ['active', 'scheduled'] },
        },
      });
      if (otherBrandCampaign > 0) {
        throw new BadRequestException(
          'This brand already has an active or scheduled campaign',
        );
      }
    }

    const eligibleCount = await this.countEligibleItems(campaignId);
    if (eligibleCount === 0) {
      throw new BadRequestException(
        'This campaign has no eligible items and cannot be activated',
      );
    }

    const now = new Date();
    const scheduled = campaign.startDate !== null && campaign.startDate > now;
    const status = scheduled
      ? CAMPAIGN_STATUS.SCHEDULED
      : CAMPAIGN_STATUS.ACTIVE;
    const rotatorStatus = scheduled
      ? ROTATOR_STATUS.SCHEDULED
      : ROTATOR_STATUS.ACTIVE;

    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id: campaignId },
        data: {
          status,
          approvedById: campaign.approvedById ?? user.id,
          approvedAt: campaign.approvedAt ?? now,
          activatedById: user.id,
          activatedAt: now,
          pausedAt: null,
        },
      }),
      this.prisma.rotator.updateMany({
        where: { campaignId },
        data: {
          status: rotatorStatus,
          activatedById: user.id,
          activatedAt: now,
          pausedAt: null,
          pauseReason: null,
          closedAt: null,
        },
      }),
    ]);

    await this.notifyCampaignOwner(campaign, status);
    await this.audit.record({
      actor: user,
      action: 'admin.campaign.activated',
      entityType: 'Campaign',
      entityId: campaignId,
      businessId: campaign.businessId,
      after: { status, eligibleCount },
    });
    this.cache.invalidateAll();
    return this.get(campaignId);
  }

  async pause(user: AuthenticatedUser, campaignId: string, reason?: string) {
    const campaign = await this.requireCampaign(campaignId);
    if (
      ![CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.SCHEDULED].includes(
        campaign.status as never,
      )
    ) {
      throw new BadRequestException(
        `A campaign in "${campaign.status}" cannot be paused`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status: CAMPAIGN_STATUS.PAUSED, pausedAt: new Date() },
      }),
      this.prisma.rotator.updateMany({
        where: { campaignId },
        data: {
          status: ROTATOR_STATUS.PAUSED,
          pausedAt: new Date(),
          pauseReason: reason ?? 'Paused by admin',
        },
      }),
    ]);

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.paused',
      entityType: 'Campaign',
      entityId: campaignId,
      businessId: campaign.businessId,
      before: { status: campaign.status },
      after: { status: CAMPAIGN_STATUS.PAUSED, reason },
    });
    this.cache.invalidateAll();
    return this.get(campaignId);
  }

  async resume(user: AuthenticatedUser, campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);
    if (campaign.status !== CAMPAIGN_STATUS.PAUSED) {
      throw new BadRequestException('Only a paused campaign can be resumed');
    }
    if (campaign.groupId) {
      const other = await this.prisma.campaign.count({
        where: {
          groupId: campaign.groupId,
          id: { not: campaignId },
          campaignType: CAMPAIGN_TYPE.GROUP,
          status: { in: ['active', 'scheduled'] },
        },
      });
      if (other > 0) {
        throw new BadRequestException(
          'This group already has an active or scheduled campaign',
        );
      }
    }
    if (campaign.brandId) {
      const other = await this.prisma.campaign.count({
        where: {
          brandId: campaign.brandId,
          id: { not: campaignId },
          campaignType: CAMPAIGN_TYPE.BRAND,
          status: { in: ['active', 'scheduled'] },
        },
      });
      if (other > 0) {
        throw new BadRequestException(
          'This brand already has an active or scheduled campaign',
        );
      }
    }
    const eligibleCount = await this.countEligibleItems(campaignId);
    if (eligibleCount === 0) {
      throw new BadRequestException(
        'This campaign has no eligible items and cannot be resumed',
      );
    }

    const now = new Date();
    const scheduled = campaign.startDate !== null && campaign.startDate > now;
    const status = scheduled
      ? CAMPAIGN_STATUS.SCHEDULED
      : CAMPAIGN_STATUS.ACTIVE;
    const rotatorStatus = scheduled
      ? ROTATOR_STATUS.SCHEDULED
      : ROTATOR_STATUS.ACTIVE;

    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status, pausedAt: null },
      }),
      this.prisma.rotator.updateMany({
        where: { campaignId },
        data: {
          status: rotatorStatus,
          pausedAt: null,
          pauseReason: null,
        },
      }),
    ]);

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.resumed',
      entityType: 'Campaign',
      entityId: campaignId,
      businessId: campaign.businessId,
      after: { status, eligibleCount },
    });
    this.cache.invalidateAll();
    return this.get(campaignId);
  }

  async complete(user: AuthenticatedUser, campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);
    if (campaign.status === CAMPAIGN_STATUS.COMPLETED) {
      throw new BadRequestException('Campaign is already completed');
    }

    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status: CAMPAIGN_STATUS.COMPLETED, completedAt: new Date() },
      }),
      this.prisma.rotator.updateMany({
        where: { campaignId },
        data: { status: ROTATOR_STATUS.CLOSED, closedAt: new Date() },
      }),
    ]);

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.completed',
      entityType: 'Campaign',
      entityId: campaignId,
      businessId: campaign.businessId,
      before: { status: campaign.status },
      after: { status: CAMPAIGN_STATUS.COMPLETED },
    });
    this.cache.invalidateAll();
    return this.get(campaignId);
  }

  async cancel(user: AuthenticatedUser, campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);
    if (
      [CAMPAIGN_STATUS.COMPLETED, CAMPAIGN_STATUS.CANCELLED].includes(
        campaign.status as never,
      )
    ) {
      throw new BadRequestException('This campaign can no longer be cancelled');
    }

    await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id: campaignId },
        data: { status: CAMPAIGN_STATUS.CANCELLED, closedAt: new Date() },
      }),
      this.prisma.rotator.updateMany({
        where: { campaignId },
        data: { status: ROTATOR_STATUS.CLOSED, closedAt: new Date() },
      }),
    ]);

    await this.audit.record({
      actor: user,
      action: 'admin.campaign.cancelled',
      entityType: 'Campaign',
      entityId: campaignId,
      businessId: campaign.businessId,
      before: { status: campaign.status },
      after: { status: CAMPAIGN_STATUS.CANCELLED },
    });
    this.cache.invalidateAll();
    return this.get(campaignId);
  }

  async previewCampaign(campaignId: string, count?: number, strategy?: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: { rotators: { take: 1 } },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    const rotator = campaign.rotators[0];
    if (!rotator) throw new BadRequestException('Campaign has no rotator');
    return this.rotators.preview(rotator.id, {
      count,
      strategy: strategy as never,
    });
  }

  testFallback(campaignId: string) {
    return this.prisma.campaign
      .findUnique({
        where: { id: campaignId },
        include: { rotators: { take: 1 } },
      })
      .then((campaign) => {
        if (!campaign) throw new NotFoundException('Campaign not found');
        const rotator = campaign.rotators[0];
        if (!rotator) throw new BadRequestException('Campaign has no rotator');
        return this.rotators.testFallback(rotator.id);
      });
  }

  async performance(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);
    const rows = await this.prisma.trackingEvent.groupBy({
      by: ['eventType'],
      where: {
        campaignId,
        eventType: { in: TRACK_TYPES as unknown as string[] },
      },
      _count: { _all: true },
    });
    const total = (types: string[]) =>
      rows
        .filter((row) => types.includes(row.eventType))
        .reduce((sum, row) => sum + row._count._all, 0);

    return {
      campaignId,
      campaignName: campaign.name,
      impressions: total(['IMPRESSION', 'QR_SCAN']),
      views: total(['OFFER_VIEW']),
      clicks: total(['CLICK']),
      claims: total(['LEAD', 'REDEMPTION']),
      byType: rows.map((row) => ({
        type: row.eventType,
        count: row._count._all,
      })),
    };
  }

  // -------------------------------------------------------------------------
  // Business participation
  // -------------------------------------------------------------------------

  async getBusinessGroups(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const memberships = await this.prisma.groupMembership.findMany({
      where: { businessId },
      include: {
        group: {
          include: {
            highStreet: {
              select: { id: true, name: true, slug: true },
            },
            campaigns: {
              where: {
                campaignType: CAMPAIGN_TYPE.GROUP,
                status: { in: ['active', 'scheduled', 'paused'] },
              },
              orderBy: { createdAt: 'desc' },
              include: {
                rotators: {
                  take: 1,
                  include: {
                    items: {
                      where: { businessId },
                      select: {
                        id: true,
                        promotionalItemId: true,
                        status: true,
                        position: true,
                        deliveredCount: true,
                        claimCount: true,
                      },
                    },
                  },
                },
                participants: {
                  where: { businessId },
                  include: {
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
    });

    return memberships.map((membership) => ({
      id: membership.group.id,
      slug: membership.group.slug,
      name: membership.group.name,
      description: membership.group.description,
      highStreet: membership.group.highStreet,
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
        rotator: campaign.rotators[0]
          ? {
              id: campaign.rotators[0].id,
              slug: campaign.rotators[0].slug,
              name: campaign.rotators[0].name,
              status: campaign.rotators[0].status,
              strategy: campaign.rotators[0].strategy,
            }
          : null,
        participants: campaign.participants.map((participant) => ({
          id: participant.id,
          status: participant.status,
          item: participant.promotionalItem,
        })),
        inclusions: campaign.rotators[0]?.items ?? [],
      })),
    }));
  }

  async nominateGroupItem(
    user: AuthenticatedUser,
    groupId: string,
    dto: NominateGroupItemDto,
  ) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const membership = await this.prisma.groupMembership.findUnique({
      where: { groupId_businessId: { groupId, businessId } },
    });
    if (
      !membership ||
      membership.status !== GROUP_MEMBERSHIP_STATUS.ACTIVE
    ) {
      throw new ForbiddenException(
        'An active group membership is required to nominate content',
      );
    }

    const campaign = await this.prisma.campaign.findFirst({
      where: {
        groupId,
        campaignType: CAMPAIGN_TYPE.GROUP,
        status: { in: ['active', 'scheduled', 'paused'] },
      },
      orderBy: { createdAt: 'desc' },
      include: { rotators: { take: 1 } },
    });
    if (!campaign) {
      throw new BadRequestException(
        'This group does not have an open campaign',
      );
    }

    const item = await this.prisma.promotionalItem.findFirst({
      where: { id: dto.promotionalItemId, businessId },
    });
    if (!item) throw new NotFoundException('Promotion not found');
    if (
      !(ROTATOR_ELIGIBLE_CONTENT_STATUSES as readonly string[]).includes(
        item.status,
      )
    ) {
      throw new BadRequestException(
        'Only approved or active content can be nominated',
      );
    }

    const participant = await this.prisma.campaignParticipant.upsert({
      where: {
        campaignId_promotionalItemId: {
          campaignId: campaign.id,
          promotionalItemId: item.id,
        },
      },
      create: {
        campaignId: campaign.id,
        businessId,
        promotionalItemId: item.id,
        status: CAMPAIGN_PARTICIPANT_STATUS.NOMINATED,
        source: 'business_nomination',
        createdById: user.id,
      },
      update: {
        status: CAMPAIGN_PARTICIPANT_STATUS.NOMINATED,
        source: 'business_nomination',
      },
    });

    await this.notifyAdmins(
      'Group content nomination',
      `${item.title} was nominated for ${campaign.name}.`,
      '/admin/campaigns',
    );
    await this.audit.record({
      actor: user,
      action: 'business.group_content_nominated',
      entityType: 'CampaignParticipant',
      entityId: participant.id,
      businessId,
      after: { campaignId: campaign.id, promotionalItemId: item.id },
    });
    this.cache.invalidateAll();
    return participant;
  }

  async withdrawGroupNomination(
    user: AuthenticatedUser,
    groupId: string,
    participantId: string,
  ) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const participant = await this.prisma.campaignParticipant.findFirst({
      where: {
        id: participantId,
        businessId,
        campaign: { groupId, campaignType: CAMPAIGN_TYPE.GROUP },
      },
    });
    if (!participant) {
      throw new NotFoundException('Group nomination not found');
    }
    if (participant.status !== CAMPAIGN_PARTICIPANT_STATUS.NOMINATED) {
      throw new BadRequestException(
        'Only a pending nomination can be withdrawn',
      );
    }

    const updated = await this.prisma.campaignParticipant.update({
      where: { id: participantId },
      data: {
        status: CAMPAIGN_PARTICIPANT_STATUS.REMOVED,
        decidedAt: new Date(),
      },
    });
    await this.audit.record({
      actor: user,
      action: 'business.group_content_nomination_withdrawn',
      entityType: 'CampaignParticipant',
      entityId: participantId,
      businessId,
    });
    this.cache.invalidateAll();
    return updated;
  }

  async getBusinessCampaigns(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const [owned, participations] = await Promise.all([
      this.prisma.campaign.findMany({
        where: { businessId, campaignType: CAMPAIGN_TYPE.BUSINESS },
        include: {
          rotators: {
            take: 1,
            select: { id: true, slug: true, name: true, status: true },
          },
          _count: { select: { participants: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.campaignParticipant.findMany({
        where: {
          businessId,
          campaign: { campaignType: CAMPAIGN_TYPE.GROUP },
        },
        include: {
          campaign: {
            include: {
              group: { select: { id: true, name: true, slug: true } },
              rotators: {
                take: 1,
                select: { id: true, slug: true, name: true, status: true },
              },
            },
          },
          promotionalItem: {
            select: { id: true, title: true, status: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const campaignIds = owned.map((campaign) => campaign.id);
    const performanceRows = campaignIds.length
      ? await this.prisma.trackingEvent.groupBy({
          by: ['campaignId', 'eventType'],
          where: { campaignId: { in: campaignIds } },
          _count: { _all: true },
        })
      : [];
    const performanceByCampaign = new Map<
      string,
      { impressions: number; views: number; clicks: number; leads: number }
    >();
    for (const row of performanceRows) {
      if (!row.campaignId) continue;
      const entry = performanceByCampaign.get(row.campaignId) ?? {
        impressions: 0,
        views: 0,
        clicks: 0,
        leads: 0,
      };
      if (row.eventType === 'IMPRESSION' || row.eventType === 'QR_SCAN') {
        entry.impressions += row._count._all;
      }
      if (row.eventType === 'OFFER_VIEW') entry.views += row._count._all;
      if (row.eventType === 'CLICK') entry.clicks += row._count._all;
      if (row.eventType === 'LEAD' || row.eventType === 'REDEMPTION') {
        entry.leads += row._count._all;
      }
      performanceByCampaign.set(row.campaignId, entry);
    }

    return {
      businessCampaigns: owned.map((campaign) => ({
        ...campaign,
        performance: performanceByCampaign.get(campaign.id) ?? {
          impressions: 0,
          views: 0,
          clicks: 0,
          leads: 0,
        },
      })),
      groupParticipations: participations.map((participant) => ({
        participantId: participant.id,
        status: participant.status,
        item: participant.promotionalItem,
        campaign: participant.campaign,
      })),
    };
  }

  async getBusinessCampaign(user: AuthenticatedUser, id: string) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: {
        group: { select: { id: true, name: true, slug: true } },
        rotators: {
          include: {
            items: {
              include: {
                promotionalItem: {
                  select: {
                    id: true,
                    title: true,
                    status: true,
                    imageUrl: true,
                  },
                },
              },
              orderBy: [{ priority: 'desc' }, { position: 'asc' }],
            },
          },
        },
        participants: {
          where: { businessId },
          include: {
            promotionalItem: {
              select: { id: true, title: true, status: true },
            },
          },
        },
      },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');

    const participant = await this.prisma.campaignParticipant.findFirst({
      where: { campaignId: id, businessId },
      select: { id: true },
    });
    if (campaign.businessId !== businessId && !participant) {
      throw new ForbiddenException('You do not have access to this campaign');
    }

    return {
      ...campaign,
      performance: await this.performance(id),
    };
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private decorateItems(
    items: Array<Record<string, unknown> & { id: string }>,
    participants: Array<{ promotionalItemId: string; id: string; status: string; source: string }>,
    rotatorItems: Array<{
      id: string;
      promotionalItemId: string;
      status: string;
      position: number;
    }>,
  ) {
    const participantByItem = new Map(
      participants.map((participant) => [
        participant.promotionalItemId,
        participant,
      ]),
    );
    const inclusionByItem = new Map(
      rotatorItems.map((item) => [item.promotionalItemId, item]),
    );
    const now = new Date();
    return items.map((item) => {
      const endDate = item.endDate as Date | null | undefined;
      const startDate = item.startDate as Date | undefined;
      const withinDates =
        (!startDate || startDate <= now) && (!endDate || endDate >= now);
      return {
        ...item,
        eligible: withinDates,
        eligibilityReason: withinDates
          ? null
          : 'Outside the content date window',
        participant: participantByItem.get(item.id) ?? null,
        inclusion: inclusionByItem.get(item.id) ?? null,
      };
    });
  }

  private assertItemBelongsToCampaign(
    campaign: {
      campaignType: string;
      businessId: string | null;
      brandId: string | null;
    },
    item: { businessId: string | null; brandId: string | null; title: string },
    memberIds: Set<string>,
  ) {
    if (campaign.campaignType === CAMPAIGN_TYPE.GROUP) {
      if (!item.businessId || !memberIds.has(item.businessId)) {
        throw new BadRequestException(
          `"${item.title}" does not belong to an active group member`,
        );
      }
      return;
    }
    if (campaign.campaignType === CAMPAIGN_TYPE.BUSINESS) {
      if (item.businessId !== campaign.businessId) {
        throw new BadRequestException(
          `"${item.title}" does not belong to this business`,
        );
      }
      return;
    }
    if (campaign.campaignType === CAMPAIGN_TYPE.BRAND) {
      if (item.brandId !== campaign.brandId) {
        throw new BadRequestException(
          `"${item.title}" does not belong to this brand`,
        );
      }
      return;
    }
    throw new BadRequestException('Unsupported campaign type');
  }

  private validateOwner(dto: CreateCampaignDto) {
    if (dto.campaignType === CAMPAIGN_TYPE.GROUP && !dto.groupId) {
      throw new BadRequestException('A group campaign requires a groupId');
    }
    if (dto.campaignType === CAMPAIGN_TYPE.BUSINESS && !dto.businessId) {
      throw new BadRequestException(
        'A business campaign requires a businessId',
      );
    }
    if (dto.campaignType === CAMPAIGN_TYPE.BRAND && !dto.brandId) {
      throw new BadRequestException('A brand campaign requires a brandId');
    }
  }

  private async requireOwnerExists(dto: CreateCampaignDto) {
    if (dto.groupId) {
      const group = await this.prisma.group.findUnique({
        where: { id: dto.groupId },
        select: { id: true },
      });
      if (!group) throw new BadRequestException('Group not found');
    }
    if (dto.businessId) {
      const business = await this.prisma.businessProfile.findUnique({
        where: { id: dto.businessId },
        select: { id: true },
      });
      if (!business) throw new BadRequestException('Business not found');
    }
    if (dto.brandId) {
      const brand = await this.prisma.brand.findUnique({
        where: { id: dto.brandId },
        select: { id: true },
      });
      if (!brand) throw new BadRequestException('Brand not found');
    }
  }

  private async requireCampaign(id: string) {
    const campaign = await this.prisma.campaign.findUnique({ where: { id } });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  private async countEligibleItems(campaignId: string): Promise<number> {
    const now = new Date();
    return this.prisma.rotatorItem.count({
      where: {
        campaignId,
        status: ROTATOR_ITEM_STATUS.INCLUDED,
        AND: [
          { OR: [{ startDate: null }, { startDate: { lte: now } }] },
          { OR: [{ endDate: null }, { endDate: { gte: now } }] },
        ],
        promotionalItem: {
          status: {
            in: ROTATOR_ELIGIBLE_CONTENT_STATUSES as unknown as string[],
          },
          AND: [
            { OR: [{ endDate: null }, { endDate: { gte: now } }] },
          ],
        },
      },
    });
  }

  private rotatorTypeFor(campaignType: string): string {
    if (campaignType === CAMPAIGN_TYPE.GROUP) return ROTATOR_TYPE.GROUP;
    if (campaignType === CAMPAIGN_TYPE.BRAND) return ROTATOR_TYPE.BRAND;
    return ROTATOR_TYPE.BUSINESS_CAMPAIGN;
  }

  private async uniqueCampaignSlug(value: string): Promise<string> {
    const base = this.slugify(value);
    let slug = base;
    let counter = 1;
    while (await this.prisma.campaign.findUnique({ where: { slug } })) {
      slug = `${base}-${counter}`;
      counter += 1;
    }
    return slug;
  }

  private async uniqueRotatorSlug(value: string): Promise<string> {
    const base = this.slugify(value);
    let slug = base;
    let counter = 1;
    while (await this.prisma.rotator.findUnique({ where: { slug } })) {
      slug = `${base}-${counter}`;
      counter += 1;
    }
    return slug;
  }

  private slugify(value: string): string {
    return (
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 150) || 'campaign'
    );
  }

  private async notifyCampaignOwner(
    campaign: { businessId: string | null },
    status: string,
  ) {
    if (!campaign.businessId) return;
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: campaign.businessId },
      select: { userId: true },
    });
    if (!business?.userId) return;
    await this.notifications.create({
      userId: business.userId,
      type: 'campaign',
      title: `Campaign ${status}`,
      body: `Your campaign is now ${status}.`,
      link: '/dashboard/campaigns',
    });
  }

  private async notifyAdmins(title: string, body: string, link: string) {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    });
    await this.notifications.createMany(
      admins.map((admin) => ({
        userId: admin.id,
        type: 'campaign',
        title,
        body,
        link,
      })),
    );
  }
}
