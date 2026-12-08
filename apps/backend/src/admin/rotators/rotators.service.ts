import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CentralGeographyService } from '../../mcom/geography/central-geography.service';
import { AuditService } from '../../common/audit.service';
import type { AuthenticatedUser } from '../../common/access-control';
import {
  CAMPAIGN_PLACEMENT,
  CAMPAIGN_STATUS,
  ROTATOR_ITEM_STATUS,
  ROTATOR_STATUS,
  ROTATOR_TYPE,
  ROTATION_STRATEGIES,
  type RotationStrategy,
} from '../../common/domain.constants';
import { RotatorService } from '../../storefront/rotator/rotator.service';
import { RotatorCacheService } from '../../storefront/rotator/rotator-cache.service';
import {
  AddRotatorItemDto,
  AddRotatorItemsDto,
  CreateHighStreetDto,
  PreviewRotatorDto,
  ReorderRotatorItemsDto,
  UpdateHighStreetDto,
  UpdateRotatorDto,
  UpdateRotatorItemDto,
} from './dto/rotator.dto';

const CAMPAIGN_ITEM_INCLUDE = {
  campaign: {
    include: {
      steps: { orderBy: { position: 'asc' as const } },
      business: { select: { id: true, name: true } },
    },
  },
  business: { select: { id: true, name: true } },
};

@Injectable()
export class RotatorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly rotators: RotatorService,
    private readonly cache: RotatorCacheService,
    private readonly geography: CentralGeographyService,
  ) {}

  // -------------------------------------------------------------------------
  // High Streets
  // -------------------------------------------------------------------------

  async listHighStreets(search?: string, status?: string) {
    const highStreets = await this.prisma.highStreet.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { slug: { contains: search, mode: 'insensitive' } },
                { city: { contains: search, mode: 'insensitive' } },
                { postcode: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        _count: { select: { businesses: true, rotators: true } },
        rotators: {
          where: { rotatorType: ROTATOR_TYPE.HIGH_STREET },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            items: {
              where: { status: ROTATOR_ITEM_STATUS.INCLUDED },
              select: { id: true },
            },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });

    return highStreets.map((highStreet) => {
      const rotator = highStreet.rotators[0] ?? null;
      return {
        id: highStreet.id,
        slug: highStreet.slug,
        name: highStreet.name,
        campaignName: highStreet.campaignName,
        city: highStreet.city,
        borough: highStreet.borough,
        postcode: highStreet.postcode,
        country: highStreet.country,
        scope: highStreet.scope,
        status: highStreet.status,
        isActive: highStreet.isActive,
        businessCount: highStreet._count.businesses,
        rotatorCount: highStreet._count.rotators,
        activeItemCount: rotator?.items.length ?? 0,
        rotator: rotator
          ? {
              id: rotator.id,
              slug: rotator.slug,
              name: rotator.name,
              status: rotator.status,
              strategy: rotator.strategy,
              fallbackBehavior: rotator.fallbackBehavior,
              startDate: rotator.startDate,
              endDate: rotator.endDate,
            }
          : null,
      };
    });
  }

  async getHighStreet(id: string) {
    const highStreet = await this.prisma.highStreet.findUnique({
      where: { id },
      include: {
        businesses: {
          select: {
            id: true,
            name: true,
            status: true,
            subscriptionStatus: true,
            postcode: true,
          },
          orderBy: { name: 'asc' },
        },
        rotators: {
          where: { rotatorType: ROTATOR_TYPE.HIGH_STREET },
          orderBy: { createdAt: 'desc' },
          include: {
            items: {
              include: CAMPAIGN_ITEM_INCLUDE,
              orderBy: [{ priority: 'desc' }, { position: 'asc' }],
            },
          },
        },
      },
    });
    if (!highStreet) throw new NotFoundException('High Street not found');

    const rotator = highStreet.rotators[0] ?? null;
    const eligibleItemCount = rotator
      ? await this.countEligibleItems(rotator.id)
      : 0;
    const includedItemCount =
      rotator?.items.filter(
        (item) => item.status === ROTATOR_ITEM_STATUS.INCLUDED,
      ).length ?? 0;
    const linkedBusinessCount = highStreet.businesses.length;

    const activationReason =
      highStreet.status === 'archived'
        ? 'This High Street is archived.'
        : eligibleItemCount > 0
          ? null
          : linkedBusinessCount === 0
            ? 'No businesses are linked to this High Street yet.'
            : includedItemCount === 0
              ? 'No campaigns have been added to this QLink yet.'
              : 'The campaigns currently in this QLink are not eligible. Check their approval status, dates and business subscription.';

    return {
      ...highStreet,
      activation: {
        canActivate: highStreet.status !== 'archived' && eligibleItemCount > 0,
        eligibleItemCount,
        includedItemCount,
        linkedBusinessCount,
        reason: activationReason,
      },
    };
  }

  async createHighStreet(user: AuthenticatedUser, dto: CreateHighStreetDto) {
    const centralHighStreet = await this.geography.getHighStreet(
      dto.centralHighStreetId,
    );
    const highStreet = await this.geography.ensureLocalHighStreet(
      centralHighStreet.id,
    );

    const existingRotator = await this.prisma.rotator.findFirst({
      where: {
        highStreetId: highStreet.id,
        rotatorType: ROTATOR_TYPE.HIGH_STREET,
      },
      select: { id: true },
    });
    if (existingRotator) {
      throw new ConflictException(
        'This High Street has already been added and already has a QLink',
      );
    }

    const campaignName =
      dto.campaignName?.trim() ||
      highStreet.campaignName ||
      `Discover ${highStreet.name}`;

    if (dto.campaignName?.trim()) {
      await this.prisma.highStreet.update({
        where: { id: highStreet.id },
        data: { campaignName },
      });
    }

    const rotatorSlug = await this.uniqueRotatorSlug(
      `${highStreet.slug}-rotator`,
    );
    const rotator = await this.prisma.rotator.create({
      data: {
        slug: rotatorSlug,
        name: `${highStreet.name} QLink`,
        rotatorType: ROTATOR_TYPE.HIGH_STREET,
        highStreetId: highStreet.id,
        status: ROTATOR_STATUS.DRAFT,
        // Weighted round-robin applies each business's subscription priority
        // while still guaranteeing every participant appears.
        strategy: ROTATION_STRATEGIES.SPLIT,
        createdById: user.id,
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.high_street.imported',
      entityType: 'HighStreet',
      entityId: highStreet.id,
      after: {
        centralHighStreetId: centralHighStreet.id,
        name: centralHighStreet.name,
        city: centralHighStreet.cityName,
        borough: centralHighStreet.boroughName,
        rotatorId: rotator.id,
        rotatorSlug,
      },
    });

    this.cache.invalidateAll();
    return this.getHighStreet(highStreet.id);
  }

  async ensureHighStreetRotator(
    user: AuthenticatedUser,
    highStreetId: string,
  ) {
    const highStreet = await this.prisma.highStreet.findUnique({
      where: { id: highStreetId },
    });
    if (!highStreet) throw new NotFoundException('High Street not found');

    const existingRotator = await this.prisma.rotator.findFirst({
      where: {
        highStreetId,
        rotatorType: ROTATOR_TYPE.HIGH_STREET,
      },
      select: { id: true },
    });
    if (existingRotator) return this.getHighStreet(highStreetId);

    const rotatorSlug = await this.uniqueRotatorSlug(
      `${highStreet.slug}-rotator`,
    );
    const rotator = await this.prisma.rotator.create({
      data: {
        slug: rotatorSlug,
        name: `${highStreet.name} QLink`,
        rotatorType: ROTATOR_TYPE.HIGH_STREET,
        highStreetId,
        status: ROTATOR_STATUS.DRAFT,
        // Weighted round-robin applies each business's subscription priority
        // while still guaranteeing every participant appears.
        strategy: ROTATION_STRATEGIES.SPLIT,
        createdById: user.id,
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.high_street.rotator_created',
      entityType: 'HighStreet',
      entityId: highStreetId,
      after: { rotatorId: rotator.id, rotatorSlug },
    });

    this.cache.invalidateAll();
    return this.getHighStreet(highStreetId);
  }

  async updateHighStreet(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateHighStreetDto,
  ) {
    const current = await this.prisma.highStreet.findUnique({
      where: { id },
      select: { id: true, name: true, slug: true, status: true },
    });
    if (!current) throw new NotFoundException('High Street not found');
    if (dto.parentId === id) {
      throw new BadRequestException('A High Street cannot be its own parent');
    }

    const nextStatus = dto.status ?? current.status;
    const highStreet = await this.prisma.highStreet.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.campaignName !== undefined
          ? { campaignName: dto.campaignName.trim() }
          : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.city !== undefined ? { city: dto.city } : {}),
        ...(dto.borough !== undefined ? { borough: dto.borough } : {}),
        ...(dto.postcode !== undefined ? { postcode: dto.postcode } : {}),
        ...(dto.country !== undefined ? { country: dto.country } : {}),
        ...(dto.scope !== undefined ? { scope: dto.scope } : {}),
        ...(dto.parentId !== undefined
          ? { parentId: dto.parentId || null }
          : {}),
        ...(dto.status !== undefined
          ? {
              status: nextStatus,
              isActive: nextStatus === 'active',
              ...(nextStatus === 'archived'
                ? { archivedAt: new Date() }
                : { archivedAt: null }),
            }
          : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.high_street.updated',
      entityType: 'HighStreet',
      entityId: id,
      before: { name: current.name, status: current.status },
      after: { ...dto },
    });

    this.cache.invalidateAll();
    return highStreet;
  }

  // -------------------------------------------------------------------------
  // Rotators
  // -------------------------------------------------------------------------

  async listRotators(highStreetId?: string) {
    return this.prisma.rotator.findMany({
      where: {
        ...(highStreetId ? { highStreetId } : {}),
        rotatorType: ROTATOR_TYPE.HIGH_STREET,
      },
      include: {
        highStreet: { select: { id: true, name: true, slug: true } },
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getRotator(id: string) {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id },
      include: {
        highStreet: true,
        group: { select: { id: true, name: true, slug: true } },
        items: {
          include: CAMPAIGN_ITEM_INCLUDE,
          orderBy: [{ priority: 'desc' }, { position: 'asc' }],
        },
      },
    });
    if (!rotator) throw new NotFoundException('QLink not found');
    return rotator;
  }

  async updateRotator(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateRotatorDto,
  ) {
    const before = await this.prisma.rotator.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('QLink not found');

    const updated = await this.prisma.rotator.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.strategy !== undefined ? { strategy: dto.strategy } : {}),
        ...(dto.fallbackBehavior !== undefined
          ? { fallbackBehavior: dto.fallbackBehavior }
          : {}),
        ...(dto.customLink !== undefined
          ? { customLink: dto.customLink || null }
          : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.endDate !== undefined
          ? { endDate: dto.endDate ? new Date(dto.endDate) : null }
          : {}),
        ...(dto.configuration !== undefined
          ? { configuration: JSON.stringify(dto.configuration) }
          : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.rotator.updated',
      entityType: 'Rotator',
      entityId: id,
      before,
      after: updated,
    });
    this.cache.invalidateAll();
    return this.getRotator(id);
  }

  async getEligibleContent(highStreetId: string) {
    const highStreet = await this.prisma.highStreet.findUnique({
      where: { id: highStreetId },
      include: {
        rotators: {
          where: { rotatorType: ROTATOR_TYPE.HIGH_STREET },
          take: 1,
          include: { items: { select: { campaignId: true } } },
        },
        businesses: { select: { id: true, name: true } },
      },
    });
    if (!highStreet) throw new NotFoundException('High Street not found');

    const included = new Set(
      highStreet.rotators[0]?.items.map((item) => item.campaignId) ?? [],
    );
    const campaigns = await this.prisma.campaign.findMany({
      where: {
        businessId: { in: highStreet.businesses.map((b) => b.id) },
        placement: CAMPAIGN_PLACEMENT.HIGH_STREET,
        status: { in: [CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.SCHEDULED] },
      },
      include: {
        business: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      highStreetId,
      campaigns: campaigns.map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        title: campaign.title,
        contentType: campaign.contentType,
        status: campaign.status,
        businessId: campaign.businessId,
        businessName: campaign.business?.name ?? 'Business',
        imageUrl: campaign.imageUrl,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        inRotator: included.has(campaign.id),
      })),
    };
  }

  async addItem(
    user: AuthenticatedUser,
    rotatorId: string,
    dto: AddRotatorItemDto,
  ) {
    return this.addItemsInternal(user, rotatorId, [dto]);
  }

  async addItems(
    user: AuthenticatedUser,
    rotatorId: string,
    dto: AddRotatorItemsDto,
  ) {
    return this.addItemsInternal(
      user,
      rotatorId,
      dto.campaignIds.map((campaignId) => ({ campaignId })),
    );
  }

  private async addItemsInternal(
    user: AuthenticatedUser,
    rotatorId: string,
    inputs: Array<{
      campaignId: string;
      weight?: number;
      priority?: number;
      position?: number;
      startDate?: string;
      endDate?: string;
      scarcityLimit?: number;
    }>,
  ) {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id: rotatorId },
      include: { highStreet: true },
    });
    if (!rotator) throw new NotFoundException('QLink not found');
    if (rotator.rotatorType !== ROTATOR_TYPE.HIGH_STREET) {
      throw new BadRequestException('Only High Street QLinks are supported');
    }

    const ids = Array.from(new Set(inputs.map((input) => input.campaignId)));
    const campaigns = await this.prisma.campaign.findMany({
      where: { id: { in: ids } },
      include: { business: { select: { id: true, name: true } } },
    });
    if (campaigns.length !== ids.length) {
      throw new BadRequestException(
        'One or more campaigns could not be found',
      );
    }

    for (const campaign of campaigns) {
      if (campaign.placement !== CAMPAIGN_PLACEMENT.HIGH_STREET) {
        throw new BadRequestException(
          `"${campaign.name}" is not a High Street campaign`,
        );
      }
      if (
        ![
          CAMPAIGN_STATUS.ACTIVE,
          CAMPAIGN_STATUS.SCHEDULED,
        ].includes(campaign.status as never)
      ) {
        throw new BadRequestException(
          `"${campaign.name}" is ${campaign.status} and cannot be added`,
        );
      }
      if (
        rotator.highStreetId &&
        campaign.highStreetId &&
        campaign.highStreetId !== rotator.highStreetId
      ) {
        throw new BadRequestException(
          `"${campaign.name}" belongs to a different High Street`,
        );
      }
    }

    const max = await this.prisma.rotatorItem.aggregate({
      where: { rotatorId },
      _max: { position: true },
    });
    let position = (max._max.position ?? -1) + 1;

    const saved = await this.prisma.$transaction(
      inputs.map((input) => {
        const campaign = campaigns.find((row) => row.id === input.campaignId)!;
        const nextPosition = input.position ?? position++;
        return this.prisma.rotatorItem.upsert({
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
            position: nextPosition,
            weight: input.weight ?? 1,
            priority: input.priority ?? 0,
            status: ROTATOR_ITEM_STATUS.INCLUDED,
            startDate: input.startDate
              ? new Date(input.startDate)
              : campaign.startDate,
            endDate: input.endDate ? new Date(input.endDate) : campaign.endDate,
            scarcityLimit: input.scarcityLimit ?? null,
            createdById: user.id,
          },
          update: {
            status: ROTATOR_ITEM_STATUS.INCLUDED,
            position: nextPosition,
            weight: input.weight ?? undefined,
            priority: input.priority ?? undefined,
            startDate: input.startDate
              ? new Date(input.startDate)
              : undefined,
            endDate: input.endDate ? new Date(input.endDate) : undefined,
            scarcityLimit: input.scarcityLimit ?? undefined,
            pausedAt: null,
            pauseReason: null,
          },
        });
      }),
    );

    await this.audit.record({
      actor: user,
      action: 'admin.rotator.items_added',
      entityType: 'Rotator',
      entityId: rotatorId,
      after: { campaignIds: ids },
    });
    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  async updateItem(
    user: AuthenticatedUser,
    rotatorId: string,
    itemId: string,
    dto: UpdateRotatorItemDto,
  ) {
    const item = await this.prisma.rotatorItem.findFirst({
      where: { id: itemId, rotatorId },
      include: CAMPAIGN_ITEM_INCLUDE,
    });
    if (!item) throw new NotFoundException('QLink item not found');

    const updated = await this.prisma.rotatorItem.update({
      where: { id: itemId },
      data: {
        ...(dto.position !== undefined ? { position: dto.position } : {}),
        ...(dto.weight !== undefined ? { weight: dto.weight } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: new Date(dto.startDate) }
          : {}),
        ...(dto.endDate !== undefined ? { endDate: new Date(dto.endDate) } : {}),
        ...(dto.scarcityLimit !== undefined
          ? { scarcityLimit: dto.scarcityLimit }
          : {}),
        ...(dto.pauseReason !== undefined
          ? { pauseReason: dto.pauseReason }
          : {}),
        ...(dto.status === ROTATOR_ITEM_STATUS.PAUSED
          ? { pausedAt: new Date() }
          : {}),
        ...(dto.status === ROTATOR_ITEM_STATUS.INCLUDED
          ? { pausedAt: null, pauseReason: null }
          : {}),
      },
      include: CAMPAIGN_ITEM_INCLUDE,
    });

    await this.audit.record({
      actor: user,
      action: 'admin.rotator.item_updated',
      entityType: 'RotatorItem',
      entityId: itemId,
      before: item,
      after: updated,
    });
    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  async removeItem(
    user: AuthenticatedUser,
    rotatorId: string,
    itemId: string,
  ) {
    const item = await this.prisma.rotatorItem.findFirst({
      where: { id: itemId, rotatorId },
    });
    if (!item) throw new NotFoundException('QLink item not found');

    await this.prisma.rotatorItem.delete({ where: { id: itemId } });
    await this.audit.record({
      actor: user,
      action: 'admin.rotator.item_removed',
      entityType: 'RotatorItem',
      entityId: itemId,
      before: item,
    });
    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  async reorderItems(
    user: AuthenticatedUser,
    rotatorId: string,
    dto: ReorderRotatorItemsDto,
  ) {
    await this.prisma.$transaction(
      dto.items.map((entry) =>
        this.prisma.rotatorItem.updateMany({
          where: { id: entry.id, rotatorId },
          data: { position: entry.position },
        }),
      ),
    );
    await this.audit.record({
      actor: user,
      action: 'admin.rotator.items_reordered',
      entityType: 'Rotator',
      entityId: rotatorId,
      after: { items: dto.items },
    });
    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  async previewRotator(rotatorId: string, dto: PreviewRotatorDto) {
    return this.rotators.preview(rotatorId, {
      count: dto.count,
      strategy: dto.strategy as RotationStrategy | undefined,
    });
  }

  async testFallback(rotatorId: string) {
    return this.rotators.testFallback(rotatorId);
  }

  async activateRotator(user: AuthenticatedUser, rotatorId: string) {
    const rotator = await this.requireRotatorWithHighStreet(rotatorId);
    if (rotator.highStreet?.status === 'archived') {
      throw new BadRequestException(
        'This High Street is archived and its QLink cannot be activated',
      );
    }
    const eligible = await this.countEligibleItems(rotatorId);
    if (eligible === 0) {
      throw new BadRequestException(
        'Add at least one eligible campaign before activating this QLink',
      );
    }

    const updated = await this.prisma.rotator.update({
      where: { id: rotatorId },
      data: {
        status: ROTATOR_STATUS.ACTIVE,
        activatedById: user.id,
        activatedAt: new Date(),
        pausedAt: null,
        pauseReason: null,
        closedAt: null,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'admin.rotator.activated',
      entityType: 'Rotator',
      entityId: rotatorId,
      before: { status: rotator.status },
      after: { status: updated.status },
    });
    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  async pauseRotator(user: AuthenticatedUser, rotatorId: string, reason?: string) {
    const rotator = await this.requireRotatorWithHighStreet(rotatorId);
    if (rotator.status !== ROTATOR_STATUS.ACTIVE) {
      throw new BadRequestException('Only an active QLink can be paused');
    }
    const updated = await this.prisma.rotator.update({
      where: { id: rotatorId },
      data: {
        status: ROTATOR_STATUS.PAUSED,
        pausedAt: new Date(),
        pauseReason: reason ?? null,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'admin.rotator.paused',
      entityType: 'Rotator',
      entityId: rotatorId,
      before: { status: rotator.status },
      after: { status: updated.status, reason },
    });
    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  async resumeRotator(user: AuthenticatedUser, rotatorId: string) {
    const rotator = await this.requireRotatorWithHighStreet(rotatorId);
    if (rotator.status !== ROTATOR_STATUS.PAUSED) {
      throw new BadRequestException('Only a paused QLink can be resumed');
    }
    const eligible = await this.countEligibleItems(rotatorId);
    if (eligible === 0) {
      throw new BadRequestException(
        'This QLink has no eligible campaigns and cannot be resumed',
      );
    }
    const updated = await this.prisma.rotator.update({
      where: { id: rotatorId },
      data: {
        status: ROTATOR_STATUS.ACTIVE,
        pausedAt: null,
        pauseReason: null,
      },
    });
    await this.audit.record({
      actor: user,
      action: 'admin.rotator.resumed',
      entityType: 'Rotator',
      entityId: rotatorId,
      before: { status: rotator.status },
      after: { status: updated.status },
    });
    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  async closeRotator(user: AuthenticatedUser, rotatorId: string) {
    const rotator = await this.requireRotatorWithHighStreet(rotatorId);
    const updated = await this.prisma.rotator.update({
      where: { id: rotatorId },
      data: { status: ROTATOR_STATUS.CLOSED, closedAt: new Date() },
    });
    await this.audit.record({
      actor: user,
      action: 'admin.rotator.closed',
      entityType: 'Rotator',
      entityId: rotatorId,
      before: { status: rotator.status },
      after: { status: updated.status },
    });
    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  private async requireRotatorWithHighStreet(rotatorId: string) {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id: rotatorId },
      include: { highStreet: true },
    });
    if (!rotator) throw new NotFoundException('QLink not found');
    return rotator;
  }

  private async countEligibleItems(rotatorId: string): Promise<number> {
    const now = new Date();
    return this.prisma.rotatorItem.count({
      where: {
        rotatorId,
        status: ROTATOR_ITEM_STATUS.INCLUDED,
        campaign: {
          status: { in: [CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.SCHEDULED] },
          business: {
            status: 'active',
            subscriptionStatus: 'active',
          },
        },
        OR: [{ startDate: null }, { startDate: { lte: now } }],
        AND: [{ OR: [{ endDate: null }, { endDate: { gte: now } }] }],
      },
    });
  }

  private async uniqueRotatorSlug(value: string): Promise<string> {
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
}
