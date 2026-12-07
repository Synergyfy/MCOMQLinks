/**
 * Phase 2 backfill: ensure every HighStreet has a HIGH_STREET rotator and that
 * approved promotional items from linked businesses are available as rotator
 * items. Idempotent.
 *
 * Usage:
 *   pnpm --filter backend db:backfill-phase2
 */
import { PrismaClient } from '@prisma/client';

let db: PrismaClient = new PrismaClient();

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

export interface Report {
  highStreets: number;
  rotatorsCreated: number;
  rotatorsReused: number;
  itemsCreated: number;
  itemsSkipped: number;
}

export async function runPhase2Backfill(
  client: PrismaClient = db,
  options: { quiet?: boolean } = {},
) {
  db = client;
  const log = options.quiet ? () => undefined : console.log;
  const report: Report = {
    highStreets: 0,
    rotatorsCreated: 0,
    rotatorsReused: 0,
    itemsCreated: 0,
    itemsSkipped: 0,
  };

  const highStreets = await db.highStreet.findMany({
    select: { id: true, slug: true, name: true, status: true, isActive: true },
  });

  for (const street of highStreets) {
    report.highStreets += 1;
    let rotator = await db.rotator.findFirst({
      where: { highStreetId: street.id, rotatorType: 'HIGH_STREET' },
      orderBy: { createdAt: 'desc' },
    });

    if (!rotator) {
      rotator = await db.rotator.create({
        data: {
          slug: await uniqueRotatorSlug(`${street.slug}-rotator`),
          name: `${street.name} Rotator`,
          highStreetId: street.id,
          rotatorType: 'HIGH_STREET',
          status:
            street.isActive && street.status === 'active' ? 'active' : 'draft',
          strategy: 'sequential',
          activatedAt:
            street.isActive && street.status === 'active' ? new Date() : null,
        },
      });
      report.rotatorsCreated += 1;
    } else {
      report.rotatorsReused += 1;
    }

    const businesses = await db.businessProfile.findMany({
      where: { highStreetId: street.id },
      select: { id: true },
    });
    const businessIds = businesses.map((business) => business.id);
    if (businessIds.length === 0) continue;

    const items = await db.promotionalItem.findMany({
      where: {
        businessId: { in: businessIds },
        archivedAt: null,
        status: { in: ['approved', 'scheduled', 'active'] },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, businessId: true, startDate: true, endDate: true },
    });

    let position = (
      await db.rotatorItem.aggregate({
        where: { rotatorId: rotator.id },
        _max: { position: true },
      })
    )._max.position ?? -1;

    for (const item of items) {
      const existing = await db.rotatorItem.findUnique({
        where: {
          rotatorId_promotionalItemId: {
            rotatorId: rotator.id,
            promotionalItemId: item.id,
          },
        },
        select: { id: true },
      });
      if (existing) {
        report.itemsSkipped += 1;
        continue;
      }
      position += 1;
      await db.rotatorItem.create({
        data: {
          rotatorId: rotator.id,
          promotionalItemId: item.id,
          businessId: item.businessId,
          position,
          weight: 1,
          priority: 0,
          status: 'included',
          startDate: item.startDate,
          endDate: item.endDate,
        },
      });
      report.itemsCreated += 1;
    }
  }

  log(
    `Phase 2 backfill: ${report.highStreets} High Streets, ` +
      `${report.rotatorsCreated} rotators created, ${report.rotatorsReused} reused, ` +
      `${report.itemsCreated} items created, ${report.itemsSkipped} skipped.`,
  );
  return report;
}

if (require.main === module) {
  runPhase2Backfill(new PrismaClient())
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.$disconnect();
    });
}
