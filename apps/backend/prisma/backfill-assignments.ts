import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Phase 1 backfill: turn the legacy BusinessProfile.agentId relationship into
 * an explicit BusinessAssignment row so workspace scoping uses one source of
 * truth. Safe to run repeatedly.
 */
async function main() {
  const profiles = await prisma.businessProfile.findMany({
    where: { agentId: { not: null } },
    select: { id: true, agentId: true, name: true },
  });

  let created = 0;
  let skipped = 0;

  for (const profile of profiles) {
    const existing = await prisma.businessAssignment.findFirst({
      where: {
        businessId: profile.id,
        userId: profile.agentId!,
        role: 'AGENT',
      },
      select: { id: true },
    });

    if (existing) {
      skipped += 1;
      continue;
    }

    await prisma.businessAssignment.create({
      data: {
        businessId: profile.id,
        userId: profile.agentId!,
        role: 'AGENT',
        isPrimary: true,
        active: true,
      },
    });
    created += 1;
  }

  console.log(
    `Assignment backfill complete: ${created} created, ${skipped} already present, ${profiles.length} legacy links scanned.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
