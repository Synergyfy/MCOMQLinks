import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreatePlanDto,
  PlanTier,
  PlanType,
  PlanVariantConfiguration,
  RepriceVariantDto,
  UpdatePlanDto,
  VariantConfigDto,
} from './plan.dto';
import { PlanExpiryService } from './plan-expiry.service';

/**
 * Plan quotas are deliberately small and business-focused. These are the only
 * knobs an admin configures per plan variant, and every one of them is enforced
 * by the campaign service.
 */
export const PLAN_QUOTA_DEFAULTS = {
  maxHighStreetCampaigns: 1,
  maxIndependentCampaigns: 0,
  maxGroupCampaigns: 0,
  maxImagesPerCampaign: 1,
  highStreetPriority: 1,
};

const PLAN_SCHEMA = {
  quotas: [
    {
      key: 'maxHighStreetCampaigns',
      label: 'High Street campaigns',
      type: 'number',
      min: 0,
      default: 1,
      unlimited: true,
      description:
        'Number of High Street campaigns this plan variant allows a business to create. Tick Unlimited for no cap.',
    },
    {
      key: 'maxIndependentCampaigns',
      label: 'Independent campaigns',
      type: 'number',
      min: 0,
      default: 0,
      unlimited: true,
      description:
        'Number of independent campaigns this plan variant allows a business to create. Tick Unlimited for no cap.',
    },
    {
      key: 'maxGroupCampaigns',
      label: 'Group campaigns',
      type: 'number',
      min: 0,
      default: 0,
      unlimited: true,
      description:
        'Number of group campaigns this plan variant allows a business to create. Tick Unlimited for no cap.',
    },
    {
      key: 'maxImagesPerCampaign',
      label: 'Images per campaign',
      type: 'number',
      min: 1,
      max: 20,
      default: 1,
      unlimited: false,
      description:
        'Maximum number of gallery images a campaign created on this plan variant can show.',
    },
    {
      key: 'highStreetPriority',
      label: 'High Street QLink priority (1–10)',
      type: 'number',
      min: 1,
      max: 10,
      default: 1,
      unlimited: false,
      description:
        'Frequency weight in the High Street QLink. 1 is the least frequent and 10 is the most frequent. Every participant still appears fairly.',
    },
  ],
  featureFlags: [] as Array<{
    key: string;
    label: string;
    type: 'boolean';
  }>,
};

@Injectable()
export class PlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly expiryService: PlanExpiryService,
  ) {}

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private parseJson<T>(value: string | null | undefined, fallback: T): T {
    if (!value) return fallback;
    if (typeof value === 'object') return value as T;
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }

  /**
   * Normalises a stored variant configuration into the five enforced quotas.
   * Legacy keys are mapped so existing plans keep working after the quota
   * model moved from one combined campaign allowance to per-placement limits.
   */
  normalizeQuotas(configuration: unknown): typeof PLAN_QUOTA_DEFAULTS {
    const config = this.parseJson<PlanVariantConfiguration>(
      configuration as string,
      { quotas: {}, featureFlags: {} },
    );
    const quotas = (config?.quotas || {}) as Record<string, any>;
    const flags = (config?.featureFlags || {}) as Record<string, any>;

    const numberOr = (value: unknown, fallback: number) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const countOr = (value: unknown, fallback: number) => {
      const parsed = numberOr(value, fallback);
      return parsed === -1 ? -1 : Math.max(0, Math.trunc(parsed));
    };

    // Historical plans only had a combined campaign allowance and an active
    // independent limit. Preserve those limits as closely as possible.
    const legacyMaxCampaigns = quotas.maxCampaigns;
    const legacyIndependent =
      quotas.maxActiveIndependentCampaigns ?? quotas.maxActiveCampaigns;

    const maxHighStreetCampaigns = countOr(
      quotas.maxHighStreetCampaigns ?? legacyMaxCampaigns,
      PLAN_QUOTA_DEFAULTS.maxHighStreetCampaigns,
    );
    const maxIndependentCampaigns = countOr(
      quotas.maxIndependentCampaigns ?? legacyIndependent ?? legacyMaxCampaigns,
      PLAN_QUOTA_DEFAULTS.maxIndependentCampaigns,
    );
    const maxGroupCampaigns = countOr(
      quotas.maxGroupCampaigns,
      PLAN_QUOTA_DEFAULTS.maxGroupCampaigns,
    );
    const maxImagesPerCampaign = numberOr(
      quotas.maxImagesPerCampaign ?? quotas.maxImagesPerListing,
      PLAN_QUOTA_DEFAULTS.maxImagesPerCampaign,
    );
    const priorityRaw = numberOr(
      quotas.highStreetPriority,
      flags.priorityBoost ? 5 : PLAN_QUOTA_DEFAULTS.highStreetPriority,
    );

    return {
      maxHighStreetCampaigns,
      maxIndependentCampaigns,
      maxGroupCampaigns,
      maxImagesPerCampaign: Math.min(
        20,
        Math.max(1, Math.trunc(maxImagesPerCampaign)),
      ),
      highStreetPriority: Math.min(10, Math.max(1, Math.trunc(priorityRaw))),
    };
  }

  /** Resolve the enforced quotas for a membership user. */
  async getQuotasForUser(userId: string): Promise<typeof PLAN_QUOTA_DEFAULTS> {
    const membership = await this.prisma.membership.findUnique({
      where: { userId },
      include: {
        planVariant: { select: { configuration: true, isActive: true } },
        user: {
          select: {
            businessProfile: { select: { activePlanId: true } },
          },
        },
      },
    });

    const now = new Date();
    const membershipActive =
      membership?.isActive &&
      membership.planVariant?.isActive &&
      (!membership.expiresAt || membership.expiresAt > now);

    if (membership?.planVariant?.configuration && membershipActive) {
      return this.normalizeQuotas(membership.planVariant.configuration);
    }

    const activePlanId = membership?.user?.businessProfile?.activePlanId;
    if (activePlanId) {
      const plan = await this.prisma.plan.findUnique({
        where: { id: activePlanId },
        include: {
          variants: {
            where: { isActive: true },
            include: { tierLevel: true },
          },
        },
      });
      const standard =
        plan?.variants.find((v) => v.tierLevel?.name === PlanTier.STANDARD) ||
        plan?.variants[0];
      if (standard) return this.normalizeQuotas(standard.configuration);
      if (plan?.configuration) return this.normalizeQuotas(plan.configuration);
    }

    return { ...PLAN_QUOTA_DEFAULTS };
  }

  /** Resolve the enforced quotas for a business profile. */
  async getQuotasForBusiness(
    businessId: string,
  ): Promise<typeof PLAN_QUOTA_DEFAULTS> {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      select: { userId: true },
    });
    if (!business) return { ...PLAN_QUOTA_DEFAULTS };
    return this.getQuotasForUser(business.userId);
  }

  private normalizeConfiguration(configuration: unknown) {
    const config = this.parseJson<PlanVariantConfiguration>(
      configuration as string,
      { quotas: {}, featureFlags: {} },
    );
    return {
      ...config,
      quotas: this.normalizeQuotas(config),
    };
  }

  private serializeVariant(v: any) {
    const activePrice = v.prices?.find((p: any) => p.isActive) || v.prices?.[0];
    return {
      id: v.id,
      planId: v.planId,
      tierLevelId: v.tierLevelId,
      tier: v.tierLevel?.name || 'STANDARD',
      tierLevel: v.tierLevel,
      isActive: v.isActive,
      features: this.parseJson(v.features, []),
      limitations: this.parseJson(v.limitations, []),
      configuration: this.normalizeConfiguration(
        this.parseJson(v.configuration, {
          quotas: {},
          featureFlags: {},
        }),
      ),
      price: activePrice ? Number(activePrice.amount) : 0,
      activePrice: activePrice
        ? {
            id: activePrice.id,
            amount: Number(activePrice.amount),
            currency: activePrice.currency,
            stripePriceId: activePrice.stripePriceId,
            paypalPlanId: activePrice.paypalPlanId,
            effectiveFrom: activePrice.effectiveFrom,
          }
        : null,
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    };
  }

  private serializePlan(plan: any) {
    const variants = (plan.variants || []).map((v: any) =>
      this.serializeVariant(v),
    );

    // Derive top-level prices & features from variants for backward compatibility
    const standardVariant = variants.find(
      (v: any) => v.tier === PlanTier.STANDARD,
    );
    const proVariant = variants.find((v: any) => v.tier === PlanTier.PRO);
    const proPlusVariant = variants.find(
      (v: any) => v.tier === PlanTier.PRO_PLUS,
    );

    return {
      id: plan.id,
      name: plan.name,
      slug: plan.slug,
      description: plan.description || '',
      tagline: plan.tagline || '',
      bestFor: plan.bestFor || '',
      isFree: plan.isFree,
      isActive: plan.isActive,
      isDefault: plan.isDefault,
      type: plan.type,
      trialDuration: plan.trialDuration,
      seasonId: plan.seasonId,
      monthlyPrice: standardVariant
        ? standardVariant.price
        : plan.monthlyPrice ?? 0,
      quarterlyPrice: proVariant ? proVariant.price : plan.quarterlyPrice ?? 0,
      annualPrice: proPlusVariant
        ? proPlusVariant.price
        : plan.annualPrice ?? 0,
      features: standardVariant
        ? standardVariant.features
        : this.parseJson(plan.features, []),
      limitations: standardVariant
        ? standardVariant.limitations
        : this.parseJson(plan.limitations, []),
      configuration: standardVariant
        ? standardVariant.configuration
        : this.normalizeConfiguration(
            this.parseJson(plan.configuration, { quotas: {}, featureFlags: {} }),
          ),
      variants,
      createdAt: plan.createdAt,
      updatedAt: plan.updatedAt,
    };
  }

  async ensureTierLevels() {
    const tiers = [
      { name: PlanTier.STANDARD, sortOrder: 1, durationDays: 90, isCalendarYear: false },
      { name: PlanTier.PRO, sortOrder: 2, durationDays: 180, isCalendarYear: false },
      { name: PlanTier.PRO_PLUS, sortOrder: 3, durationDays: null, isCalendarYear: true },
    ];

    for (const t of tiers) {
      await this.prisma.planTierLevel.upsert({
        where: { name: t.name },
        update: { sortOrder: t.sortOrder, durationDays: t.durationDays, isCalendarYear: t.isCalendarYear },
        create: { name: t.name, sortOrder: t.sortOrder, durationDays: t.durationDays, isCalendarYear: t.isCalendarYear },
      });
    }

    return this.prisma.planTierLevel.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  private assertExactlyThreeTiers(dto: CreatePlanDto) {
    if (!dto.variants || dto.variants.length !== 3) {
      throw new BadRequestException(
        'Every plan must have exactly 3 variants: STANDARD, PRO, and PRO_PLUS.',
      );
    }
    const tiers = dto.variants.map((v) => v.tier);
    const required = [PlanTier.STANDARD, PlanTier.PRO, PlanTier.PRO_PLUS];
    for (const req of required) {
      if (!tiers.includes(req)) {
        throw new BadRequestException(
          `Missing required variant tier: ${req}. Plan must configure STANDARD, PRO, and PRO_PLUS.`,
        );
      }
    }
  }

  async listPlans() {
    const plans = await this.prisma.plan.findMany({
      include: {
        variants: {
          include: {
            tierLevel: true,
            prices: {
              where: { isActive: true },
            },
          },
        },
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return plans.map((p) => this.serializePlan(p));
  }

  async listActivePlans() {
    const plans = await this.prisma.plan.findMany({
      // Free plans are no longer part of the catalogue. Historical free plans
      // remain readable through the admin listing but are never purchasable.
      where: { isActive: true, isFree: false },
      include: {
        variants: {
          where: { isActive: true },
          include: {
            tierLevel: true,
            prices: {
              where: { isActive: true },
            },
          },
        },
      },
      orderBy: [{ isDefault: 'desc' }, { monthlyPrice: 'asc' }],
    });
    return plans.map((p) => this.serializePlan(p));
  }

  async findOne(id: string) {
    const plan = await this.prisma.plan.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: {
        variants: {
          include: {
            tierLevel: true,
            prices: {
              where: { isActive: true },
            },
          },
        },
      },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    return this.serializePlan(plan);
  }

  /**
   * Resolves a PlanVariant and its active price given either a variantId or a planId.
   */
  async resolveActivePrice(variantOrPlanId: string) {
    // 1. Try finding PlanVariant directly
    const variant = await this.prisma.planVariant.findUnique({
      where: { id: variantOrPlanId },
      include: {
        plan: true,
        tierLevel: true,
        prices: {
          where: { isActive: true },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
    });

    if (variant) {
      const activePrice = variant.prices[0];
      if (!activePrice) {
        throw new NotFoundException(
          `No active price configured for variant ${variant.id}`,
        );
      }
      return { variant, price: activePrice, plan: variant.plan };
    }

    // 2. If not a variantId, try finding Plan by ID or slug and resolve its STANDARD variant
    const plan = await this.prisma.plan.findFirst({
      where: { OR: [{ id: variantOrPlanId }, { slug: variantOrPlanId }] },
      include: {
        variants: {
          include: {
            tierLevel: true,
            prices: {
              where: { isActive: true },
              orderBy: { effectiveFrom: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    if (!plan || !plan.variants.length) {
      throw new NotFoundException(
        `Plan or variant not found for ID "${variantOrPlanId}"`,
      );
    }

    const standardVariant =
      plan.variants.find((v) => v.tierLevel?.name === PlanTier.STANDARD) ||
      plan.variants[0];
    const activePrice = standardVariant.prices[0];

    return { variant: standardVariant, price: activePrice, plan };
  }

  /**
   * Atomic Plan Creation enforcing exactly 3 variants (STANDARD, PRO, PRO_PLUS).
   */
  async create(dto: CreatePlanDto) {
    const slug = dto.slug ? this.slugify(dto.slug) : this.slugify(dto.name);
    dto.slug = slug;

    // Normalize variants if user sent legacy single-price payload
    if (!dto.variants || dto.variants.length === 0) {
      dto.variants = this.generateDefaultVariantsFromLegacyDto(dto);
    }

    this.assertExactlyThreeTiers(dto);
    await this.validatePlanRules(dto);

    const existingSlug = await this.prisma.plan.findUnique({ where: { slug } });
    if (existingSlug) {
      throw new ConflictException(`Plan with slug "${slug}" already exists`);
    }

    const tierLevels = await this.ensureTierLevels();

    const result = await this.prisma.$transaction(async (tx) => {
      const standardV = dto.variants.find((v) => v.tier === PlanTier.STANDARD);
      const proV = dto.variants.find((v) => v.tier === PlanTier.PRO);
      const proPlusV = dto.variants.find((v) => v.tier === PlanTier.PRO_PLUS);

      const plan = await tx.plan.create({
        data: {
          name: dto.name,
          slug,
          description: dto.description || null,
          tagline: dto.tagline || null,
          bestFor: dto.bestFor || null,
          isFree: false,
          isActive: dto.isActive ?? true,
          isDefault: dto.isDefault ?? false,
          type: dto.type || PlanType.STANDARD,
          trialDuration: dto.type === PlanType.TRIAL ? dto.trialDuration : null,
          seasonId: dto.type === PlanType.SEASONAL ? dto.seasonId : null,
          monthlyPrice: standardV?.price ?? 0,
          quarterlyPrice: proV?.price ?? 0,
          annualPrice: proPlusV?.price ?? 0,
          features: JSON.stringify(standardV?.features || []),
          limitations: JSON.stringify(standardV?.limitations || []),
          configuration: JSON.stringify(standardV?.configuration || {}),
        },
      });

      for (const vDto of dto.variants) {
        const tierLevel = tierLevels.find((t) => t.name === vDto.tier);
        if (!tierLevel) {
          throw new BadRequestException(`Tier level ${vDto.tier} not found`);
        }

        const priceAmount = Number(vDto.price || 0);

        const variant = await tx.planVariant.create({
          data: {
            planId: plan.id,
            tierLevelId: tierLevel.id,
            isActive: true,
            features: JSON.stringify(vDto.features || []),
            limitations: JSON.stringify(vDto.limitations || []),
            configuration: JSON.stringify(vDto.configuration || {}),
          },
        });

        await tx.planPrice.create({
          data: {
            planVariantId: variant.id,
            amount: priceAmount,
            currency: 'GBP',
            stripePriceId: vDto.stripePriceId || null,
            paypalPlanId: vDto.paypalPlanId || null,
            isActive: true,
            effectiveFrom: new Date(),
            effectiveTo: null,
          },
        });
      }

      if (dto.isDefault) {
        await tx.plan.updateMany({
          where: { isDefault: true, id: { not: plan.id } },
          data: { isDefault: false },
        });
      }

      return plan;
    });

    return this.findOne(result.id);
  }

  /**
   * Versioned Repricing Pattern (POST /plans/variants/:variantId/prices).
   * Old price rows are deactivated and historical snapshot records remain immutable.
   */
  async repriceVariant(variantId: string, dto: RepriceVariantDto) {
    const variant = await this.prisma.planVariant.findUnique({
      where: { id: variantId },
    });
    if (!variant) throw new NotFoundException('Plan variant not found');

    const newPrice = await this.prisma.$transaction(async (tx) => {
      // 1. Deactivate old active price
      await tx.planPrice.updateMany({
        where: { planVariantId: variantId, isActive: true },
        data: { isActive: false, effectiveTo: new Date() },
      });

      // 2. Insert new active price row
      return tx.planPrice.create({
        data: {
          planVariantId: variantId,
          amount: Number(dto.amount),
          currency: dto.currency || 'GBP',
          stripePriceId: dto.stripePriceId || null,
          paypalPlanId: dto.paypalPlanId || null,
          isActive: true,
          effectiveFrom: new Date(),
          effectiveTo: null,
        },
      });
    });

    return newPrice;
  }

  async update(id: string, dto: UpdatePlanDto) {
    const existing = await this.prisma.plan.findUnique({
      where: { id },
      include: {
        variants: {
          include: { tierLevel: true, prices: { where: { isActive: true } } },
        },
      },
    });
    if (!existing) throw new NotFoundException('Plan not found');

    await this.validatePlanRules(dto, id);

    const slug = dto.slug
      ? this.slugify(dto.slug)
      : dto.name
        ? this.slugify(dto.name)
        : existing.slug;

    if (slug !== existing.slug) {
      const conflict = await this.prisma.plan.findUnique({ where: { slug } });
      if (conflict && conflict.id !== id) {
        throw new ConflictException(`Slug "${slug}" already in use`);
      }
    }

    const tierLevels = await this.ensureTierLevels();

    await this.prisma.$transaction(async (tx) => {
      await tx.plan.update({
        where: { id },
        data: {
          name: dto.name ?? existing.name,
          slug,
          description:
            dto.description !== undefined
              ? dto.description
              : existing.description,
          tagline: dto.tagline !== undefined ? dto.tagline : existing.tagline,
          bestFor: dto.bestFor !== undefined ? dto.bestFor : existing.bestFor,
          isFree: false,
          isActive: dto.isActive !== undefined ? dto.isActive : existing.isActive,
          isDefault:
            dto.isDefault !== undefined ? dto.isDefault : existing.isDefault,
          type: dto.type ?? (existing.type as PlanType),
          trialDuration:
            dto.type === PlanType.TRIAL
              ? dto.trialDuration
              : existing.trialDuration,
          seasonId:
            dto.type === PlanType.SEASONAL ? dto.seasonId : existing.seasonId,
        },
      });

      // Update variants if provided
      if (dto.variants && dto.variants.length > 0) {
        for (const vDto of dto.variants) {
          const tierLevel = tierLevels.find((t) => t.name === vDto.tier);
          if (!tierLevel) continue;

          let variant = existing.variants.find(
            (v) => v.tierLevelId === tierLevel.id,
          );

          if (!variant) {
            variant = await tx.planVariant.create({
              data: {
                planId: id,
                tierLevelId: tierLevel.id,
                isActive: true,
                features: JSON.stringify(vDto.features || []),
                limitations: JSON.stringify(vDto.limitations || []),
                configuration: JSON.stringify(vDto.configuration || {}),
              },
              include: { tierLevel: true, prices: true },
            });
          } else {
            await tx.planVariant.update({
              where: { id: variant.id },
              data: {
                features: JSON.stringify(vDto.features || []),
                limitations: JSON.stringify(vDto.limitations || []),
                configuration: JSON.stringify(vDto.configuration || {}),
              },
            });
          }

          // Handle price updates
          const activePrice = variant.prices?.find((p) => p.isActive);
          const newAmount = Number(vDto.price || 0);

          if (!activePrice) {
            await tx.planPrice.create({
              data: {
                planVariantId: variant.id,
                amount: newAmount,
                currency: 'GBP',
                stripePriceId: vDto.stripePriceId || null,
                paypalPlanId: vDto.paypalPlanId || null,
                isActive: true,
                effectiveFrom: new Date(),
              },
            });
          } else if (Number(activePrice.amount) !== newAmount) {
            await tx.planPrice.update({
              where: { id: activePrice.id },
              data: { isActive: false, effectiveTo: new Date() },
            });
            await tx.planPrice.create({
              data: {
                planVariantId: variant.id,
                amount: newAmount,
                currency: 'GBP',
                stripePriceId: vDto.stripePriceId || activePrice.stripePriceId,
                paypalPlanId: vDto.paypalPlanId || activePrice.paypalPlanId,
                isActive: true,
                effectiveFrom: new Date(),
              },
            });
          }
        }
      }

      if (dto.isDefault) {
        await tx.plan.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }
    });

    return this.findOne(id);
  }

  async remove(id: string) {
    const existing = await this.prisma.plan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Plan not found');

    await this.prisma.plan.update({ where: { id }, data: { isActive: false } });
    return { success: true };
  }

  getSchema() {
    return PLAN_SCHEMA;
  }

  private generateDefaultVariantsFromLegacyDto(
    dto: CreatePlanDto,
  ): VariantConfigDto[] {
    const mPrice = Number(dto.monthlyPrice || 0);
    const qPrice = Number(dto.quarterlyPrice || mPrice * 2.7);
    const aPrice = Number(dto.annualPrice || mPrice * 10);

    return [
      {
        tier: PlanTier.STANDARD,
        price: mPrice,
        features: dto.features || [],
        limitations: dto.limitations || [],
        configuration: dto.configuration,
        stripePriceId: dto.stripeMonthlyPriceId,
        paypalPlanId: dto.paypalMonthlyPlanId,
      },
      {
        tier: PlanTier.PRO,
        price: qPrice,
        features: dto.features || [],
        limitations: dto.limitations || [],
        configuration: dto.configuration,
        stripePriceId: dto.stripeQuarterlyPriceId,
        paypalPlanId: dto.paypalQuarterlyPlanId,
      },
      {
        tier: PlanTier.PRO_PLUS,
        price: aPrice,
        features: dto.features || [],
        limitations: dto.limitations || [],
        configuration: dto.configuration,
        stripePriceId: dto.stripeAnnualPriceId,
        paypalPlanId: dto.paypalAnnualPlanId,
      },
    ];
  }

  private validateVariantQuotas(variants: VariantConfigDto[]) {
    for (const variant of variants) {
      const quotas = this.normalizeQuotas(variant.configuration);
      const raw = (variant.configuration?.quotas || {}) as Record<string, any>;

      // Priority is a bounded fairness weight, never unlimited.
      if (
        raw.highStreetPriority !== undefined &&
        (!Number.isInteger(Number(raw.highStreetPriority)) ||
          Number(raw.highStreetPriority) < 1 ||
          Number(raw.highStreetPriority) > 10)
      ) {
        throw new BadRequestException(
          `${variant.tier} High Street priority must be a whole number between 1 and 10.`,
        );
      }
      if (
        raw.maxImagesPerCampaign !== undefined &&
        (Number(raw.maxImagesPerCampaign) < 1 ||
          Number(raw.maxImagesPerCampaign) > 20)
      ) {
        throw new BadRequestException(
          `${variant.tier} images per campaign must be between 1 and 20.`,
        );
      }

      const countQuotaLabels: Array<[string, string]> = [
        ['maxHighStreetCampaigns', 'High Street campaign'],
        ['maxIndependentCampaigns', 'independent campaign'],
        ['maxGroupCampaigns', 'group campaign'],
      ];
      for (const [key, label] of countQuotaLabels) {
        if (
          raw[key] !== undefined &&
          Number(raw[key]) !== -1 &&
          (!Number.isInteger(Number(raw[key])) || Number(raw[key]) < 0)
        ) {
          throw new BadRequestException(
            `${variant.tier} ${label} allowance must be a whole number of 0 or more (or -1 for unlimited).`,
          );
        }
      }

      // Defensive: make sure the normaliser did not silently change a bad value.
      if (quotas.highStreetPriority < 1 || quotas.highStreetPriority > 10) {
        throw new BadRequestException(
          `${variant.tier} High Street priority must be between 1 and 10.`,
        );
      }
    }
  }

  private async validatePlanRules(
    dto: CreatePlanDto | UpdatePlanDto,
    exceptId?: string,
  ) {
    if (dto.isFree === true) {
      throw new BadRequestException(
        'Free plans are not supported. Set a paid price for every plan variant.',
      );
    }

    if (dto.variants?.length) {
      this.validateVariantQuotas(dto.variants);
    }

    if (dto.type === PlanType.TRIAL) {
      const trialDuration = dto.trialDuration ?? 0;
      if (!trialDuration || trialDuration <= 0) {
        throw new BadRequestException(
          'TRIAL plans must specify a positive trialDuration (in days)',
        );
      }
      const otherTrial = await this.prisma.plan.findFirst({
        where: {
          type: 'TRIAL',
          isActive: true,
          ...(exceptId ? { id: { not: exceptId } } : {}),
        },
        select: { id: true, name: true },
      });
      if (otherTrial) {
        throw new ConflictException(
          `Only one active TRIAL plan is allowed ("${otherTrial.name}" already exists). Edit or deactivate it first.`,
        );
      }
    }

    if (dto.type === PlanType.SEASONAL) {
      if (!dto.seasonId) {
        throw new BadRequestException('SEASONAL plans must specify a seasonId');
      }
      const season = await this.prisma.seasonalRule.findUnique({
        where: { id: dto.seasonId },
        select: { id: true },
      });
      if (!season) {
        throw new BadRequestException(
          `Season "${dto.seasonId}" does not exist. Create it under Seasonal Campaigns first.`,
        );
      }
    }
  }
}
