import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface DataQualityReport {
  offersTotal: number;
  offersWithoutBusinessId: number;
  offersWithUnknownBusinessId: number;
  orphanBusinessNames: Array<{ businessName: string; count: number }>;
  duplicateBusinessNames: Array<{ name: string; count: number }>;
  businessesWithoutOffers: number;
}

/**
 * Read-only Phase 0 data-quality report. Exit code is non-zero when any
 * ownership issue remains, so it can run as a pre-deploy gate.
 */
export async function buildDataQualityReport(
  client: PrismaClient = prisma,
): Promise<DataQualityReport> {
  const offers = await client.offer.findMany({
    select: { id: true, businessId: true, businessName: true },
  });
  const profiles = await client.businessProfile.findMany({
    select: { id: true, name: true },
  });

  const profileIds = new Set(profiles.map((profile) => profile.id));
  const profileNameCounts = new Map<string, number>();
  for (const profile of profiles) {
    profileNameCounts.set(
      profile.name,
      (profileNameCounts.get(profile.name) || 0) + 1,
    );
  }

  const unknownNames = new Map<string, number>();
  let offersWithoutBusinessId = 0;
  let offersWithUnknownBusinessId = 0;

  for (const offer of offers) {
    if (!offer.businessId) {
      offersWithoutBusinessId++;
      if (!profileNameCounts.has(offer.businessName)) {
        unknownNames.set(
          offer.businessName,
          (unknownNames.get(offer.businessName) || 0) + 1,
        );
      }
    } else if (!profileIds.has(offer.businessId)) {
      offersWithUnknownBusinessId++;
    }
  }

  const businessIdsWithOffers = new Set(
    offers
      .map((offer) => offer.businessId)
      .filter((id): id is string => Boolean(id)),
  );

  return {
    offersTotal: offers.length,
    offersWithoutBusinessId,
    offersWithUnknownBusinessId,
    orphanBusinessNames: [...unknownNames.entries()]
      .map(([businessName, count]) => ({ businessName, count }))
      .sort((a, b) => b.count - a.count),
    duplicateBusinessNames: [...profileNameCounts.entries()]
      .filter(([, count]) => count > 1)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    businessesWithoutOffers: profiles.filter(
      (profile) => !businessIdsWithOffers.has(profile.id),
    ).length,
  };
}

async function main() {
  const report = await buildDataQualityReport();

  console.log('MCOMLinks Phase 0 data-quality report');
  console.log('------------------------------------');
  console.log(`Offers total:                    ${report.offersTotal}`);
  console.log(`Offers without businessId:       ${report.offersWithoutBusinessId}`);
  console.log(`Offers with unknown businessId:  ${report.offersWithUnknownBusinessId}`);
  console.log(`Businesses without offers:       ${report.businessesWithoutOffers}`);

  console.log('\nDuplicate business profile names:');
  if (report.duplicateBusinessNames.length === 0) {
    console.log('  none');
  } else {
    for (const duplicate of report.duplicateBusinessNames) {
      console.log(`  - "${duplicate.name}" x${duplicate.count}`);
    }
  }

  console.log('\nOrphan business names on unlinked offers:');
  if (report.orphanBusinessNames.length === 0) {
    console.log('  none');
  } else {
    for (const orphan of report.orphanBusinessNames) {
      console.log(`  - "${orphan.businessName}" x${orphan.count}`);
    }
  }

  const hasIssues =
    report.offersWithoutBusinessId > 0 ||
    report.offersWithUnknownBusinessId > 0 ||
    report.orphanBusinessNames.length > 0 ||
    report.duplicateBusinessNames.length > 0;

  if (hasIssues) {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
