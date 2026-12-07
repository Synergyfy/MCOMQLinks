import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';
import type { AuthenticatedUser } from '../common/access-control';
import {
  CAMPAIGN_TYPE,
  CONTENT_STATUS,
  GROUP_MEMBERSHIP_STATUS,
  GROUP_STATUS,
  ROTATOR_ELIGIBLE_CONTENT_STATUSES,
  ROTATOR_ITEM_STATUS,
  ROTATOR_TYPE,
} from '../common/domain.constants';
import { RotatorCacheService } from '../storefront/rotator/rotator-cache.service';
import {
  AddGroupMembersDto,
  CreateGroupDto,
  UpdateGroupDto,
  UpdateGroupMembershipDto,
} from './dto/campaign.dto';

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cache: RotatorCacheService,
  ) {}

  async list(search?: string, status?: string) {
    const groups = await this.prisma.group.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { slug: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        highStreet: { select: { id: true, name: true, slug: true } },
        _count: { select: { memberships: true, campaigns: true, rotators: true } },
        campaigns: {
          where: {
            campaignType: CAMPAIGN_TYPE.GROUP,
            status: { in: ['active', 'scheduled', 'paused'] },
          },
          orderBy: [{ groupPriority: 'asc' }, { createdAt: 'desc' }],
          take: 1,
          include: {
            rotators: {
              take: 1,
              select: { id: true, slug: true, name: true, status: true },
            },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });

    return groups.map((group) => {
      const campaign = group.campaigns[0] ?? null;
      return {
        id: group.id,
        slug: group.slug,
        name: group.name,
        description: group.description,
        imageUrl: group.imageUrl,
        highStreet: group.highStreet,
        status: group.status,
        memberCount: group._count.memberships,
        campaignCount: group._count.campaigns,
        rotatorCount: group._count.rotators,
        campaign: campaign
          ? {
              id: campaign.id,
              slug: campaign.slug,
              name: campaign.name,
              status: campaign.status,
              startDate: campaign.startDate,
              endDate: campaign.endDate,
              rotator: campaign.rotators[0] ?? null,
            }
          : null,
      };
    });
  }

  async listPublic() {
    const groups = await this.prisma.group.findMany({
      where: { status: GROUP_STATUS.ACTIVE },
      include: {
        highStreet: { select: { id: true, name: true, slug: true } },
        _count: { select: { memberships: true } },
        campaigns: {
          where: {
            campaignType: CAMPAIGN_TYPE.GROUP,
            status: { in: ['active', 'scheduled'] },
          },
          orderBy: [{ groupPriority: 'asc' }, { createdAt: 'desc' }],
          take: 1,
          select: {
            id: true,
            slug: true,
            name: true,
            status: true,
            startDate: true,
            endDate: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return groups.map((group) => ({
      id: group.id,
      slug: group.slug,
      name: group.name,
      description: group.description,
      imageUrl: group.imageUrl,
      highStreet: group.highStreet,
      memberCount: group._count.memberships,
      campaign: group.campaigns[0] ?? null,
    }));
  }

  async get(id: string) {
    const group = await this.prisma.group.findUnique({
      where: { id },
      include: {
        highStreet: true,
        memberships: {
          include: {
            business: {
              select: {
                id: true,
                name: true,
                status: true,
                subscriptionStatus: true,
                postcode: true,
              },
            },
          },
          orderBy: { business: { name: 'asc' } },
        },
        campaigns: {
          where: { campaignType: CAMPAIGN_TYPE.GROUP },
          orderBy: [{ groupPriority: 'asc' }, { createdAt: 'desc' }],
          include: {
            targets: true,
            rotators: {
              include: {
                _count: { select: { items: true } },
              },
            },
          },
        },
      },
    });
    if (!group) throw new NotFoundException('Group not found');
    return group;
  }

  async create(user: AuthenticatedUser, dto: CreateGroupDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Group name is required');
    if (dto.highStreetId) {
      await this.requireHighStreet(dto.highStreetId);
    }

    const group = await this.prisma.group.create({
      data: {
        slug: await this.uniqueSlug(dto.slug || name),
        name,
        description: dto.description?.trim() ?? '',
        imageUrl: dto.imageUrl,
        highStreetId: dto.highStreetId,
        status: dto.status ?? GROUP_STATUS.DRAFT,
        createdById: user.id,
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.group.created',
      entityType: 'Group',
      entityId: group.id,
      after: group,
    });
    this.cache.invalidateAll();
    return group;
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateGroupDto) {
    const current = await this.prisma.group.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Group not found');
    if (dto.highStreetId) {
      await this.requireHighStreet(dto.highStreetId);
    }

    const status = dto.status ?? current.status;
    const group = await this.prisma.group.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.highStreetId !== undefined
          ? { highStreetId: dto.highStreetId || null }
          : {}),
        ...(dto.status !== undefined
          ? {
              status,
              archivedAt: status === GROUP_STATUS.ARCHIVED ? new Date() : null,
            }
          : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.group.updated',
      entityType: 'Group',
      entityId: id,
      before: current,
      after: dto,
    });
    this.cache.invalidateAll();
    return group;
  }

  async archive(user: AuthenticatedUser, id: string) {
    const current = await this.prisma.group.findUnique({
      where: { id },
      include: { campaigns: { where: { campaignType: CAMPAIGN_TYPE.GROUP } } },
    });
    if (!current) throw new NotFoundException('Group not found');

    const campaignIds = current.campaigns.map((campaign) => campaign.id);
    await this.prisma.$transaction([
      this.prisma.group.update({
        where: { id },
        data: { status: GROUP_STATUS.ARCHIVED, archivedAt: new Date() },
      }),
      ...(campaignIds.length
        ? [
            this.prisma.campaign.updateMany({
              where: {
                id: { in: campaignIds },
                status: { in: ['active', 'scheduled', 'paused'] },
              },
              data: { status: 'completed', completedAt: new Date() },
            }),
            this.prisma.rotator.updateMany({
              where: { campaignId: { in: campaignIds } },
              data: { status: 'closed', closedAt: new Date() },
            }),
          ]
        : []),
    ]);

    await this.audit.record({
      actor: user,
      action: 'admin.group.archived',
      entityType: 'Group',
      entityId: id,
      before: { status: current.status },
      after: { status: GROUP_STATUS.ARCHIVED },
    });
    this.cache.invalidateAll();
    return this.get(id);
  }

  async addMembers(
    user: AuthenticatedUser,
    groupId: string,
    dto: AddGroupMembersDto,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, status: true },
    });
    if (!group) throw new NotFoundException('Group not found');

    const ids = Array.from(new Set(dto.businessIds));
    const businesses = await this.prisma.businessProfile.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    if (businesses.length !== ids.length) {
      throw new BadRequestException(
        'One or more businesses could not be found',
      );
    }

    await this.prisma.$transaction(
      ids.map((businessId) =>
        this.prisma.groupMembership.upsert({
          where: {
            groupId_businessId: { groupId, businessId },
          },
          create: {
            groupId,
            businessId,
            role: dto.role ?? 'member',
            status: GROUP_MEMBERSHIP_STATUS.ACTIVE,
            approvedById: user.id,
          },
          update: {
            role: dto.role ?? 'member',
            status: GROUP_MEMBERSHIP_STATUS.ACTIVE,
            removedAt: null,
            approvedById: user.id,
          },
        }),
      ),
    );

    await this.audit.record({
      actor: user,
      action: 'admin.group.members_added',
      entityType: 'Group',
      entityId: groupId,
      after: { businessIds: ids, role: dto.role ?? 'member' },
    });
    this.cache.invalidateAll();
    return this.get(groupId);
  }

  async updateMembership(
    user: AuthenticatedUser,
    groupId: string,
    membershipId: string,
    dto: UpdateGroupMembershipDto,
  ) {
    const membership = await this.prisma.groupMembership.findFirst({
      where: { id: membershipId, groupId },
    });
    if (!membership) throw new NotFoundException('Group membership not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const member = await tx.groupMembership.update({
        where: { id: membershipId },
        data: {
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.role !== undefined ? { role: dto.role } : {}),
          ...(dto.status === GROUP_MEMBERSHIP_STATUS.REMOVED
            ? { removedAt: new Date() }
            : {}),
        },
      });

      if (
        dto.status &&
        [GROUP_MEMBERSHIP_STATUS.PAUSED, GROUP_MEMBERSHIP_STATUS.REMOVED].includes(
          dto.status as never,
        )
      ) {
        const campaigns = await tx.campaign.findMany({
          where: { groupId, campaignType: CAMPAIGN_TYPE.GROUP },
          select: { id: true, rotators: { select: { id: true } } },
        });
        const campaignIds = campaigns.map((campaign) => campaign.id);
        const rotatorIds = campaigns.flatMap((campaign) =>
          campaign.rotators.map((rotator) => rotator.id),
        );
        await tx.campaignParticipant.updateMany({
          where: {
            campaignId: { in: campaignIds },
            businessId: membership.businessId,
            status: { in: ['nominated', 'approved', 'included', 'paused'] },
          },
          data: { status: dto.status },
        });
        await tx.rotatorItem.updateMany({
          where: {
            rotatorId: { in: rotatorIds },
            businessId: membership.businessId,
          },
          data: {
            status:
              dto.status === GROUP_MEMBERSHIP_STATUS.REMOVED
                ? ROTATOR_ITEM_STATUS.REMOVED
                : ROTATOR_ITEM_STATUS.PAUSED,
            pausedAt: new Date(),
            pauseReason:
              dto.status === GROUP_MEMBERSHIP_STATUS.REMOVED
                ? 'Group membership removed'
                : 'Group membership paused',
          },
        });
      }

      return member;
    });

    await this.audit.record({
      actor: user,
      action: 'admin.group.membership_updated',
      entityType: 'GroupMembership',
      entityId: membershipId,
      businessId: membership.businessId,
      before: { status: membership.status, role: membership.role },
      after: dto,
    });
    this.cache.invalidateAll();
    return updated;
  }

  async eligibleContent(groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        slug: true,
        name: true,
        status: true,
        memberships: {
          where: { status: GROUP_MEMBERSHIP_STATUS.ACTIVE },
          select: { businessId: true },
        },
        campaigns: {
          where: { campaignType: CAMPAIGN_TYPE.GROUP },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            participants: true,
            rotators: {
              take: 1,
              include: { items: true },
            },
          },
        },
      },
    });
    if (!group) throw new NotFoundException('Group not found');

    const memberIds = group.memberships.map((row) => row.businessId);
    const businesses = await this.prisma.businessProfile.findMany({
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

    const campaign = group.campaigns[0] ?? null;
    const participantByItem = new Map(
      (campaign?.participants ?? []).map((participant) => [
        participant.promotionalItemId,
        participant,
      ]),
    );
    const itemByPromo = new Map(
      (campaign?.rotators[0]?.items ?? []).map((item) => [
        item.promotionalItemId,
        item,
      ]),
    );
    const now = new Date();

    return {
      group: {
        id: group.id,
        slug: group.slug,
        name: group.name,
        status: group.status,
      },
      campaign: campaign
        ? {
            id: campaign.id,
            slug: campaign.slug,
            name: campaign.name,
            status: campaign.status,
          }
        : null,
      businesses: businesses.map((business) => ({
        id: business.id,
        name: business.name,
        status: business.status,
        subscriptionStatus: business.subscriptionStatus,
        items: business.promotionalItems.map((item) => {
          const withinDates =
            item.startDate <= now &&
            (item.endDate === null || item.endDate >= now);
          const participant = participantByItem.get(item.id) ?? null;
          const inclusion = itemByPromo.get(item.id) ?? null;
          return {
            ...item,
            eligible: withinDates,
            eligibilityReason: withinDates
              ? null
              : 'Outside the content date window',
            participant: participant
              ? {
                  id: participant.id,
                  status: participant.status,
                  source: participant.source,
                }
              : null,
            inclusion: inclusion
              ? {
                  id: inclusion.id,
                  status: inclusion.status,
                  position: inclusion.position,
                }
              : null,
          };
        }),
      })),
    };
  }

  async requireGroup(id: string) {
    const group = await this.prisma.group.findUnique({ where: { id } });
    if (!group) throw new NotFoundException('Group not found');
    return group;
  }

  private async requireHighStreet(id: string) {
    const highStreet = await this.prisma.highStreet.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!highStreet) throw new BadRequestException('High Street not found');
  }

  private async uniqueSlug(value: string): Promise<string> {
    const base = this.slugify(value);
    let slug = base;
    let counter = 1;
    while (await this.prisma.group.findUnique({ where: { slug } })) {
      slug = `${base}-${counter}`;
      counter += 1;
    }
    return slug;
  }

  slugify(value: string): string {
    return (
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 140) || 'group'
    );
  }
}
