import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'crypto';
import {
  DYNAMIC_LINK_STATUS,
  QR_STATUS,
  TRACKING_EVENT_TYPE,
  type TrackingEventType,
} from '../src/common/domain.constants';

const prisma = new PrismaClient();

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function publicCode(): string {
  const bytes = randomBytes(12);
  let code = '';
  for (let i = 0; i < 12; i += 1) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

async function uniquePublicCode(): Promise<string> {
  for (let i = 0; i < 12; i += 1) {
    const code = publicCode();
    const existing = await prisma.qRCode.findUnique({
      where: { publicCode: code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  throw new Error('Could not allocate a QR public code');
}

interface EnsureQrInput {
  sourceKey: string;
  label: string;
  destinationType: string;
  targetId: string;
  path: string;
  status?: string;
}

async function ensureQr(input: EnsureQrInput) {
  const existing = await prisma.qRCode.findUnique({
    where: { sourceKey: input.sourceKey },
    include: { currentDynamicLink: true },
  });
  if (existing) return existing;

  const code = await uniquePublicCode();
  const columns =
    input.destinationType === 'HIGH_STREET'
      ? { highStreetId: input.targetId }
      : input.destinationType === 'GROUP'
        ? { groupId: input.targetId }
        : input.destinationType === 'BUSINESS_CAMPAIGN'
          ? { campaignId: input.targetId }
          : input.destinationType === 'BRAND_CAMPAIGN'
            ? { brandId: input.targetId }
            : { promotionalItemId: input.targetId };

  return prisma.$transaction(async (tx) => {
    const qr = await tx.qRCode.create({
      data: {
        publicCode: code,
        sourceKey: input.sourceKey,
        label: input.label,
        destinationType: input.destinationType,
        ...columns,
        status: input.status ?? QR_STATUS.ACTIVE,
        activatedAt: new Date(),
      },
    });
    const link = await tx.dynamicLink.create({
      data: {
        qrCodeId: qr.id,
        version: 1,
        targetType: input.destinationType,
        targetId: input.targetId,
        destinationPath: input.path,
        status: DYNAMIC_LINK_STATUS.ACTIVE,
      },
    });
    return tx.qRCode.update({
      where: { id: qr.id },
      data: { currentDynamicLinkId: link.id },
      include: { currentDynamicLink: true },
    });
  });
}

const EVENT_MAP: Record<string, TrackingEventType> = {
  SCAN: TRACKING_EVENT_TYPE.IMPRESSION,
  IMPRESSION: TRACKING_EVENT_TYPE.IMPRESSION,
  CLAIM: TRACKING_EVENT_TYPE.LEAD,
  QUICK_CLAIM: TRACKING_EVENT_TYPE.LEAD,
  VIEW: TRACKING_EVENT_TYPE.OFFER_VIEW,
  CLICK: TRACKING_EVENT_TYPE.CLICK,
  REDIRECT: TRACKING_EVENT_TYPE.CLICK,
  REDEMPTION: TRACKING_EVENT_TYPE.REDEMPTION,
  CALL_CLICK: TRACKING_EVENT_TYPE.CALL_CLICK,
  DIRECTIONS: TRACKING_EVENT_TYPE.DIRECTIONS,
  SAVE: TRACKING_EVENT_TYPE.SAVE,
  ENGAGEMENT: TRACKING_EVENT_TYPE.ENGAGEMENT,
};

function sanitizeMetadata(value: string | null): string | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    const safe: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (['email', 'phone', 'name', 'address'].includes(key)) continue;
      safe[key] = entry;
    }
    return Object.keys(safe).length ? JSON.stringify(safe) : null;
  } catch {
    return null;
  }
}

export async function runPhase4Backfill(
  client: PrismaClient = prisma,
  options: { quiet?: boolean } = {},
) {
  const log = options.quiet ? () => undefined : console.log;
  let qrCreated = 0;

  const highStreets = await client.highStreet.findMany({
    where: { status: 'active' },
    select: { id: true, slug: true, name: true },
  });
  for (const street of highStreets) {
    await ensureQr({
      sourceKey: `high-street:${street.id}`,
      label: `${street.name} High Street`,
      destinationType: 'HIGH_STREET',
      targetId: street.id,
      path: `/h/${street.slug}`,
    });
    qrCreated += 1;
  }

  const groups = await client.group.findMany({
    where: { status: 'active' },
    select: { id: true, slug: true, name: true },
  });
  for (const group of groups) {
    await ensureQr({
      sourceKey: `group:${group.id}`,
      label: `${group.name} Group`,
      destinationType: 'GROUP',
      targetId: group.id,
      path: `/g/${group.slug}`,
    });
    qrCreated += 1;
  }

  const businessCampaigns = await client.campaign.findMany({
    where: { campaignType: 'BUSINESS', status: 'active' },
    select: { id: true, slug: true, name: true },
  });
  for (const campaign of businessCampaigns) {
    await ensureQr({
      sourceKey: `business-campaign:${campaign.id}`,
      label: campaign.name,
      destinationType: 'BUSINESS_CAMPAIGN',
      targetId: campaign.id,
      path: `/c/${campaign.slug}`,
    });
    qrCreated += 1;
  }

  const brands = await client.brand.findMany({
    where: {
      status: 'active',
      campaigns: { some: { campaignType: 'BRAND', status: 'active' } },
    },
    select: { id: true, slug: true, name: true },
  });
  for (const brand of brands) {
    await ensureQr({
      sourceKey: `brand:${brand.id}`,
      label: `${brand.name} Brand Campaign`,
      destinationType: 'BRAND_CAMPAIGN',
      targetId: brand.id,
      path: `/b/${brand.slug}`,
    });
    qrCreated += 1;
  }

  // Import Activity into the canonical tracking table, preserving legacy rows.
  const activities = await client.activity.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      type: true,
      createdAt: true,
      sessionId: true,
      businessId: true,
      highStreetId: true,
      rotatorId: true,
      rotatorItemId: true,
      promotionalItemId: true,
      offerId: true,
      campaignId: true,
      groupId: true,
      brandId: true,
      metadata: true,
      device: true,
      visitorId: true,
    },
  });

  let eventsCreated = 0;
  const chunkSize = 500;
  for (let i = 0; i < activities.length; i += chunkSize) {
    const chunk = activities.slice(i, i + chunkSize);
    const existing = await client.trackingEvent.findMany({
      where: { legacyActivityId: { in: chunk.map((row) => row.id) } },
      select: { legacyActivityId: true },
    });
    const existingIds = new Set(
      existing.map((row) => row.legacyActivityId).filter(Boolean),
    );
    const rows = chunk
      .filter((row) => !existingIds.has(row.id))
      .map((row) => ({
        eventType: EVENT_MAP[row.type] ?? TRACKING_EVENT_TYPE.ENGAGEMENT,
        occurredAt: row.createdAt,
        sessionId: row.sessionId,
        businessId: row.businessId,
        highStreetId: row.highStreetId,
        rotatorId: row.rotatorId,
        rotatorItemId: row.rotatorItemId,
        promotionalItemId: row.promotionalItemId,
        offerId: row.offerId,
        campaignId: row.campaignId,
        groupId: row.groupId,
        brandId: row.brandId,
        device: row.device,
        consentState: 'unknown',
        metadata: sanitizeMetadata(row.metadata),
        legacyActivityId: row.id,
      }));
    if (rows.length) {
      await client.trackingEvent.createMany({ data: rows });
      eventsCreated += rows.length;
    }
  }

  log(
    `Phase 4 backfill: ${qrCreated} QR contexts ensured, ${eventsCreated} Activity rows imported.`,
  );

  return { qrCreated, eventsCreated };
}

if (require.main === module) {
  runPhase4Backfill(prisma)
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
