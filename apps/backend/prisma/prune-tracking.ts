import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function retentionCutoff(months: number): Date {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  return cutoff;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const cutoff = retentionCutoff(24);

  const [events, leads] = await Promise.all([
    prisma.trackingEvent.count({ where: { occurredAt: { lt: cutoff } } }),
    prisma.lead.count({ where: { createdAt: { lt: cutoff } } }),
  ]);

  console.log(
    `Retention cutoff ${cutoff.toISOString()}: ${events} tracking events, ${leads} leads older than 24 months.`,
  );

  if (!apply) {
    console.log('Dry run only. Re-run with --apply to delete.');
    return;
  }

  const [deletedEvents, deletedLeads] = await Promise.all([
    prisma.trackingEvent.deleteMany({ where: { occurredAt: { lt: cutoff } } }),
    prisma.lead.deleteMany({ where: { createdAt: { lt: cutoff } } }),
  ]);

  console.log(
    `Deleted ${deletedEvents.count} tracking events and ${deletedLeads.count} leads.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
