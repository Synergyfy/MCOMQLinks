import {
  BadRequestException,
  Injectable,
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
  ItemTrackingContext,
  RecordTrackingInput,
} from './tracking.types';

type DbClient = Prisma.TransactionClient | PrismaService;

export interface RecordTrackingResult {
  id: string;
  trackingEventId: string | null;
  campaignId: string | null;
  eventType: TrackingEventType;
}

const PII_KEYS = new Set([
  'email',
  'phone',
  'name',
  'firstName',
  'lastName',
  'address',
]);

@Injectable()
export class TrackingService {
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

    if (input.eventKey) {
      const existing = await db.trackingEvent.findUnique({
        where: { eventKey: input.eventKey },
        select: { id: true, campaignId: true },
      });
      if (existing) {
        return {
          id: existing.id,
          trackingEventId: existing.id,
          campaignId: existing.campaignId,
          eventType,
        };
      }
    }

    try {
      const tracking = await db.trackingEvent.create({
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
          campaignId: input.campaignId ?? null,
          groupId: input.groupId ?? null,
          qrCodeId: input.qrCodeId ?? null,
          dynamicLinkId: input.dynamicLinkId ?? null,
          destinationUrl: input.destinationUrl ?? null,
          device: input.device ?? null,
          userAgentHash: input.userAgentHash ?? null,
          ipHash: input.ipHash ?? null,
          consentState: input.consentState ?? CONSENT_STATE.UNKNOWN,
          consentVersion: input.consentVersion ?? null,
          metadata,
        },
        select: { id: true, campaignId: true },
      });

      return {
        id: tracking.id,
        trackingEventId: tracking.id,
        campaignId: tracking.campaignId,
        eventType,
      };
    } catch (error) {
      if (
        input.eventKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await db.trackingEvent.findUnique({
          where: { eventKey: input.eventKey },
          select: { id: true, campaignId: true },
        });
        if (existing) {
          return {
            id: existing.id,
            trackingEventId: existing.id,
            campaignId: existing.campaignId,
            eventType,
          };
        }
      }
      throw error;
    }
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
        campaign: {
          select: { id: true, businessId: true },
        },
        rotator: {
          select: {
            id: true,
            highStreetId: true,
            groupId: true,
          },
        },
      },
    });

    if (!item) return null;

    return {
      itemId: item.id,
      businessId: item.businessId ?? item.campaign?.businessId ?? null,
      highStreetId: item.rotator?.highStreetId ?? null,
      rotatorId: item.rotatorId,
      rotatorItemId: item.id,
      campaignId: item.campaignId,
      groupId: item.rotator?.groupId ?? null,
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

    if (input.campaignId) {
      const campaign = await this.prisma.campaign.findUnique({
        where: { id: input.campaignId },
        select: { id: true, businessId: true },
      });
      if (campaign) {
        base.businessId = base.businessId ?? campaign.businessId ?? null;
        base.campaignId = campaign.id;
      } else {
        base.campaignId = null;
      }
    }

    return this.record(base);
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
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createHash } = require('crypto') as typeof import('crypto');
    const salt = process.env.TRACKING_HASH_SALT || 'mcomlinks-local-salt';
    return createHash('sha256').update(`${salt}:${value}`).digest('hex');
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
