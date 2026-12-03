import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Snapshot the current production data volume before Phase 0 migration.
 * Save the output alongside the release notes so rollback can be validated.
 */
async function main() {
  const [
    users,
    businessProfiles,
    agents,
    offers,
    activities,
    locations,
    rotatorConfigs,
    plans,
    planVariants,
    memberships,
    seasons,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.businessProfile.count(),
    prisma.user.count({ where: { role: 'AGENT' } }),
    prisma.offer.count(),
    prisma.activity.count(),
    prisma.location.count(),
    prisma.rotatorConfig.count(),
    prisma.plan.count(),
    prisma.planVariant.count(),
    prisma.membership.count(),
    prisma.seasonalRule.count(),
  ]);

  const offersByStatus = await prisma.offer.groupBy({
    by: ['status'],
    _count: { _all: true },
  });

  const activitiesByType = await prisma.activity.groupBy({
    by: ['type'],
    _count: { _all: true },
  });

  console.log('# MCOMLinks Phase 0 baseline');
  console.log(`capturedAt: ${new Date().toISOString()}`);
  console.log(`users: ${users}`);
  console.log(`businessProfiles: ${businessProfiles}`);
  console.log(`agents: ${agents}`);
  console.log(`offers: ${offers}`);
  console.log(`activities: ${activities}`);
  console.log(`locations: ${locations}`);
  console.log(`rotatorConfigs: ${rotatorConfigs}`);
  console.log(`plans: ${plans}`);
  console.log(`planVariants: ${planVariants}`);
  console.log(`memberships: ${memberships}`);
  console.log(`seasons: ${seasons}`);
  console.log('\noffersByStatus:');
  for (const row of offersByStatus) {
    console.log(`  ${row.status}: ${row._count._all}`);
  }
  console.log('\nactivitiesByType:');
  for (const row of activitiesByType) {
    console.log(`  ${row.type}: ${row._count._all}`);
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
