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
  ROTATOR_ELIGIBLE_CONTENT_STATUSES,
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

interface AddItemInput {
  promotionalItemId: string;
  weight?: number;
  priority?: number;
  position?: number;
  startDate?: string;
  endDate?: string;
  scarcityLimit?: number;
}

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
              include: {
                promotionalItem: {
                  include: { coupon: true, offerDetail: true },
                },
                business: { select: { id: true, name: true } },
              },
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
              ? 'No promotions have been added to this rotator yet.'
              : 'The promotions currently in this rotator are not eligible. Check their approval status, dates and business subscription.';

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
    // High Streets are owned by Central Hub. Admin selects an existing one;
    // MCOM Links never invents a new high street name here.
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
        'This High Street has already been added and already has a rotator',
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
        name: `${highStreet.name} Rotator`,
        rotatorType: ROTATOR_TYPE.HIGH_STREET,
        highStreetId: highStreet.id,
        status: ROTATOR_STATUS.DRAFT,
        strategy: ROTATION_STRATEGIES.SEQUENTIAL,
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

    return this.prisma.highStreet.findUnique({
      where: { id: highStreet.id },
      include: {
        rotators: { where: { rotatorType: ROTATOR_TYPE.HIGH_STREET } },
      },
    });
  }

  /**
   * Creates the delivery rotator for a High Street that already exists locally
   * (for example, one auto-imported from a Central Hub business assignment).
   * Idempotent: returns the existing High Street if it already has a rotator.
   */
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
        name: `${highStreet.name} Rotator`,
        rotatorType: ROTATOR_TYPE.HIGH_STREET,
        highStreetId,
        status: ROTATOR_STATUS.DRAFT,
        strategy: ROTATION_STRATEGIES.SEQUENTIAL,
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
        highStreet: {
          select: { id: true, name: true, slug: true, status: true },
        },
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
        items: {
          include: {
            promotionalItem: {
              include: { coupon: true, offerDetail: true },
            },
            business: {
              select: {
                id: true,
                name: true,
                status: true,
                subscriptionStatus: true,
              },
            },
          },
          orderBy: [{ priority: 'desc' }, { position: 'asc' }],
        },
      },
    });
    if (!rotator) throw new NotFoundException('Rotator not found');
    return rotator;
  }

  async updateRotator(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateRotatorDto,
  ) {
    const current = await this.prisma.rotator.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        strategy: true,
        fallbackBehavior: true,
        customLink: true,
      },
    });
    if (!current) throw new NotFoundException('Rotator not found');

    if (dto.startDate && dto.endDate) {
      if (new Date(dto.startDate) >= new Date(dto.endDate)) {
        throw new BadRequestException(
          'Rotator end date must be after its start date',
        );
      }
    }
    const rotator = await this.prisma.rotator.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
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
      before: current,
      after: { ...dto },
    });

    this.cache.invalidateAll();
    return rotator;
  }

  // -------------------------------------------------------------------------
  // Eligible content and items
  // -------------------------------------------------------------------------

  async getEligibleContent(highStreetId: string) {
    const highStreet = await this.prisma.highStreet.findUnique({
      where: { id: highStreetId },
      select: { id: true, name: true, slug: true, status: true },
    });
    if (!highStreet) throw new NotFoundException('High Street not found');

    const rotator = await this.prisma.rotator.findFirst({
      where: {
        highStreetId,
        rotatorType: ROTATOR_TYPE.HIGH_STREET,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        items: {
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
          },
        },
      },
    });

    const businesses = await this.prisma.businessProfile.findMany({
      where: { highStreetId },
      include: {
        promotionalItems: {
          where: { archivedAt: null },
          orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
          take: 100,
          include: { coupon: true, offerDetail: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    const inclusionByItemId = new Map(
      (rotator?.items ?? []).map((item) => [
        item.promotionalItemId,
        item,
      ]),
    );
    const now = new Date();

    return {
      highStreet,
      rotator: rotator
        ? {
            id: rotator.id,
            slug: rotator.slug,
            name: rotator.name,
            status: rotator.status,
            strategy: rotator.strategy,
          }
        : null,
      businesses: businesses.map((business) => ({
        id: business.id,
        name: business.name,
        status: business.status,
        subscriptionStatus: business.subscriptionStatus,
        postcode: business.postcode,
        items: business.promotionalItems.map((item) => {
          const inclusion = inclusionByItemId.get(item.id) ?? null;
          const contentEligible = (
            ROTATOR_ELIGIBLE_CONTENT_STATUSES as readonly string[]
          ).includes(item.status);
          const withinDates =
            item.startDate <= now &&
            (item.endDate === null || item.endDate >= now);
          return {
            ...item,
            participationInterest: item.participationInterest,
            eligible: contentEligible && withinDates,
            eligibilityReason: !contentEligible
              ? `Content is ${item.status}`
              : !withinDates
                ? 'Outside the content date window'
                : null,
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
                }
              : null,
          };
        }),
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
      dto.promotionalItemIds.map((promotionalItemId) => ({
        promotionalItemId,
      })),
    );
  }

  private async addItemsInternal(
    user: AuthenticatedUser,
    rotatorId: string,
    inputs: AddItemInput[],
  ) {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id: rotatorId },
      select: {
        id: true,
        highStreetId: true,
        groupId: true,
        businessId: true,
        brandId: true,
        campaignId: true,
        rotatorType: true,
        status: true,
      },
    });
    if (!rotator) throw new NotFoundException('Rotator not found');

    const memberBusinessIds = rotator.groupId
      ? new Set(
          (
            await this.prisma.groupMembership.findMany({
              where: { groupId: rotator.groupId, status: 'active' },
              select: { businessId: true },
            })
          ).map((row) => row.businessId),
        )
      : null;

    const ids = Array.from(
      new Set(inputs.map((input) => input.promotionalItemId)),
    );
    const items = await this.prisma.promotionalItem.findMany({
      where: { id: { in: ids } },
      include: { business: true },
    });
    if (items.length !== ids.length) {
      throw new BadRequestException(
        'One or more promotional items could not be found',
      );
    }

    const itemById = new Map(items.map((item) => [item.id, item]));
    for (const input of inputs) {
      const item = itemById.get(input.promotionalItemId);
      if (!item) {
        throw new BadRequestException(
          `Promotional item ${input.promotionalItemId} was not found`,
        );
      }
      if (
        !(ROTATOR_ELIGIBLE_CONTENT_STATUSES as readonly string[]).includes(
          item.status,
        )
      ) {
        throw new BadRequestException(
          `"${item.title}" is ${item.status} and cannot be added to a rotator`,
        );
      }
      if (item.endDate && item.endDate < new Date()) {
        throw new BadRequestException(
          `"${item.title}" has already expired`,
        );
      }
      if (
        rotator.highStreetId &&
        item.business?.highStreetId &&
        item.business.highStreetId !== rotator.highStreetId
      ) {
        throw new BadRequestException(
          `"${item.title}" belongs to a business linked to another High Street`,
        );
      }
      if (
        rotator.rotatorType === 'GROUP' &&
        (!item.businessId || !memberBusinessIds?.has(item.businessId))
      ) {
        throw new BadRequestException(
          `"${item.title}" does not belong to an active group member`,
        );
      }
      if (
        rotator.rotatorType === 'BUSINESS_CAMPAIGN' &&
        item.businessId !== rotator.businessId
      ) {
        throw new BadRequestException(
          `"${item.title}" does not belong to this campaign business`,
        );
      }
      if (
        rotator.rotatorType === 'BRAND' &&
        item.brandId !== rotator.brandId
      ) {
        throw new BadRequestException(
          `"${item.title}" does not belong to this brand campaign`,
        );
      }
    }

    const maxPosition = await this.prisma.rotatorItem.aggregate({
      where: { rotatorId },
      _max: { position: true },
    });
    let nextPosition = (maxPosition._max.position ?? -1) + 1;

    const boundaries = inputs.filter((input) => {
      if (!input.startDate || !input.endDate) return false;
      return new Date(input.startDate) >= new Date(input.endDate);
    });
    if (boundaries.length > 0) {
      throw new BadRequestException(
        'Item end date must be after its start date',
      );
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      const result = [];
      for (const input of inputs) {
        const item = itemById.get(input.promotionalItemId);
        if (!item) continue;

        if (
          rotator.highStreetId &&
          item.businessId &&
          !item.business?.highStreetId
        ) {
          await tx.businessProfile.update({
            where: { id: item.businessId },
            data: { highStreetId: rotator.highStreetId },
          });
        }

        const position = input.position ?? nextPosition;
        nextPosition = Math.max(nextPosition, position + 1);

        result.push(
          await tx.rotatorItem.upsert({
            where: {
              rotatorId_promotionalItemId: {
                rotatorId,
                promotionalItemId: item.id,
              },
            },
            create: {
              rotatorId,
              promotionalItemId: item.id,
              businessId: item.businessId,
              brandId: item.brandId,
              campaignId: rotator.campaignId,
              position,
              weight: input.weight ?? 1,
              priority: input.priority ?? 0,
              status: ROTATOR_ITEM_STATUS.INCLUDED,
              startDate: input.startDate
                ? new Date(input.startDate)
                : item.startDate,
              endDate: input.endDate
                ? new Date(input.endDate)
                : item.endDate,
              scarcityLimit: input.scarcityLimit,
              createdById: user.id,
            },
            update: {
              status: ROTATOR_ITEM_STATUS.INCLUDED,
              brandId: item.brandId,
              campaignId: rotator.campaignId,
              pausedAt: null,
              pauseReason: null,
              ...(input.weight !== undefined ? { weight: input.weight } : {}),
              ...(input.priority !== undefined
                ? { priority: input.priority }
                : {}),
              ...(input.position !== undefined
                ? { position: input.position }
                : {}),
              ...(input.startDate !== undefined
                ? { startDate: new Date(input.startDate) }
                : {}),
              ...(input.endDate !== undefined
                ? { endDate: new Date(input.endDate) }
                : {}),
              ...(input.scarcityLimit !== undefined
                ? { scarcityLimit: input.scarcityLimit }
                : {}),
            },
          }),
        );
      }
      return result;
    });

    await this.audit.record({
      actor: user,
      action: 'admin.rotator.items_added',
      entityType: 'Rotator',
      entityId: rotatorId,
      after: { promotionalItemIds: ids },
    });

    this.cache.invalidateAll();
    return saved;
  }

  async updateItem(
    user: AuthenticatedUser,
    rotatorId: string,
    itemId: string,
    dto: UpdateRotatorItemDto,
  ) {
    const current = await this.prisma.rotatorItem.findFirst({
      where: { id: itemId, rotatorId },
      include: { promotionalItem: true },
    });
    if (!current) throw new NotFoundException('Rotator item not found');

    if (dto.startDate && dto.endDate) {
      if (new Date(dto.startDate) >= new Date(dto.endDate)) {
        throw new BadRequestException(
          'Item end date must be after its start date',
        );
      }
    }

    const isPaused = dto.status === ROTATOR_ITEM_STATUS.PAUSED;
    const isRemoved = dto.status === ROTATOR_ITEM_STATUS.REMOVED;
    const isIncluded = dto.status === ROTATOR_ITEM_STATUS.INCLUDED;

    const item = await this.prisma.rotatorItem.update({
      where: { id: itemId },
      data: {
        ...(dto.position !== undefined ? { position: dto.position } : {}),
        ...(dto.weight !== undefined ? { weight: dto.weight } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: new Date(dto.startDate) }
          : {}),
        ...(dto.endDate !== undefined
          ? { endDate: new Date(dto.endDate) }
          : {}),
        ...(dto.scarcityLimit !== undefined
          ? { scarcityLimit: dto.scarcityLimit }
          : {}),
        ...(isPaused || isRemoved
          ? {
              pausedAt: new Date(),
              pauseReason:
                dto.pauseReason ??
                (isRemoved ? 'Removed from rotator' : 'Paused by admin'),
            }
          : {}),
        ...(isIncluded ? { pausedAt: null, pauseReason: null } : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.rotator.item_updated',
      entityType: 'RotatorItem',
      entityId: itemId,
      businessId: current.businessId,
      before: {
        status: current.status,
        position: current.position,
        weight: current.weight,
        priority: current.priority,
      },
      after: { ...dto },
    });

    this.cache.invalidateAll();
    return item;
  }

  async removeItem(
    user: AuthenticatedUser,
    rotatorId: string,
    itemId: string,
  ) {
    return this.updateItem(user, rotatorId, itemId, {
      status: ROTATOR_ITEM_STATUS.REMOVED,
      pauseReason: 'Removed from rotator',
    });
  }

  async reorderItems(
    user: AuthenticatedUser,
    rotatorId: string,
    dto: ReorderRotatorItemsDto,
  ) {
    const owned = await this.prisma.rotatorItem.count({
      where: {
        rotatorId,
        id: { in: dto.items.map((item) => item.id) },
      },
    });
    if (owned !== dto.items.length) {
      throw new BadRequestException(
        'One or more items do not belong to this rotator',
      );
    }

    await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.rotatorItem.update({
          where: { id: item.id },
          data: { position: item.position },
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

  async activateRotator(
    user: AuthenticatedUser,
    rotatorId: string,
  ) {
    const rotator = await this.requireRotatorWithHighStreet(rotatorId);
    if (rotator.highStreet?.status === 'archived') {
      throw new BadRequestException(
        'This High Street is archived and its rotator cannot be activated',
      );
    }
    const eligibleCount = await this.countEligibleItems(rotatorId);
    if (eligibleCount === 0) {
      throw new BadRequestException(
        'This rotator has no eligible items. Add at least one approved promotion from an active business linked to this High Street. Promotions must be Approved, Scheduled or Active, inside their start/end dates, and added to the rotator.',
      );
    }

    const now = new Date();
    const scheduled = rotator.startDate !== null && rotator.startDate > now;
    const status = scheduled ? ROTATOR_STATUS.SCHEDULED : ROTATOR_STATUS.ACTIVE;

    await this.prisma.$transaction([
      this.prisma.highStreet.update({
        where: { id: rotator.highStreetId as string },
        data: { status: 'active', isActive: true },
      }),
      this.prisma.rotator.update({
        where: { id: rotatorId },
        data: {
          status,
          activatedAt: now,
          activatedById: user.id,
          pausedAt: null,
          pauseReason: null,
          closedAt: null,
        },
      }),
    ]);

    await this.audit.record({
      actor: user,
      action: 'admin.rotator.activated',
      entityType: 'Rotator',
      entityId: rotatorId,
      after: { status, eligibleCount },
    });

    this.cache.invalidateAll();
    return this.getRotator(rotatorId);
  }

  async pauseRotator(
    user: AuthenticatedUser,
    rotatorId: string,
    reason?: string,
  ) {
    const rotator = await this.requireRotatorWithHighStreet(rotatorId);
    if (
      !([ROTATOR_STATUS.ACTIVE, ROTATOR_STATUS.SCHEDULED] as readonly string[]).includes(
        rotator.status,
      )
    ) {
      throw new BadRequestException(
        `A rotator in "${rotator.status}" cannot be paused`,
      );
    }

    const updated = await this.prisma.rotator.update({
      where: { id: rotatorId },
      data: {
        status: ROTATOR_STATUS.PAUSED,
        pausedAt: new Date(),
        pauseReason: reason ?? 'Paused by admin',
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
    return updated;
  }

  async resumeRotator(
    user: AuthenticatedUser,
    rotatorId: string,
  ) {
    const rotator = await this.requireRotatorWithHighStreet(rotatorId);
    if (rotator.status !== ROTATOR_STATUS.PAUSED) {
      throw new BadRequestException('Only a paused rotator can be resumed');
    }
    const eligibleCount = await this.countEligibleItems(rotatorId);
    if (eligibleCount === 0) {
      throw new BadRequestException(
        'This rotator has no eligible items and cannot be resumed',
      );
    }

    const now = new Date();
    const scheduled = rotator.startDate !== null && rotator.startDate > now;
    const updated = await this.prisma.rotator.update({
      where: { id: rotatorId },
      data: {
        status: scheduled ? ROTATOR_STATUS.SCHEDULED : ROTATOR_STATUS.ACTIVE,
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
      after: { status: updated.status, eligibleCount },
    });

    this.cache.invalidateAll();
    return updated;
  }

  async closeRotator(
    user: AuthenticatedUser,
    rotatorId: string,
  ) {
    const rotator = await this.requireRotatorWithHighStreet(rotatorId);
    if (rotator.status === ROTATOR_STATUS.CLOSED) {
      throw new BadRequestException('Rotator is already closed');
    }

    const updated = await this.prisma.rotator.update({
      where: { id: rotatorId },
      data: {
        status: ROTATOR_STATUS.CLOSED,
        closedAt: new Date(),
      },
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
    return updated;
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private async requireRotatorWithHighStreet(rotatorId: string) {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id: rotatorId },
      include: {
        highStreet: { select: { id: true, name: true, status: true } },
      },
    });
    if (!rotator) throw new NotFoundException('Rotator not found');
    if (!rotator.highStreetId) {
      throw new BadRequestException('Rotator is not attached to a High Street');
    }
    return rotator;
  }

  private async countEligibleItems(rotatorId: string): Promise<number> {
    const now = new Date();
    return this.prisma.rotatorItem.count({
      where: {
        rotatorId,
        status: ROTATOR_ITEM_STATUS.INCLUDED,
        AND: [
          { OR: [{ startDate: null }, { startDate: { lte: now } }] },
          { OR: [{ endDate: null }, { endDate: { gte: now } }] },
        ],
        promotionalItem: {
          status: {
            in: ROTATOR_ELIGIBLE_CONTENT_STATUSES as unknown as string[],
          },
          startDate: { lte: now },
          AND: [
            { OR: [{ endDate: null }, { endDate: { gte: now } }] },
          ],
        },
        business: {
          status: 'active',
          subscriptionStatus: 'active',
        },
      },
    });
  }

  private slugify(value: string): string {
    const slug = value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 80);
    return slug || 'high-street';
  }

  private async uniqueRotatorSlug(value: string): Promise<string> {
    const base = this.slugify(value);
    let candidate = base;
    let suffix = 2;
    while (
      await this.prisma.rotator.findUnique({
        where: { slug: candidate },
        select: { id: true },
      })
    ) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    return candidate;
  }
}
