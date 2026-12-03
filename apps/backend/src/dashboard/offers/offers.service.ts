import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateOfferDto } from './dto/create-offer.dto';
import { UpdateOfferDto } from './dto/update-offer.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { PurchaseService } from '../../mcom/purchase/purchase.service';
import {
  BusinessIdentity,
  offerBusinessWhere,
} from '../../common/business-scope';
import {
  assertOfferBelongsToBusiness,
  resolveBusinessIdentity,
} from '../../common/access-control';
import {
  BUSINESS_OFFER_STATUSES,
  OFFER_STATUSES,
  isBusinessOfferStatus,
  type OfferStatus,
} from '../../common/domain.constants';
import { FEATURES } from '../../config/feature-flags';

// Fields a business owner must never be able to set themselves. These are
// controlled by Admin/Agent workflows or the billing/rotator systems.
const PRIVILEGED_OFFER_FIELDS = [
  'isPremium',
  'scans',
  'claims',
  'activeViewers',
  'businessId',
  'businessName',
] as const;

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly purchaseService: PurchaseService,
  ) {}

  async create(userId: string, createOfferDto: CreateOfferDto) {
    const business = await resolveBusinessIdentity(this.prisma, userId);

    // Defense-in-depth quota verification
    const membership = await this.purchaseService.getActiveMembership(userId);
    if (membership && membership.configuration?.quotas?.maxOffers) {
      const maxOffers = Number(membership.configuration.quotas.maxOffers);
      if (maxOffers > 0) {
        const currentCount = await this.prisma.offer.count({
          where: this.businessWhere(business),
        });
        if (currentCount >= maxOffers) {
          throw new ForbiddenException({
            statusCode: HttpStatus.FORBIDDEN,
            message: `Offer limit reached for your plan (${currentCount}/${maxOffers}). Upgrade your plan to publish more offers.`,
            code: 'QUOTA_EXCEEDED',
            quotaKey: 'maxOffers',
            currentCount,
            limit: maxOffers,
          });
        }
      }
    }

    const data = this.buildOfferData(createOfferDto, business, {
      allowStatus: true,
    });

    return this.prisma.offer.create({
      data: {
        ...data,
        businessId: business.id || null,
        businessName: business.name,
      } as any,
    });
  }

  async findAll(userId: string, status?: string) {
    const business = await resolveBusinessIdentity(this.prisma, userId);

    const offers = await this.prisma.offer.findMany({
      where: {
        ...this.businessWhere(business),
        ...(status && status !== 'all' ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    return offers.map((offer: any) => this.mapOffer(offer));
  }

  async getEngagement(userId: string, id: string) {
    const business = await resolveBusinessIdentity(this.prisma, userId);
    const offer = await this.prisma.offer.findUnique({ where: { id } });

    assertOfferBelongsToBusiness(offer, business);

    const activities = await this.prisma.activity.findMany({
      where: { offerId: id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return {
      interestScoreLabel: '🔥 8.4/10',
      avgViewTime: '42s',
      repeatScannerRate: '24%',
      activities: activities.map((act: any) => ({
        id: act.id,
        visitorId: act.visitorId,
        type: act.type.toLowerCase(),
        timestamp: act.createdAt.toISOString(),
        device: act.device,
        interestScore: act.interestScore,
      })),
    };
  }

  private mapOffer(offer: any) {
    return {
      id: offer.id,
      businessId: offer.businessId,
      businessName: offer.businessName,
      headline: offer.headline,
      description: offer.description,
      imageUrl: offer.imageUrl,
      performance: {
        scans: offer.scans,
        claims: offer.claims,
      },
      scans: offer.scans,
      claims: offer.claims,
      activeViewers: offer.activeViewers,
      startDate: offer.startDate,
      endDate: offer.endDate,
      ctaLabel: offer.ctaLabel,
      ctaType: offer.ctaType,
      leadDestination: offer.leadDestination,
      redemptionCode: offer.redemptionCode,
      redemptionInstructions: offer.redemptionInstructions,
      googleMapsLocation: offer.googleMapsLocation,
      mediaType: offer.mediaType,
      status: offer.status,
      visibility: offer.visibility,
      exposureType: offer.visibility,
      targetPostcode: offer.targetPostcode,
      targetRadius: offer.targetRadius,
      isPremium: offer.isPremium,
      createdAt: offer.createdAt,
      updatedAt: offer.updatedAt,
    };
  }

  async findOne(userId: string, id: string) {
    const business = await resolveBusinessIdentity(this.prisma, userId);
    const offer = await this.prisma.offer.findUnique({ where: { id } });

    assertOfferBelongsToBusiness(offer, business);

    return this.mapOffer(offer);
  }

  async update(userId: string, id: string, updateOfferDto: UpdateOfferDto) {
    const business = await resolveBusinessIdentity(this.prisma, userId);
    const offer = await this.prisma.offer.findUnique({ where: { id } });

    assertOfferBelongsToBusiness(offer, business);

    const data = this.buildOfferData(updateOfferDto, business, {
      allowStatus: true,
    });

    return this.prisma.offer.update({
      where: { id },
      data,
    });
  }

  async updateStatus(userId: string, id: string, status: string) {
    const business = await resolveBusinessIdentity(this.prisma, userId);
    const offer = await this.prisma.offer.findUnique({ where: { id } });

    assertOfferBelongsToBusiness(offer, business);

    if (!OFFER_STATUSES.includes(status as OfferStatus)) {
      throw new NotFoundException(`Unknown offer status: ${status}`);
    }

    // Business owners can only submit/draft their own offers. Approval,
    // rejection and expiry are admin/governance actions.
    if (!isBusinessOfferStatus(status)) {
      throw new ForbiddenException(
        'Business owners cannot approve, reject or expire offers',
      );
    }

    return this.prisma.offer.update({
      where: { id },
      data: { status, rejectionReason: null },
    });
  }

  async remove(userId: string, id: string) {
    const business = await resolveBusinessIdentity(this.prisma, userId);
    const offer = await this.prisma.offer.findUnique({ where: { id } });

    assertOfferBelongsToBusiness(offer, business);

    return this.prisma.offer.delete({
      where: { id },
    });
  }

  private businessWhere(business: BusinessIdentity) {
    if (!FEATURES.businessIdScoping) {
      return { businessName: business.name };
    }
    return offerBusinessWhere(business);
  }

  /**
   * Turn a validated DTO into a strict Prisma data object. Unknown/privileged
   * fields are dropped here instead of being spread into the database call.
   */
  private buildOfferData(
    dto: CreateOfferDto | UpdateOfferDto,
    business: BusinessIdentity,
    options: { allowStatus: boolean },
  ): Record<string, unknown> {
    const data: Record<string, unknown> = {};

    const copy = (field: keyof CreateOfferDto) => {
      const value = (dto as any)[field];
      if (value !== undefined) data[field as string] = value;
    };

    [
      'headline',
      'description',
      'imageUrl',
      'ctaLabel',
      'ctaType',
      'leadDestination',
      'redemptionCode',
      'redemptionInstructions',
      'googleMapsLocation',
      'mediaType',
      'targetPostcode',
    ].forEach((field) => copy(field as keyof CreateOfferDto));

    if (dto.startDate !== undefined) data.startDate = new Date(dto.startDate);
    if (dto.endDate !== undefined) data.endDate = new Date(dto.endDate);
    if (dto.targetRadius !== undefined) data.targetRadius = dto.targetRadius;

    // Frontend uses exposureType; the database column is visibility.
    const exposureType =
      (dto as any).exposureType ?? (dto as any).visibility;
    if (exposureType !== undefined) data.visibility = exposureType;

    // Frontend uses redirectUrl for external CTAs.
    const redirectUrl = (dto as any).redirectUrl;
    if (redirectUrl !== undefined && data.leadDestination === undefined) {
      data.leadDestination = redirectUrl;
    }

    PRIVILEGED_OFFER_FIELDS.forEach((field) => delete data[field]);

    if (options.allowStatus) {
      const requestedStatus = (dto as any).status;
      if (requestedStatus !== undefined) {
        if (!BUSINESS_OFFER_STATUSES.includes(requestedStatus)) {
          throw new ForbiddenException(
            'Business owners cannot approve, reject or expire offers',
          );
        }
        data.status = requestedStatus;
      }
    }

    // Seasonal relation: 'all'/unknown values mean no season.
    if (dto.season !== undefined) {
      data.seasonId =
        dto.season && dto.season !== 'all' ? dto.season : null;
    }

    // Defence in depth: never let the DTO override ownership.
    if (business.id) data.businessId = business.id;
    data.businessName = business.name;

    return data;
  }
}
