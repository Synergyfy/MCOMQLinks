import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FEATURES } from '../config/feature-flags';
import {
  CONSENT_STATE,
  LEGACY_TRACKING_EVENT_TYPE,
  TRACKING_EVENT_TYPE,
  TRACKING_EVENT_TYPES,
  type TrackingEventType,
} from '../common/domain.constants';
import { verifyAttribution } from '../common/signed-attribution';
import type {
  CreateLeadInput,
  ItemTrackingContext,
  RecordTrackingInput,
} from './tracking.types';

type DbClient = Prisma.TransactionClient | PrismaService;

export interface RecordTrackingResult {
  id: string;
  trackingEventId: string | null;
  activityId: string | null;
  eventType: TrackingEventType;
  offerId: string | null;
}

const PII_KEYS = new Set([
  'email',
  'phone',
  'name',
  'firstName',
  'lastName',
  'address',
]);

const ACTIVITY_PROJECTION: Partial<Record<TrackingEventType, string | null>> = {
  [TRACKING_EVENT_TYPE.QR_SCAN]: null,
  [TRACKING_EVENT_TYPE.IMPRESSION]: 'IMPRESSION',
  [TRACKING_EVENT_TYPE.OFFER_VIEW]: 'VIEW',
  [TRACKING_EVENT_TYPE.CLICK]: 'CLICK',
  [TRACKING_EVENT_TYPE.LEAD]: 'CLAIM',
  [TRACKING_EVENT_TYPE.REDEMPTION]: 'REDEMPTION',
  [TRACKING_EVENT_TYPE.CONVERSION]: null,
  [TRACKING_EVENT_TYPE.CALL_CLICK]: 'CALL_CLICK',
  [TRACKING_EVENT_TYPE.DIRECTIONS]: 'DIRECTIONS',
  [TRACKING_EVENT_TYPE.SAVE]: 'SAVE',
  [TRACKING_EVENT_TYPE.ENGAGEMENT]: 'ENGAGEMENT',
};

@Injectable()
export class TrackingService {
  private readonly logger = new Logger(TrackingService.name);

  constructor(private readonly prisma: PrismaService) {}

  normalizeType(raw: string): TrackingEventType {
    const upper = (raw || '').toUpperCase();
    if (TRACKING_EVENT_TYPES.includes(upper as TrackingEventType)) {
      return upper as TrackingEventType;
    }
    const mapped = LEGACY_TRACKING_EVENT_TYPE[upper];
    if (mapped) return mapped;
    throw new BadRequestException(`Unsupported tracking event: ${raw}`);
  }

  async record(
    input: RecordTrackingInput,
    tx?: Prisma.TransactionClient,
  ): Promise<RecordTrackingResult> {
    if (tx) return this.recordInternal(tx, input);
    return this.prisma.$transaction((client) =>
      this.recordInternal(client, input),
    );
  }

  private async recordInternal(
    db: DbClient,
    input: RecordTrackingInput,
  ): Promise<RecordTrackingResult> {
    const eventType = this.normalizeType(input.eventType);
    const occurredAt = input.occurredAt ?? new Date();
    const metadata = this.serializeMetadata(input.metadata);

    let tracking: { id: string } | null = null;

    if (FEATURES.trackingEvents || input.legacyActivityId) {
      if (input.eventKey) {
        const existing = await db.trackingEvent.findUnique({
          where: { eventKey: input.eventKey },
          select: { id: true },
        });
        if (existing) {
          return {
            id: existing.id,
            trackingEventId: existing.id,
            activityId: null,
            eventType,
            offerId: input.offerId ?? null,
          };
        }
      }

      try {
        tracking = await db.trackingEvent.create({
          data: {
            eventKey: input.eventKey ?? null,
            eventType,
            occurredAt,
            sessionId: input.sessionId ?? null,
            customerId: input.customerId ?? null,
            businessId: input.businessId ?? null,
            highStreetId: input.highStreetId ?? null,
            rotatorId: input.rotatorId ?? null,
            rotatorItemId: input.rotatorItemId ?? null,
            promotionalItemId: input.promotionalItemId ?? null,
            offerId: input.offerId ?? null,
            campaignId: input.campaignId ?? null,
            groupId: input.groupId ?? null,
            brandId: input.brandId ?? null,
            qrCodeId: input.qrCodeId ?? null,
            dynamicLinkId: input.dynamicLinkId ?? null,
            destinationUrl: input.destinationUrl ?? null,
            device: input.device ?? null,
            userAgentHash: input.userAgentHash ?? null,
            ipHash: input.ipHash ?? null,
            consentState: input.consentState ?? CONSENT_STATE.UNKNOWN,
            consentVersion: input.consentVersion ?? null,
            metadata,
            legacyActivityId: input.legacyActivityId ?? null,
          },
          select: { id: true },
        });
      } catch (error) {
        if (
          input.eventKey &&
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          const existing = await db.trackingEvent.findUnique({
            where: { eventKey: input.eventKey },
            select: { id: true },
          });
          if (existing) {
            return {
              id: existing.id,
              trackingEventId: existing.id,
              activityId: null,
              eventType,
              offerId: input.offerId ?? null,
            };
          }
        }
        throw error;
      }
    }

    const activityType =
      input.activityType !== undefined
        ? input.activityType
        : this.projectionType(eventType, input.metadata);

    let activity: { id: string } | null = null;
    if (activityType) {
      activity = await db.activity.create({
        data: {
          type: activityType,
          description:
            input.activityDescription ??
            this.defaultDescription(eventType, activityType),
          offerId: input.offerId ?? null,
          businessId: input.businessId ?? null,
          highStreetId: input.highStreetId ?? null,
          rotatorId: input.rotatorId ?? null,
          rotatorItemId: input.rotatorItemId ?? null,
          promotionalItemId: input.promotionalItemId ?? null,
          groupId: input.groupId ?? null,
          campaignId: input.campaignId ?? null,
          brandId: input.brandId ?? null,
          qrCodeId: input.qrCodeId ?? null,
          dynamicLinkId: input.dynamicLinkId ?? null,
          destinationUrl: input.destinationUrl ?? null,
          sessionId: input.sessionId ?? null,
          visitorId: input.visitorId ?? 'Anonymous',
          device: input.device ?? 'Unknown',
          interestScore:
            input.interestScore ??
            (eventType === TRACKING_EVENT_TYPE.IMPRESSION ||
            eventType === TRACKING_EVENT_TYPE.OFFER_VIEW
              ? 'low'
              : 'high'),
          metadata,
        },
        select: { id: true },
      });
    }

    return {
      id: tracking?.id ?? activity?.id ?? '',
      trackingEventId: tracking?.id ?? null,
      activityId: activity?.id ?? null,
      eventType,
      offerId: input.offerId ?? null,
    };
  }

  /**
   * Resolves the authoritative context for a rotator item. Public callers must
   * never be allowed to supply ownership IDs directly.
   */
  async resolveItemContext(
    itemId: string,
    db: DbClient = this.prisma,
  ): Promise<ItemTrackingContext | null> {
    const item = await db.rotatorItem.findUnique({
      where: { id: itemId },
      include: {
        promotionalItem: {
          select: {
            id: true,
            businessId: true,
            brandId: true,
            legacyOfferId: true,
          },
        },
        rotator: {
          select: {
            id: true,
            highStreetId: true,
            groupId: true,
            brandId: true,
            campaignId: true,
          },
        },
        campaign: { select: { id: true } },
      },
    });

    if (!item) return null;

    return {
      itemId: item.id,
      businessId:
        item.businessId ??
        item.promotionalItem?.businessId ??
        null,
      highStreetId: item.rotator?.highStreetId ?? null,
      rotatorId: item.rotatorId,
      rotatorItemId: item.id,
      promotionalItemId: item.promotionalItemId,
      offerId: item.promotionalItem?.legacyOfferId ?? null,
      campaignId: item.campaignId ?? item.rotator?.campaignId ?? null,
      groupId: item.rotator?.groupId ?? null,
      brandId: item.brandId ?? item.promotionalItem?.brandId ?? null,
    };
  }

  async recordItemEvent(
    itemId: string,
    input: Omit<RecordTrackingInput, keyof ItemTrackingContext | 'eventType'> & {
      eventType: string;
      attributionToken?: string | null;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<RecordTrackingResult> {
    const context = await this.resolveItemContext(itemId, tx ?? this.prisma);
    if (!context) {
      throw new BadRequestException('Rotator item not found');
    }
    return this.record(
      {
        ...context,
        ...input,
        eventType: this.normalizeType(input.eventType),
        ...this.attributionContext(input.attributionToken),
      },
      tx,
    );
  }

  /**
   * Resolves the optional authenticated customer for a public event. The
   * customer ID is never accepted from the client; it is derived from a
   * validated JWT and only returned when analytics consent is granted.
   */
  async resolveConsentedCustomerId(
    userId?: string | null,
  ): Promise<string | null> {
    if (!userId || !FEATURES.customerAccounts) return null;
    const profile = await this.prisma.customerProfile.findUnique({
      where: { userId },
      select: { id: true, status: true, analyticsOptIn: true },
    });
    if (!profile || profile.status !== 'active' || !profile.analyticsOptIn) {
      return null;
    }
    return profile.id;
  }

  async recordPublicEvent(
    input: Omit<RecordTrackingInput, 'eventType'> & {
      eventType: string;
      attributionToken?: string | null;
      customerUserId?: string | null;
    },
  ): Promise<RecordTrackingResult> {
    const attribution = this.attributionContext(input.attributionToken);
    const customerId = await this.resolveConsentedCustomerId(
      input.customerUserId,
    );
    const base = {
      ...input,
      eventType: this.normalizeType(input.eventType),
      customerId,
      sessionId: input.sessionId ?? attribution.sessionId ?? null,
      qrCodeId: attribution.qrCodeId,
      dynamicLinkId: attribution.dynamicLinkId,
    };

    if (input.rotatorItemId) {
      return this.recordItemEvent(input.rotatorItemId, base);
    }

    if (input.offerId) {
      const offer = await this.prisma.offer.findUnique({
        where: { id: input.offerId },
        select: { id: true, businessId: true },
      });
      if (offer) {
        base.businessId = base.businessId ?? offer.businessId ?? null;
        base.offerId = offer.id;
      } else {
        const item = await this.prisma.promotionalItem.findUnique({
          where: { id: input.offerId },
          select: {
            id: true,
            businessId: true,
            brandId: true,
            legacyOfferId: true,
          },
        });
        if (item) {
          base.businessId = base.businessId ?? item.businessId ?? null;
          base.brandId = base.brandId ?? item.brandId ?? null;
          base.promotionalItemId = base.promotionalItemId ?? item.id;
          base.offerId = item.legacyOfferId ?? null;
        } else {
          // A client-supplied ID that is neither an Offer nor a PromotionalItem
          // must not be written as a foreign key or trusted as ownership.
          base.offerId = null;
        }
      }
    }

    return this.record(base);
  }

  async createLead(
    input: CreateLeadInput,
    tx?: Prisma.TransactionClient,
  ): Promise<{ leadId: string; trackingEventId: string | null }> {
    if (input.consentState !== CONSENT_STATE.GRANTED) {
      throw new BadRequestException(
        'Explicit consent is required to capture a lead',
      );
    }

    const run = async (db: Prisma.TransactionClient) => {
      let context: ItemTrackingContext | null = null;
      if (input.rotatorItemId) {
        context = await this.resolveItemContext(input.rotatorItemId, db);
        if (!context) {
          throw new BadRequestException('Rotator item not found');
        }
      }

      const offer = input.offerId
        ? await db.offer.findUnique({
            where: { id: input.offerId },
            select: { id: true, businessId: true },
          })
        : null;
      const standaloneItem =
        !offer && input.offerId
          ? await db.promotionalItem.findUnique({
              where: { id: input.offerId },
              select: {
                id: true,
                businessId: true,
                brandId: true,
                legacyOfferId: true,
              },
            })
          : null;

      const attribution = this.attributionContext(input.attributionToken);
      const event = await this.record(
        {
          eventType: TRACKING_EVENT_TYPE.LEAD,
          sessionId: input.sessionId ?? attribution.sessionId ?? null,
          customerId: input.customerId ?? null,
          businessId:
            context?.businessId ??
            offer?.businessId ??
            standaloneItem?.businessId ??
            input.businessId ??
            null,
          highStreetId: context?.highStreetId ?? null,
          rotatorId: context?.rotatorId ?? null,
          rotatorItemId: context?.rotatorItemId ?? null,
          promotionalItemId:
            context?.promotionalItemId ?? standaloneItem?.id ?? null,
          offerId:
            context?.offerId ??
            offer?.id ??
            standaloneItem?.legacyOfferId ??
            null,
          campaignId: context?.campaignId ?? input.campaignId ?? null,
          groupId: context?.groupId ?? null,
          brandId:
            context?.brandId ?? standaloneItem?.brandId ?? null,
          qrCodeId:
            attribution.qrCodeId ?? context?.qrCodeId ?? input.qrCodeId ?? null,
          dynamicLinkId:
            attribution.dynamicLinkId ?? context?.dynamicLinkId ?? null,
          device: input.device ?? null,
          consentState: CONSENT_STATE.GRANTED,
          consentVersion: input.consentVersion ?? null,
          metadata: {
            source: input.source ?? 'CLAIM',
            ...(input.metadata ?? {}),
          },
          activityType:
            (input.source ?? 'CLAIM') === 'QUICK_CLAIM'
              ? 'QUICK_CLAIM'
              : 'CLAIM',
          activityDescription: 'Lead captured for offer',
          interestScore: 'high',
        },
        db,
      );

      const lead = await db.lead.create({
        data: {
          businessId:
            context?.businessId ??
            offer?.businessId ??
            standaloneItem?.businessId ??
            input.businessId ??
            null,
          promotionalItemId:
            context?.promotionalItemId ?? standaloneItem?.id ?? null,
          offerId:
            context?.offerId ??
            offer?.id ??
            standaloneItem?.legacyOfferId ??
            null,
          campaignId: context?.campaignId ?? input.campaignId ?? null,
          qrCodeId: attribution.qrCodeId ?? input.qrCodeId ?? null,
          trackingEventId: event.trackingEventId,
          customerId: input.customerId ?? null,
          name: input.name ?? null,
          email: input.email ?? null,
          phone: input.phone ?? null,
          consentState: CONSENT_STATE.GRANTED,
          consentVersion: input.consentVersion ?? null,
          source: input.source ?? 'CLAIM',
          metadata: this.serializeMetadata(input.metadata),
        },
        select: { id: true },
      });

      return { leadId: lead.id, trackingEventId: event.trackingEventId };
    };

    if (tx) return run(tx);
    return this.prisma.$transaction(run);
  }

  attributionContext(token?: string | null): {
    qrCodeId: string | null;
    dynamicLinkId: string | null;
    sessionId: string | null;
  } {
    const payload = verifyAttribution(token);
    return {
      qrCodeId: payload?.qrCodeId ?? null,
      dynamicLinkId: payload?.dynamicLinkId ?? null,
      sessionId: payload?.sessionId ?? null,
    };
  }

  hashValue(value?: string | null): string | null {
    if (!value) return null;
    // Avoid importing crypto in every caller; signed-attribution already uses
    // it, but hashing belongs here so the salt policy stays in one place.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createHash } = require('crypto') as typeof import('crypto');
    const salt = process.env.TRACKING_HASH_SALT || 'mcomlinks-local-salt';
    return createHash('sha256').update(`${salt}:${value}`).digest('hex');
  }

  private projectionType(
    eventType: TrackingEventType,
    metadata?: Record<string, unknown> | null,
  ): string | null {
    if (eventType === TRACKING_EVENT_TYPE.CLICK) {
      return metadata?.action === 'redirect' ? 'REDIRECT' : 'CLICK';
    }
    if (eventType === TRACKING_EVENT_TYPE.LEAD) {
      return metadata?.source === 'QUICK_CLAIM' ? 'QUICK_CLAIM' : 'CLAIM';
    }
    return ACTIVITY_PROJECTION[eventType] ?? null;
  }

  private defaultDescription(
    eventType: TrackingEventType,
    activityType: string,
  ): string {
    if (activityType === 'IMPRESSION') return 'Rotator impression';
    if (activityType === 'QUICK_CLAIM') return 'Lead captured for offer';
    return `${eventType} event`;
  }

  private serializeMetadata(
    metadata?: Record<string, unknown> | null,
  ): string | null {
    if (!metadata) return null;
    const safe: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(metadata)) {
      if (PII_KEYS.has(key)) continue;
      if (value === undefined) continue;
      safe[key] = value;
    }
    return Object.keys(safe).length ? JSON.stringify(safe) : null;
  }
}
