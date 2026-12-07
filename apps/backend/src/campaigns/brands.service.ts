import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';
import type { AuthenticatedUser } from '../common/access-control';
import {
  BRAND_STATUS,
  CAMPAIGN_TYPE,
} from '../common/domain.constants';
import { RotatorCacheService } from '../storefront/rotator/rotator-cache.service';
import {
  CreateBrandDto,
  CreateBrandItemDto,
  UpdateBrandDto,
  UpdateBrandItemDto,
} from './dto/campaign.dto';

@Injectable()
export class BrandsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cache: RotatorCacheService,
  ) {}

  async list(search?: string, status?: string) {
    return this.prisma.brand.findMany({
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
        _count: {
          select: { campaigns: true, promotionalItems: true, rotators: true },
        },
        campaigns: {
          where: { campaignType: CAMPAIGN_TYPE.BRAND },
          orderBy: { createdAt: 'desc' },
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
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });
  }

  async get(id: string) {
    const brand = await this.prisma.brand.findUnique({
      where: { id },
      include: {
        promotionalItems: {
          where: { archivedAt: null },
          orderBy: { updatedAt: 'desc' },
          include: { coupon: true, offerDetail: true },
        },
        campaigns: {
          where: { campaignType: CAMPAIGN_TYPE.BRAND },
          orderBy: { createdAt: 'desc' },
          include: {
            targets: true,
            rotators: {
              include: { _count: { select: { items: true } } },
            },
          },
        },
      },
    });
    if (!brand) throw new NotFoundException('Brand not found');
    return brand;
  }

  async create(user: AuthenticatedUser, dto: CreateBrandDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Brand name is required');

    const brand = await this.prisma.brand.create({
      data: {
        slug: await this.uniqueSlug(dto.slug || name),
        name,
        description: dto.description?.trim() ?? '',
        logoUrl: dto.logoUrl,
        websiteUrl: dto.websiteUrl,
        partnerType: dto.partnerType ?? 'brand',
        disclosure: dto.disclosure,
        status: dto.status ?? BRAND_STATUS.DRAFT,
        createdById: user.id,
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.brand.created',
      entityType: 'Brand',
      entityId: brand.id,
      after: brand,
    });
    this.cache.invalidateAll();
    return brand;
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateBrandDto) {
    const current = await this.prisma.brand.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Brand not found');

    const brand = await this.prisma.brand.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl } : {}),
        ...(dto.websiteUrl !== undefined
          ? { websiteUrl: dto.websiteUrl }
          : {}),
        ...(dto.partnerType !== undefined
          ? { partnerType: dto.partnerType }
          : {}),
        ...(dto.disclosure !== undefined
          ? { disclosure: dto.disclosure }
          : {}),
        ...(dto.status !== undefined
          ? {
              status: dto.status,
              archivedAt:
                dto.status === BRAND_STATUS.ARCHIVED ? new Date() : null,
            }
          : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.brand.updated',
      entityType: 'Brand',
      entityId: id,
      before: current,
      after: dto,
    });
    this.cache.invalidateAll();
    return brand;
  }

  async archive(user: AuthenticatedUser, id: string) {
    const current = await this.prisma.brand.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Brand not found');

    await this.prisma.brand.update({
      where: { id },
      data: { status: BRAND_STATUS.ARCHIVED, archivedAt: new Date() },
    });
    await this.audit.record({
      actor: user,
      action: 'admin.brand.archived',
      entityType: 'Brand',
      entityId: id,
      before: { status: current.status },
      after: { status: BRAND_STATUS.ARCHIVED },
    });
    this.cache.invalidateAll();
    return this.get(id);
  }

  async listItems(brandId: string) {
    return this.prisma.promotionalItem.findMany({
      where: { brandId, archivedAt: null },
      orderBy: { updatedAt: 'desc' },
      include: { coupon: true, offerDetail: true, campaignParticipants: true },
    });
  }

  async createItem(
    user: AuthenticatedUser,
    brandId: string,
    dto: CreateBrandItemDto,
  ) {
    const brand = await this.prisma.brand.findUnique({
      where: { id: brandId },
      select: { id: true, name: true },
    });
    if (!brand) throw new NotFoundException('Brand not found');

    const item = await this.prisma.promotionalItem.create({
      data: {
        brandId,
        itemType: dto.itemType,
        title: dto.title.trim(),
        shortDescription: dto.shortDescription?.trim() ?? '',
        imageUrl: dto.imageUrl,
        destinationType: dto.destinationType ?? 'EXTERNAL',
        destinationUrl: dto.destinationUrl,
        ctaLabel: dto.ctaLabel ?? 'Find out more',
        ctaType: dto.ctaType ?? 'redirect',
        status: dto.status ?? 'approved',
        startDate: dto.startDate ? new Date(dto.startDate) : new Date(),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        submittedAt: new Date(),
        approvedAt: new Date(),
        approvedById: user.id,
        publishedAt: new Date(),
        createdById: user.id,
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.brand.item_created',
      entityType: 'PromotionalItem',
      entityId: item.id,
      after: item,
    });
    this.cache.invalidateAll();
    return item;
  }

  async updateItem(
    user: AuthenticatedUser,
    brandId: string,
    itemId: string,
    dto: UpdateBrandItemDto,
  ) {
    const current = await this.prisma.promotionalItem.findFirst({
      where: { id: itemId, brandId },
    });
    if (!current) throw new NotFoundException('Brand content not found');

    const item = await this.prisma.promotionalItem.update({
      where: { id: itemId },
      data: {
        ...(dto.itemType !== undefined ? { itemType: dto.itemType } : {}),
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.shortDescription !== undefined
          ? { shortDescription: dto.shortDescription.trim() }
          : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.destinationType !== undefined
          ? { destinationType: dto.destinationType }
          : {}),
        ...(dto.destinationUrl !== undefined
          ? { destinationUrl: dto.destinationUrl }
          : {}),
        ...(dto.ctaLabel !== undefined ? { ctaLabel: dto.ctaLabel } : {}),
        ...(dto.ctaType !== undefined ? { ctaType: dto.ctaType } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: new Date(dto.startDate) }
          : {}),
        ...(dto.endDate !== undefined
          ? { endDate: dto.endDate ? new Date(dto.endDate) : null }
          : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.brand.item_updated',
      entityType: 'PromotionalItem',
      entityId: itemId,
      before: current,
      after: dto,
    });
    this.cache.invalidateAll();
    return item;
  }

  async archiveItem(user: AuthenticatedUser, brandId: string, itemId: string) {
    const current = await this.prisma.promotionalItem.findFirst({
      where: { id: itemId, brandId },
    });
    if (!current) throw new NotFoundException('Brand content not found');

    await this.prisma.promotionalItem.update({
      where: { id: itemId },
      data: { status: 'archived', archivedAt: new Date() },
    });
    await this.audit.record({
      actor: user,
      action: 'admin.brand.item_archived',
      entityType: 'PromotionalItem',
      entityId: itemId,
      before: { status: current.status },
      after: { status: 'archived' },
    });
    this.cache.invalidateAll();
    return { archived: true };
  }

  private async uniqueSlug(value: string): Promise<string> {
    const base = this.slugify(value);
    let slug = base;
    let counter = 1;
    while (await this.prisma.brand.findUnique({ where: { slug } })) {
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
        .slice(0, 140) || 'brand'
    );
  }
}
