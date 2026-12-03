import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CONTENT_STATUS,
  PUBLIC_ROTATOR_STATUSES,
  ROTATION_STRATEGIES,
  ROTATOR_ITEM_STATUS,
  ROTATOR_TYPE,
  type RotationStrategy,
} from '../../common/domain.constants';
import { RotatorCacheService } from './rotator-cache.service';
import { FEATURES } from '../../config/feature-flags';
import {
  orderItems,
  selectByStrategy,
  type RandomSource,
} from './rotator.strategy';
import type {
  EligibleRotatorItem,
  PublicHighStreetExperience,
  PublicRotatorItem,
  RotatorDefinition,
  RotatorDynamicState,
  RotatorFallback,
  RotatorItemDefinition,
  RotatorNextResult,
  RotatorTrackingContext,
} from './rotator.types';

const highStreetInclude = {
  rotators: {
    where: { rotatorType: ROTATOR_TYPE.HIGH_STREET },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    include: {
      items: {
        orderBy: [
          { priority: 'desc' as const },
          { position: 'asc' as const },
        ],
        include: {
          promotionalItem: {
            include: { offerDetail: true, coupon: true },
          },
          business: {
            include: {
              user: {
                include: {
                  membership: {
                    include: { planVariant: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.HighStreetInclude;

type HighStreetWithRotator = Prisma.HighStreetGetPayload<{
  include: typeof highStreetInclude;
}>;

const TRACK_TYPES = new Set([
  'SCAN',
  'IMPRESSION',
  'CLAIM',
  'QUICK_CLAIM',
  'REDEMPTION',
  'VIEW',
  'CLICK',
  'DIRECTIONS',
  'CALL_CLICK',
  'REDIRECT',
  'ENGAGEMENT',
  'SAVE',
]);

const RETRYABLE = Symbol('retryable-selection');

class RetrySelectionError extends Error {
  readonly [RETRYABLE] = true;
}

interface SelectionOptions {
  now?: Date;
  random?: RandomSource;
  record?: boolean;
  tracking?: RotatorTrackingContext;
}

interface PreviewOptions {
  count?: number;
  strategy?: RotationStrategy;
  now?: Date;
}

@Injectable()
export class RotatorService {
  private readonly logger = new Logger(RotatorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RotatorCacheService,
  ) {}

  // -------------------------------------------------------------------------
  // Definition loading (cached expensive joins)
  // -------------------------------------------------------------------------

  async getDefinition(idOrSlug: string): Promise<RotatorDefinition | null> {
    const cacheKey = `hs:${idOrSlug}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const highStreet = await this.prisma.highStreet.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: highStreetInclude,
    });

    if (!highStreet) return null;

    const definition = this.toDefinition(highStreet);
    this.cache.set(cacheKey, definition);
    this.cache.set(`hs:id:${definition.highStreet.id}`, definition);
    this.cache.set(`hs:slug:${definition.highStreet.slug}`, definition);
    return definition;
  }

  /**
   * Admin preview uses a rotator id rather than a public High Street slug.
   * The rotator's high street definition is reused so preview and live delivery
   * share exactly the same eligibility and strategy code.
   */
  async getDefinitionByRotatorId(
    rotatorId: string,
  ): Promise<RotatorDefinition | null> {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id: rotatorId },
      select: { highStreetId: true },
    });
    if (!rotator?.highStreetId) return null;
    return this.getDefinition(rotator.highStreetId);
  }

  // -------------------------------------------------------------------------
  // Public experience
  // -------------------------------------------------------------------------

  async getExperience(
    idOrSlug: string,
    options: { now?: Date } = {},
  ): Promise<PublicHighStreetExperience> {
    const definition = await this.getDefinition(idOrSlug);
    const now = options.now ?? new Date();

    if (!definition) {
      return this.emptyExperience(this.defaultFallback());
    }

    const state = definition.rotator
      ? await this.getDynamicState(definition.rotator.id)
      : null;
    const eligible = state
      ? this.buildEligibleItems(definition, state, now)
      : [];
    const fallback = this.resolveFallback(definition);

    if (!definition.rotator || eligible.length === 0) {
      return {
        highStreet: this.publicHighStreet(definition),
        rotator: definition.rotator
          ? this.publicRotator(definition)
          : null,
        items: [],
        fallback,
      };
    }

    return {
      highStreet: this.publicHighStreet(definition),
      rotator: this.publicRotator(definition),
      items: orderItems(eligible).map((item) => this.toPublicItem(item)),
      fallback,
    };
  }

  /**
   * Selects the next item and (by default) commits the pointer/counters and an
   * IMPRESSION event atomically.
   *
   * Sequential/scarcity/split take a row lock on the rotator so concurrent
   * scans are serialised and every request receives a valid item. Random
   * selection has no shared pointer and uses an atomic counter increment.
   */
  async getNext(
    idOrSlug: string,
    options: SelectionOptions = {},
  ): Promise<RotatorNextResult> {
    const definition = await this.getDefinition(idOrSlug);
    const now = options.now ?? new Date();

    if (!definition?.rotator) {
      return this.fallbackNext(this.defaultFallback());
    }

    const strategy = definition.rotator.strategy;

    if (options.record === false) {
      const state = await this.getDynamicState(definition.rotator.id);
      if (!state) return this.fallbackNext(this.defaultFallback());
      const eligible = this.buildEligibleItems(definition, state, now);
      const fallback = this.resolveFallback(definition);
      const selection = selectByStrategy(
        strategy,
        eligible,
        { pointer: state.pointer, lastItemId: state.lastItemId },
        options.random,
      );
      return {
        highStreet: this.publicHighStreet(definition),
        rotator: this.publicRotator(definition),
        item: selection
          ? this.toPublicItem(selection.item)
          : this.buildFallbackItem(fallback),
        totalEligible: eligible.length,
        fallback,
      };
    }

    if (strategy !== ROTATION_STRATEGIES.RANDOM) {
      const result = await this.selectAndCommitLocked(
        definition,
        now,
        strategy,
        options.tracking,
      );
      return {
        highStreet: this.publicHighStreet(definition),
        rotator: this.publicRotator(definition),
        item: result.item
          ? this.toPublicItem(result.item)
          : this.buildFallbackItem(result.fallback),
        totalEligible: result.totalEligible,
        fallback: result.fallback,
      };
    }

    const maxAttempts = 8;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const state = await this.getDynamicState(definition.rotator.id);
      if (!state) {
        return this.fallbackNext(this.defaultFallback());
      }

      const eligible = this.buildEligibleItems(definition, state, now);
      const fallback = this.resolveFallback(definition);

      if (!this.isRotatorPublic(definition, state, now) || eligible.length === 0) {
        return {
          highStreet: this.publicHighStreet(definition),
          rotator: this.publicRotator(definition),
          item: this.buildFallbackItem(fallback),
          totalEligible: 0,
          fallback,
        };
      }

      const selection = selectByStrategy(
        strategy,
        eligible,
        { pointer: state.pointer, lastItemId: state.lastItemId },
        options.random,
      );

      if (!selection) {
        return {
          highStreet: this.publicHighStreet(definition),
          rotator: this.publicRotator(definition),
          item: this.buildFallbackItem(fallback),
          totalEligible: eligible.length,
          fallback,
        };
      }

      const committed = await this.commitSelection(
        definition,
        state,
        selection.item,
        selection.nextPointer,
        selection.nextLastItemId,
        strategy,
        now,
        options.tracking,
      );

      if (committed) {
        return {
          highStreet: this.publicHighStreet(definition),
          rotator: this.publicRotator(definition),
          item: this.toPublicItem(selection.item),
          totalEligible: eligible.length,
          fallback,
        };
      }
    }

    this.logger.warn(
      `Could not advance rotator ${definition.rotator.id} after ${maxAttempts} attempts`,
    );
    return this.fallbackNext(this.resolveFallback(definition));
  }

  private async selectAndCommitLocked(
    definition: RotatorDefinition,
    now: Date,
    strategy: RotationStrategy,
    tracking?: RotatorTrackingContext,
  ): Promise<{
    item: EligibleRotatorItem | null;
    totalEligible: number;
    fallback: RotatorFallback;
  }> {
    const rotator = definition.rotator;
    if (!rotator) {
      return {
        item: null,
        totalEligible: 0,
        fallback: this.defaultFallback(),
      };
    }

    const fallback = this.resolveFallback(definition);

    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          pointer: number;
          lastItemId: string | null;
          status: string;
          startDate: Date | null;
          endDate: Date | null;
        }>
      >`
        SELECT "pointer", "lastItemId", "status", "startDate", "endDate"
        FROM "Rotator"
        WHERE "id" = ${rotator.id}
        FOR UPDATE
      `;
      const lockedRotator = locked[0];
      if (!lockedRotator) {
        return { item: null, totalEligible: 0, fallback };
      }

      const items = await tx.rotatorItem.findMany({
        where: { rotatorId: rotator.id },
        select: {
          id: true,
          status: true,
          startDate: true,
          endDate: true,
          scarcityLimit: true,
          deliveredCount: true,
          claimCount: true,
        },
      });

      const state: RotatorDynamicState = {
        pointer: lockedRotator.pointer,
        lastItemId: lockedRotator.lastItemId,
        status: lockedRotator.status,
        startDate: lockedRotator.startDate,
        endDate: lockedRotator.endDate,
        items: new Map(
          items.map((item) => [
            item.id,
            {
              status: item.status,
              startDate: item.startDate,
              endDate: item.endDate,
              scarcityLimit: item.scarcityLimit,
              deliveredCount: item.deliveredCount,
              claimCount: item.claimCount,
            },
          ]),
        ),
      };

      if (!this.isRotatorPublic(definition, state, now)) {
        return { item: null, totalEligible: 0, fallback };
      }

      const eligible = this.buildEligibleItems(definition, state, now);
      if (eligible.length === 0) {
        return { item: null, totalEligible: 0, fallback };
      }

      const selection = selectByStrategy(strategy, eligible, {
        pointer: state.pointer,
        lastItemId: state.lastItemId,
      });
      if (!selection) {
        return { item: null, totalEligible: eligible.length, fallback };
      }

      const selected = selection.item;
      if (selected.scarcityLimit !== null && selected.scarcityLimit > 0) {
        const increment = await tx.rotatorItem.updateMany({
          where: {
            id: selected.id,
            deliveredCount: { lt: selected.scarcityLimit },
          },
          data: { deliveredCount: { increment: 1 } },
        });
        if (increment.count === 0) {
          // The item became exhausted between the locked read and the write.
          // The next request will see the fresh count.
          return { item: null, totalEligible: eligible.length, fallback };
        }
      } else {
        await tx.rotatorItem.update({
          where: { id: selected.id },
          data: { deliveredCount: { increment: 1 } },
        });
      }

      await tx.rotator.update({
        where: { id: rotator.id },
        data: {
          pointer: selection.nextPointer,
          lastItemId: selection.nextLastItemId ?? selected.id,
        },
      });

      if (selected.content.legacyOfferId) {
        await tx.offer.update({
          where: { id: selected.content.legacyOfferId },
          data: { scans: { increment: 1 } },
        });
      }

      await tx.activity.create({
        data: {
          type: 'IMPRESSION',
          description: `Rotator impression: ${definition.highStreet.name}`,
          offerId: selected.content.legacyOfferId,
          businessId: selected.businessId,
          highStreetId: definition.highStreet.id,
          rotatorId: rotator.id,
          rotatorItemId: selected.id,
          promotionalItemId: selected.promotionalItemId,
          sessionId: tracking?.sessionId ?? null,
          visitorId: tracking?.visitorId ?? 'Anonymous',
          device: tracking?.device ?? 'Unknown',
          interestScore: 'low',
        },
      });

      return {
        item: selected,
        totalEligible: eligible.length,
        fallback,
      };
    });
  }

  async getPublicItems(
    idOrSlug: string,
    options: { now?: Date } = {},
  ): Promise<PublicRotatorItem[]> {
    const experience = await this.getExperience(idOrSlug, options);
    return experience.items;
  }

  async testFallback(rotatorId: string): Promise<RotatorFallback> {
    const definition = await this.getDefinitionByRotatorId(rotatorId);
    return definition
      ? this.resolveFallback(definition)
      : this.defaultFallback();
  }

  // -------------------------------------------------------------------------
  // Preview
  // -------------------------------------------------------------------------

  async preview(
    rotatorId: string,
    options: PreviewOptions = {},
  ): Promise<{
    strategy: RotationStrategy;
    items: PublicRotatorItem[];
    fallback: RotatorFallback;
    totalEligible: number;
  }> {
    const definition = await this.getDefinitionByRotatorId(rotatorId);
    if (!definition?.rotator) {
      return {
        strategy: ROTATION_STRATEGIES.SEQUENTIAL,
        items: [],
        fallback: this.defaultFallback(),
        totalEligible: 0,
      };
    }

    const now = options.now ?? new Date();
    const strategy = options.strategy ?? definition.rotator.strategy;
    const count = Math.min(Math.max(options.count ?? 5, 1), 25);
    const state = await this.getDynamicState(definition.rotator.id);
    if (!state) {
      return {
        strategy,
        items: [],
        fallback: this.resolveFallback(definition),
        totalEligible: 0,
      };
    }

    const localState: RotatorDynamicState = {
      ...state,
      items: new Map(
        Array.from(state.items.entries()).map(([id, value]) => [
          id,
          { ...value },
        ]),
      ),
    };

    const result: PublicRotatorItem[] = [];
    let totalEligible = 0;

    for (let index = 0; index < count; index += 1) {
      const eligible = this.buildEligibleItems(definition, localState, now);
      totalEligible = eligible.length;
      if (eligible.length === 0) break;

      const selection = selectByStrategy(strategy, eligible, {
        pointer: localState.pointer,
        lastItemId: localState.lastItemId,
      });
      if (!selection) break;

      result.push(this.toPublicItem(selection.item));
      localState.pointer = selection.nextPointer;
      localState.lastItemId = selection.nextLastItemId;

      // Simulate scarcity consumption so a preview does not show an exhausted
      // item more often than the live engine would.
      const current = localState.items.get(selection.item.id);
      if (current) {
        current.deliveredCount += 1;
      }
    }

    return {
      strategy,
      items: result,
      fallback: this.resolveFallback(definition),
      totalEligible,
    };
  }

  // -------------------------------------------------------------------------
  // Tracking
  // -------------------------------------------------------------------------

  async trackAction(
    idOrSlug: string,
    itemOrOfferId: string,
    rawType: string,
    context: RotatorTrackingContext = {},
  ): Promise<{ id: string; type: string; offerId: string | null }> {
    const type = rawType.toUpperCase();
    if (!TRACK_TYPES.has(type)) {
      throw new BadRequestException(
        `Unsupported engagement type: ${type}`,
      );
    }
    if (type === 'QUICK_CLAIM' && !FEATURES.leadCapture) {
      throw new BadRequestException('Lead capture is currently disabled');
    }
    if (context.email !== undefined && context.email !== '') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(context.email)) {
        throw new BadRequestException('Invalid email address');
      }
    }
    if (context.phone !== undefined && context.phone !== '') {
      if (!/^[+()\d\s-]{6,20}$/.test(context.phone)) {
        throw new BadRequestException('Invalid phone number');
      }
    }

    const definition = await this.getDefinition(idOrSlug);
    const item = definition
      ? this.findItem(definition, itemOrOfferId)
      : null;
    const legacyOffer = item
      ? null
      : await this.prisma.offer.findUnique({
          where: { id: itemOrOfferId },
          select: { id: true, businessId: true },
        });

    const metadata = this.trackingMetadata(type, context);
    const legacyOfferId = item?.content.legacyOfferId ?? legacyOffer?.id ?? null;
    const businessId = item?.businessId ?? legacyOffer?.businessId ?? null;

    const activity = await this.prisma.$transaction(async (tx) => {
      if (item) {
        if (type === 'IMPRESSION' || type === 'SCAN') {
          await tx.rotatorItem.update({
            where: { id: item.id },
            data: { deliveredCount: { increment: 1 } },
          });
          if (legacyOfferId) {
            await tx.offer.update({
              where: { id: legacyOfferId },
              data: { scans: { increment: 1 } },
            });
          }
        }

        if (type === 'CLAIM' || type === 'QUICK_CLAIM' || type === 'REDEMPTION') {
          await tx.rotatorItem.update({
            where: { id: item.id },
            data: { claimCount: { increment: 1 } },
          });
          if (legacyOfferId) {
            await tx.offer.update({
              where: { id: legacyOfferId },
              data: { claims: { increment: 1 } },
            });
          }
        }
      } else if (legacyOfferId) {
        // Defensive legacy path for an offer not attached to a rotator.
        if (type === 'IMPRESSION' || type === 'SCAN') {
          await tx.offer.update({
            where: { id: legacyOfferId },
            data: { scans: { increment: 1 } },
          });
        }
        if (
          type === 'CLAIM' ||
          type === 'QUICK_CLAIM' ||
          type === 'REDEMPTION'
        ) {
          await tx.offer.update({
            where: { id: legacyOfferId },
            data: { claims: { increment: 1 } },
          });
        }
      }

      return tx.activity.create({
        data: {
          type,
          description: this.activityDescription(type, definition, item),
          offerId: legacyOfferId,
          businessId,
          highStreetId: definition?.highStreet.id ?? null,
          rotatorId: definition?.rotator?.id ?? null,
          rotatorItemId: item?.id ?? null,
          promotionalItemId: item?.promotionalItemId ?? null,
          sessionId: context.sessionId ?? null,
          visitorId: context.visitorId ?? 'Anonymous',
          device: context.device ?? 'Unknown',
          interestScore: type === 'IMPRESSION' || type === 'SCAN' ? 'low' : 'high',
          metadata,
        },
      });
    });

    return { id: activity.id, type, offerId: legacyOfferId };
  }

  // -------------------------------------------------------------------------
  // Internal selection/persistence
  // -------------------------------------------------------------------------

  private async commitSelection(
    definition: RotatorDefinition,
    state: RotatorDynamicState,
    item: EligibleRotatorItem,
    nextPointer: number,
    nextLastItemId: string | null,
    strategy: RotationStrategy,
    now: Date,
    tracking?: RotatorTrackingContext,
  ): Promise<boolean> {
    const rotator = definition.rotator;
    if (!rotator) return false;

    try {
      await this.prisma.$transaction(async (tx) => {
        // Scarcity delivery is conditional. If another request consumed the
        // last slot, abort and retry with a fresh eligible set.
        if (item.scarcityLimit !== null) {
          const increment = await tx.rotatorItem.updateMany({
            where: {
              id: item.id,
              deliveredCount: { lt: item.scarcityLimit },
            },
            data: { deliveredCount: { increment: 1 } },
          });
          if (increment.count === 0) throw new RetrySelectionError();
        } else {
          await tx.rotatorItem.update({
            where: { id: item.id },
            data: { deliveredCount: { increment: 1 } },
          });
        }

        // Random has no ordered pointer. Sequential/scarcity use a stable
        // last-item compare-and-swap; split uses the weighted-cycle pointer.
        if (strategy === ROTATION_STRATEGIES.RANDOM) {
          await tx.rotator.update({
            where: { id: rotator.id },
            data: { lastItemId: nextLastItemId ?? item.id },
          });
        } else if (strategy === ROTATION_STRATEGIES.SPLIT) {
          const advanced = await tx.rotator.updateMany({
            where: { id: rotator.id, pointer: state.pointer },
            data: {
              pointer: nextPointer,
              lastItemId: nextLastItemId ?? item.id,
            },
          });
          if (advanced.count === 0) throw new RetrySelectionError();
        } else {
          const advanced = await tx.rotator.updateMany({
            where: { id: rotator.id, lastItemId: state.lastItemId },
            data: {
              lastItemId: nextLastItemId ?? item.id,
              pointer: nextPointer,
            },
          });
          if (advanced.count === 0) throw new RetrySelectionError();
        }

        if (item.content.legacyOfferId) {
          await tx.offer.update({
            where: { id: item.content.legacyOfferId },
            data: { scans: { increment: 1 } },
          });
        }

        await tx.activity.create({
          data: {
            type: 'IMPRESSION',
            description: `Rotator impression: ${definition.highStreet.name}`,
            offerId: item.content.legacyOfferId,
            businessId: item.businessId,
            highStreetId: definition.highStreet.id,
            rotatorId: rotator.id,
            rotatorItemId: item.id,
            promotionalItemId: item.promotionalItemId,
            sessionId: tracking?.sessionId ?? null,
            visitorId: tracking?.visitorId ?? 'Anonymous',
            device: tracking?.device ?? 'Unknown',
            interestScore: 'low',
          },
        });
      });
      return true;
    } catch (error) {
      if (error instanceof RetrySelectionError) return false;
      throw error;
    }
  }

  private async getDynamicState(
    rotatorId: string,
  ): Promise<RotatorDynamicState | null> {
    const [rotator, items] = await Promise.all([
      this.prisma.rotator.findUnique({
        where: { id: rotatorId },
        select: {
          pointer: true,
          lastItemId: true,
          status: true,
          startDate: true,
          endDate: true,
        },
      }),
      this.prisma.rotatorItem.findMany({
        where: { rotatorId },
        select: {
          id: true,
          status: true,
          startDate: true,
          endDate: true,
          scarcityLimit: true,
          deliveredCount: true,
          claimCount: true,
        },
      }),
    ]);

    if (!rotator) return null;

    return {
      pointer: rotator.pointer,
      lastItemId: rotator.lastItemId,
      status: rotator.status,
      startDate: rotator.startDate,
      endDate: rotator.endDate,
      items: new Map(
        items.map((item) => [
          item.id,
          {
            status: item.status,
            startDate: item.startDate,
            endDate: item.endDate,
            scarcityLimit: item.scarcityLimit,
            deliveredCount: item.deliveredCount,
            claimCount: item.claimCount,
          },
        ]),
      ),
    };
  }

  private buildEligibleItems(
    definition: RotatorDefinition,
    state: RotatorDynamicState,
    now: Date,
  ): EligibleRotatorItem[] {
    if (!this.isRotatorPublic(definition, state, now)) return [];
    if (!this.isHighStreetPublic(definition)) return [];

    const eligible: EligibleRotatorItem[] = [];

    for (const item of definition.items) {
      const dynamic = state.items.get(item.id);
      if (!dynamic) continue;
      if (dynamic.status !== ROTATOR_ITEM_STATUS.INCLUDED) continue;
      if (!this.isWithinWindow(dynamic.startDate, dynamic.endDate, now)) {
        continue;
      }
      if (!this.isWithinWindow(item.content.startDate, item.content.endDate, now)) {
        continue;
      }
      if (!this.isContentStatusEligible(item.content.status)) continue;
      if (!this.isBusinessEligible(item.business, now)) continue;

      const scarcityLimit = dynamic.scarcityLimit ?? item.scarcityLimit;
      if (
        scarcityLimit !== null &&
        scarcityLimit > 0 &&
        dynamic.deliveredCount >= scarcityLimit
      ) {
        continue;
      }

      eligible.push({
        ...item,
        deliveredCount: dynamic.deliveredCount,
        claimCount: dynamic.claimCount,
        scarcityLimit,
        effectiveWeight: Math.max(1, item.weight || 1),
      });
    }

    return eligible;
  }

  private isRotatorPublic(
    definition: RotatorDefinition,
    state: RotatorDynamicState,
    now: Date,
  ): boolean {
    if (!definition.rotator) return false;
    if (
      !(PUBLIC_ROTATOR_STATUSES as readonly string[]).includes(state.status)
    ) {
      return false;
    }
    if (state.startDate && state.startDate > now) return false;
    if (state.endDate && state.endDate < now) return false;
    return true;
  }

  private isHighStreetPublic(definition: RotatorDefinition): boolean {
    return (
      definition.highStreet.status === 'active' &&
      definition.highStreet.isActive === true
    );
  }

  private isWithinWindow(
    startDate: Date | null,
    endDate: Date | null,
    now: Date,
  ): boolean {
    if (startDate && startDate > now) return false;
    if (endDate && endDate < now) return false;
    return true;
  }

  private isContentStatusEligible(status: string): boolean {
    return (
      status === CONTENT_STATUS.APPROVED ||
      status === CONTENT_STATUS.SCHEDULED ||
      status === CONTENT_STATUS.ACTIVE
    );
  }

  private isBusinessEligible(
    business: RotatorItemDefinition['business'],
    now: Date,
  ): boolean {
    if (business.status !== 'active') return false;
    if (business.subscriptionStatus !== 'active') return false;
    if (business.planExpiresAt && business.planExpiresAt < now) return false;
    if (
      business.membershipExpiresAt &&
      business.membershipExpiresAt < now
    ) {
      return false;
    }
    // A missing membership is allowed for legacy/demo businesses; an existing
    // inactive membership is not.
    if (business.membershipActive === false) return false;
    return true;
  }

  // -------------------------------------------------------------------------
  // Mapping
  // -------------------------------------------------------------------------

  private toDefinition(highStreet: HighStreetWithRotator): RotatorDefinition {
    const rotator = highStreet.rotators[0] ?? null;

    return {
      highStreet: {
        id: highStreet.id,
        slug: highStreet.slug,
        name: highStreet.name,
        campaignName: highStreet.campaignName,
        city: highStreet.city,
        borough: highStreet.borough,
        postcode: highStreet.postcode,
        status: highStreet.status,
        isActive: highStreet.isActive,
        scope: highStreet.scope,
      },
      rotator: rotator
        ? {
            id: rotator.id,
            slug: rotator.slug,
            name: rotator.name,
            rotatorType: rotator.rotatorType,
            status: rotator.status,
            strategy: rotator.strategy as RotationStrategy,
            fallbackBehavior: rotator.fallbackBehavior,
            customLink: rotator.customLink,
            pointer: rotator.pointer,
            lastItemId: rotator.lastItemId,
            startDate: rotator.startDate,
            endDate: rotator.endDate,
          }
        : null,
      items: (rotator?.items ?? []).map((item) => {
        const membership = item.business.user?.membership ?? null;
        const configuration = this.parseJson<{
          featureFlags?: { priorityBoost?: boolean };
        }>(membership?.planVariant?.configuration);

        return {
          id: item.id,
          promotionalItemId: item.promotionalItemId,
          businessId: item.businessId,
          position: item.position,
          weight: item.weight,
          priority: item.priority,
          status: item.status,
          startDate: item.startDate,
          endDate: item.endDate,
          scarcityLimit: item.scarcityLimit,
          deliveredCount: item.deliveredCount,
          claimCount: item.claimCount,
          pausedAt: item.pausedAt,
          pauseReason: item.pauseReason,
          content: {
            id: item.promotionalItem.id,
            itemType: item.promotionalItem.itemType,
            title: item.promotionalItem.title,
            shortDescription: item.promotionalItem.shortDescription,
            imageUrl: item.promotionalItem.imageUrl,
            mediaType: item.promotionalItem.mediaType,
            destinationType: item.promotionalItem.destinationType,
            destinationUrl: item.promotionalItem.destinationUrl,
            ctaLabel: item.promotionalItem.ctaLabel,
            ctaType: item.promotionalItem.ctaType,
            status: item.promotionalItem.status,
            startDate: item.promotionalItem.startDate,
            endDate: item.promotionalItem.endDate,
            legacyOfferId: item.promotionalItem.legacyOfferId,
            couponCode: item.promotionalItem.coupon?.code ?? null,
          },
          business: {
            id: item.business.id,
            name: item.business.name,
            logoUrl: item.business.logoUrl,
            status: item.business.status,
            subscriptionStatus: item.business.subscriptionStatus,
            planExpiresAt: item.business.planExpiresAt,
            membershipActive: membership?.isActive ?? true,
            membershipExpiresAt: membership?.expiresAt ?? null,
            priorityBoost:
              configuration?.featureFlags?.priorityBoost === true,
          },
        };
      }),
    };
  }

  private toPublicItem(item: EligibleRotatorItem): PublicRotatorItem {
    const startDate = item.startDate ?? item.content.startDate;
    const endDate = item.endDate ?? item.content.endDate;
    return {
      rotatorItemId: item.id,
      promotionalItemId: item.promotionalItemId,
      offerId: item.content.legacyOfferId,
      businessId: item.businessId,
      businessName: item.business.name,
      businessLogoUrl: item.business.logoUrl,
      itemType: item.content.itemType,
      title: item.content.title,
      description: item.content.shortDescription || item.content.title,
      imageUrl: item.content.imageUrl,
      mediaType: item.content.mediaType,
      destinationType: item.content.destinationType,
      destinationUrl: item.content.destinationUrl,
      ctaLabel: item.content.ctaLabel,
      ctaType: item.content.ctaType,
      isPremium: item.business.priorityBoost,
      startDate: startDate ? startDate.toISOString() : null,
      endDate: endDate ? endDate.toISOString() : null,
    };
  }

  private publicHighStreet(
    definition: RotatorDefinition,
  ): PublicHighStreetExperience['highStreet'] {
    return {
      ...definition.highStreet,
      highStreetId: definition.highStreet.id,
    };
  }

  private publicRotator(
    definition: RotatorDefinition,
  ): PublicHighStreetExperience['rotator'] {
    if (!definition.rotator) return null;
    return {
      id: definition.rotator.id,
      slug: definition.rotator.slug,
      name: definition.rotator.name,
      strategy: definition.rotator.strategy,
      status: definition.rotator.status,
    };
  }

  private findItem(
    definition: RotatorDefinition,
    itemOrOfferId: string,
  ): RotatorItemDefinition | null {
    return (
      definition.items.find(
        (item) =>
          item.id === itemOrOfferId ||
          item.promotionalItemId === itemOrOfferId ||
          item.content.legacyOfferId === itemOrOfferId,
      ) ?? null
    );
  }

  // -------------------------------------------------------------------------
  // Fallbacks
  // -------------------------------------------------------------------------

  private resolveFallback(definition: RotatorDefinition): RotatorFallback {
    const rotator = definition.rotator;
    if (!rotator) return this.defaultFallback();
    if (rotator.fallbackBehavior === 'link' && rotator.customLink) {
      return { type: 'link', url: rotator.customLink };
    }
    if (rotator.fallbackBehavior === 'expired') {
      return { type: 'expired', message: 'This offer has ended.' };
    }
    return this.defaultFallback();
  }

  private defaultFallback(): RotatorFallback {
    return { type: 'default' };
  }

  private emptyExperience(
    fallback: RotatorFallback,
  ): PublicHighStreetExperience {
    const highStreet: PublicHighStreetExperience['highStreet'] = {
      id: 'unknown',
      highStreetId: 'unknown',
      slug: 'unknown',
      name: 'MCOMLINKS',
      campaignName: 'Universal Discovery',
      city: null,
      borough: null,
      postcode: null,
      status: 'active',
      isActive: true,
      scope: 'hyperlocal',
    };
    return {
      highStreet,
      rotator: null,
      items: [],
      fallback,
    };
  }

  private fallbackNext(fallback: RotatorFallback): RotatorNextResult {
    const experience = this.emptyExperience(fallback);
    return {
      highStreet: experience.highStreet,
      rotator: null,
      item: this.buildFallbackItem(fallback),
      totalEligible: 0,
      fallback,
    };
  }

  buildFallbackItem(fallback: RotatorFallback): PublicRotatorItem {
    if (fallback.type === 'link' && fallback.url) {
      return {
        rotatorItemId: 'fallback-link',
        promotionalItemId: 'fallback-link',
        offerId: null,
        businessId: 'mcomlinks',
        businessName: 'MCOMLINKS',
        businessLogoUrl: null,
        itemType: 'ANNOUNCEMENT',
        title: 'Continue to our partner',
        description: 'You are being redirected.',
        imageUrl: null,
        mediaType: 'image',
        destinationType: 'EXTERNAL',
        destinationUrl: fallback.url,
        ctaLabel: 'Continue',
        ctaType: 'redirect',
        isPremium: false,
        startDate: null,
        endDate: null,
      };
    }

    return {
      rotatorItemId: 'fallback-branded',
      promotionalItemId: 'fallback-branded',
      offerId: null,
      businessId: 'mcomlinks',
      businessName: 'MCOMLINKS',
      businessLogoUrl: null,
      itemType: 'ANNOUNCEMENT',
      title:
        fallback.type === 'expired'
          ? 'This offer has ended'
          : '✨ Discover your local high street',
      description:
        fallback.message ??
        'Check back later for new offers from local businesses.',
      imageUrl:
        'https://images.unsplash.com/photo-1556740734-75474a001421?w=600&h=400&fit=crop',
      mediaType: 'image',
      destinationType: 'EXTERNAL',
      destinationUrl: 'https://mcomlinks.com',
      ctaLabel: 'Visit MCOMLINKS',
      ctaType: 'redirect',
      isPremium: true,
      startDate: null,
      endDate: null,
    };
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private trackingMetadata(
    type: string,
    context: RotatorTrackingContext,
  ): string | null {
    const payload: Record<string, unknown> = {};
    if (context.email) payload.email = context.email;
    if (context.phone) payload.phone = context.phone;
    if (context.duration !== undefined) payload.duration = context.duration;
    if (type !== 'QUICK_CLAIM' && Object.keys(payload).length === 0) {
      return null;
    }
    return JSON.stringify(payload);
  }

  private activityDescription(
    type: string,
    definition: RotatorDefinition | null,
    item: RotatorItemDefinition | null,
  ): string {
    if (type === 'QUICK_CLAIM') {
      return `Lead captured for ${item?.content.title ?? 'offer'}`;
    }
    if (type === 'IMPRESSION') {
      return `Rotator impression: ${definition?.highStreet.name ?? 'unknown'}`;
    }
    return `${type} event at ${definition?.highStreet.name ?? 'unknown'}`;
  }

  private parseJson<T>(value?: string | null): T | null {
    if (!value) return null;
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
}
