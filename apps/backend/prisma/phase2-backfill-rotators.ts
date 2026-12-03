/**
 * Phase 2 backfill: Location/RotatorConfig -> HighStreet/Rotator/RotatorItem.
 *
 * Idempotent. It never overwrites admin edits on a subsequent run:
 * - an existing rotator is reused by `legacyConfigId` (or by high street/type)
 * - an existing RotatorItem is left untouched
 * - an existing PromotionalItem is reused by `legacyOfferId`
 *
 * Usage:
 *   pnpm --filter backend db:backfill-phase2
 *   pnpm --filter backend db:backfill-phase2 -- --dry-run
 */
import { PrismaClient } from '@prisma/client';
import { LegacyOfferProjectionService } from '../src/common/legacy-offer-projection.service';
import type { PrismaService } from '../src/prisma/prisma.service';

let db: PrismaClient = new PrismaClient();
let dryRun = false;

interface SequenceConfig {
  sequence: string[];
  weights: Record<string, number>;
  scarcityLimits: Record<string, number>;
}

export interface Report {
  locations: number;
  rotatorsCreated: number;
  rotatorsReused: number;
  itemsCreated: number;
  itemsSkipped: number;
  promotionalItemsCreated: number;
  businessesLinked: number;
  skipped: string[];
  projectedOffers: number;
}

function parseSequence(
  offerSequence: string | null,
  weights: string | null,
  scarcityLimits: string | null,
): SequenceConfig {
  const sequence = parseJson<string[]>(offerSequence, []);
  return {
    sequence: Array.isArray(sequence) ? sequence.filter(Boolean) : [],
    weights: parseJson<Record<string, number>>(weights, {}),
    scarcityLimits: parseJson<Record<string, number>>(
      scarcityLimits,
      {},
    ),
  };
}

function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
  return slug || 'high-street';
}

async function uniqueRotatorSlug(base: string): Promise<string> {
  const slug = slugify(base);
  let candidate = slug;
  let suffix = 2;
  while (
    await db.rotator.findUnique({
      where: { slug: candidate },
      select: { id: true },
    })
  ) {
    candidate = `${slug}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

async function ensureRotator(
  location: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
    status: string;
  },
  config: {
    id: string;
    type: string;
    fallbackBehavior: string;
    customLink: string | null;
    pointer: number;
  } | null,
  report: Report,
) {
  if (config) {
    const existing = await db.rotator.findUnique({
      where: { legacyConfigId: config.id },
    });
    if (existing) {
      report.rotatorsReused += 1;
      return existing;
    }
  }

  const existing = await db.rotator.findFirst({
    where: {
      highStreetId: location.id,
      rotatorType: 'HIGH_STREET',
    },
    orderBy: { createdAt: 'desc' },
  });
  if (existing) {
    report.rotatorsReused += 1;
    if (config && !existing.legacyConfigId && !dryRun) {
      await db.rotator.update({
        where: { id: existing.id },
        data: { legacyConfigId: config.id },
      });
    }
    return existing;
  }

  const shouldBeActive = location.isActive && location.status === 'active';
  if (dryRun) {
    report.rotatorsCreated += 1;
    return {
      id: `dry-${location.id}`,
      slug: '',
      name: '',
      highStreetId: location.id,
      rotatorType: 'HIGH_STREET',
      legacyConfigId: config?.id ?? null,
      status: shouldBeActive ? 'active' : 'draft',
      strategy: config?.type ?? 'sequential',
      configuration: '{}',
      fallbackBehavior: config?.fallbackBehavior ?? 'default',
      customLink: config?.customLink ?? null,
      pointer: config?.pointer ?? 0,
      lastItemId: null,
      startDate: null,
      endDate: null,
      createdById: null,
      activatedById: null,
      activatedAt: null,
      pausedAt: null,
      pauseReason: null,
      closedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  const rotator = await db.rotator.create({
    data: {
      slug: await uniqueRotatorSlug(`${location.slug}-rotator`),
      name: `${location.name} Rotator`,
      highStreetId: location.id,
      rotatorType: 'HIGH_STREET',
      legacyConfigId: config?.id ?? null,
      status: shouldBeActive ? 'active' : 'draft',
      strategy: config?.type ?? 'sequential',
      fallbackBehavior: config?.fallbackBehavior ?? 'default',
      customLink: config?.customLink ?? null,
      pointer: config?.pointer ?? 0,
      activatedAt: shouldBeActive ? new Date() : null,
    },
  });
  report.rotatorsCreated += 1;
  return rotator;
}

async function ensurePromotionalItem(
  offer: {
    id: string;
    businessId: string | null;
    businessName: string;
    headline: string;
    description: string;
    imageUrl: string;
    mediaType: string;
    ctaLabel: string;
    ctaType: string;
    leadDestination: string;
    redemptionCode: string | null;
    redemptionInstructions: string | null;
    status: string;
    startDate: Date;
    endDate: Date;
    createdAt: Date;
  },
  businessId: string,
  report: Report,
) {
  const existing = await db.promotionalItem.findUnique({
    where: { legacyOfferId: offer.id },
  });
  if (existing) return existing;

  if (dryRun) {
    report.promotionalItemsCreated += 1;
    return { id: `dry-item-${offer.id}`, legacyOfferId: offer.id };
  }

  const status =
    offer.status === 'approved'
      ? 'approved'
      : offer.status === 'expired'
        ? 'expired'
        : 'draft';

  const item = await db.promotionalItem.create({
    data: {
      businessId,
      itemType: offer.redemptionCode ? 'COUPON' : 'OFFER',
      title: offer.headline,
      shortDescription: offer.description,
      imageUrl: offer.imageUrl,
      mediaType: offer.mediaType,
      destinationType:
        offer.ctaType === 'redirect' ? 'EXTERNAL' : 'INTERNAL',
      destinationUrl: offer.leadDestination || null,
      ctaLabel: offer.ctaLabel,
      ctaType: offer.ctaType,
      legacyOfferId: offer.id,
      status,
      startDate: offer.startDate,
      endDate: offer.endDate,
      submittedAt: offer.createdAt,
      approvedAt: status === 'approved' ? offer.createdAt : null,
      offerDetail: {
        create: {
          redemptionInstructions: offer.redemptionInstructions,
        },
      },
      ...(offer.redemptionCode
        ? {
            coupon: {
              create: {
                code: offer.redemptionCode,
                terms: null,
              },
            },
          }
        : {}),
    },
  });
  report.promotionalItemsCreated += 1;
  return item;
}

export async function runPhase2Backfill(
  client: PrismaClient,
  options: { dryRun?: boolean; quiet?: boolean } = {},
): Promise<Report> {
  db = client;
  dryRun = options.dryRun ?? false;
  const report: Report = {
    locations: 0,
    rotatorsCreated: 0,
    rotatorsReused: 0,
    itemsCreated: 0,
    itemsSkipped: 0,
    promotionalItemsCreated: 0,
    businessesLinked: 0,
    skipped: [],
    projectedOffers: 0,
  };

  const locations = await db.highStreet.findMany({
    include: { rotatorConfig: true },
    orderBy: { createdAt: 'asc' },
  });

  for (const location of locations) {
    report.locations += 1;
    const config = location.rotatorConfig;
    const rotator = await ensureRotator(location, config, report);
    const sequence = parseSequence(
      config?.offerSequence ?? null,
      config?.weights ?? null,
      config?.scarcityLimits ?? null,
    );

    let position =
      (
        await db.rotatorItem.aggregate({
          where: { rotatorId: rotator.id },
          _max: { position: true },
        })
      )._max.position ?? -1;
    position += 1;

    for (const offerId of sequence.sequence) {
      const offer = await db.offer.findUnique({ where: { id: offerId } });
      if (!offer) {
        report.skipped.push(
          `location ${location.slug}: offer ${offerId} not found`,
        );
        continue;
      }

      const business = offer.businessId
        ? await db.businessProfile.findUnique({
            where: { id: offer.businessId },
          })
        : await db.businessProfile.findFirst({
            where: {
              name: { equals: offer.businessName, mode: 'insensitive' },
            },
          });

      if (!business) {
        report.skipped.push(
          `location ${location.slug}: no business for offer ${offerId} (${offer.businessName})`,
        );
        continue;
      }

      if (business.highStreetId && business.highStreetId !== location.id) {
        report.skipped.push(
          `location ${location.slug}: business ${business.name} belongs to another High Street`,
        );
        continue;
      }

      if (!business.highStreetId && !dryRun) {
        await db.businessProfile.update({
          where: { id: business.id },
          data: { highStreetId: location.id },
        });
        report.businessesLinked += 1;
      }

      const item = await ensurePromotionalItem(offer, business.id, report);

      const existingItem = await db.rotatorItem.findUnique({
        where: {
          rotatorId_promotionalItemId: {
            rotatorId: rotator.id,
            promotionalItemId: item.id,
          },
        },
      });
      if (existingItem) {
        report.itemsSkipped += 1;
        continue;
      }

      if (!dryRun && rotator.id.startsWith('dry-') === false) {
        await db.rotatorItem.create({
          data: {
            rotatorId: rotator.id,
            promotionalItemId: item.id,
            businessId: business.id,
            position,
            weight: Math.max(1, Number(sequence.weights[offerId] || 1)),
            priority: offer.isPremium ? 10 : 0,
            status: 'included',
            startDate: offer.startDate,
            endDate: offer.endDate,
            scarcityLimit:
              Number(sequence.scarcityLimits[offerId]) > 0
                ? Number(sequence.scarcityLimits[offerId])
                : null,
          },
        });
      }
      report.itemsCreated += 1;
      position += 1;
    }

    // An active rotator with no items would violate the activation guard.
    // Downgrade only migration-created rotators; admin state is never touched.
    if (!dryRun && !rotator.id.startsWith('dry-') && rotator.legacyConfigId) {
      const itemCount = await db.rotatorItem.count({
        where: { rotatorId: rotator.id },
      });
      if (itemCount === 0 && rotator.status === 'active') {
        await db.rotator.update({
          where: { id: rotator.id },
          data: { status: 'draft', activatedAt: null },
        });
      }
    }
  }

  // The customer storefront still uses the legacy Offer claim/redeem pages.
  // Project every approved/live PromotionalItem that is not yet linked.
  if (!dryRun) {
    const projection = new LegacyOfferProjectionService(
      db as unknown as PrismaService,
    );
    const result = await projection.projectApproved(5000);
    report.projectedOffers = result.projected;
  }

  if (!options.quiet) {
    console.log(JSON.stringify({ dryRun, ...report }, null, 2));
  }
  return report;
}

async function main() {
  const client = new PrismaClient();
  try {
    await runPhase2Backfill(client, {
      dryRun: process.argv.includes('--dry-run'),
    });
  } finally {
    await client.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
