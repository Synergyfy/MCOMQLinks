import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Phase 0 backfill: attach every offer to a business ID where the legacy
 * business name maps to exactly one profile. Ambiguous names are left null and
 * reported so they can be fixed manually.
 */
async function main() {
  const offers = await prisma.offer.findMany({
    where: { businessId: null },
    select: { id: true, businessName: true, headline: true },
  });

  const profiles = await prisma.businessProfile.findMany({
    select: { id: true, name: true },
  });

  const byName = new Map<string, Array<{ id: string; name: string }>>();
  for (const profile of profiles) {
    const list = byName.get(profile.name) || [];
    list.push(profile);
    byName.set(profile.name, list);
  }

  let linked = 0;
  const ambiguous: typeof offers = [];
  const orphaned: typeof offers = [];

  for (const offer of offers) {
    const matches = byName.get(offer.businessName) || [];
    if (matches.length === 1) {
      await prisma.offer.update({
        where: { id: offer.id },
        data: { businessId: matches[0].id },
      });
      linked++;
    } else if (matches.length > 1) {
      ambiguous.push(offer);
    } else {
      orphaned.push(offer);
    }
  }

  console.log('Offer → business backfill complete');
  console.log(`  linked:    ${linked}`);
  console.log(`  ambiguous: ${ambiguous.length}`);
  console.log(`  orphaned:  ${orphaned.length}`);

  if (ambiguous.length) {
    console.log('\nAmbiguous names (multiple profiles share the name):');
    for (const offer of ambiguous) {
      console.log(`  - ${offer.id}: "${offer.businessName}"`);
    }
  }
  if (orphaned.length) {
    console.log('\nOrphaned names (no matching profile):');
    for (const offer of orphaned) {
      console.log(`  - ${offer.id}: "${offer.businessName}"`);
    }
  }

  if (ambiguous.length || orphaned.length) {
    console.log(
      '\nRun `pnpm --filter backend db:report-data-quality` for the full report.',
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
