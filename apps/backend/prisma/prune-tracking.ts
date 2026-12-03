import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function monthsArg(): number {
  const arg = process.argv.find((value) => value.startsWith('--months='));
  const raw = arg ? arg.split('=')[1] : process.env.RETENTION_MONTHS;
  const months = Number(raw ?? 24);
  return Number.isFinite(months) && months > 0 ? months : 24;
}

function retentionCutoff(months: number): Date {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  return cutoff;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const months = monthsArg();
  const cutoff = retentionCutoff(months);

  const [
    events,
    leads,
    conversions,
    redemptions,
    activities,
    customerConsents,
  ] = await Promise.all([
    prisma.trackingEvent.count({ where: { occurredAt: { lt: cutoff } } }),
    prisma.lead.count({ where: { createdAt: { lt: cutoff } } }),
    prisma.conversion.count({ where: { occurredAt: { lt: cutoff } } }),
    prisma.couponRedemption.count({ where: { redeemedAt: { lt: cutoff } } }),
    prisma.activity.count({ where: { createdAt: { lt: cutoff } } }),
    prisma.customerConsent.count({ where: { createdAt: { lt: cutoff } } }),
  ]);

  console.log(
    `Retention cutoff ${cutoff.toISOString()} (${months} months): ` +
      `${events} tracking events, ${leads} leads, ${conversions} conversions, ` +
      `${redemptions} coupon redemptions, ${activities} legacy activities, ` +
      `${customerConsents} consent records.`,
  );

  if (!apply) {
    console.log('Dry run only. Re-run with --apply to delete.');
    return;
  }

  const [deletedEvents, deletedLeads, deletedConversions, deletedRedemptions, deletedActivities, deletedConsents] =
    await Promise.all([
      prisma.trackingEvent.deleteMany({ where: { occurredAt: { lt: cutoff } } }),
      prisma.lead.deleteMany({ where: { createdAt: { lt: cutoff } } }),
      prisma.conversion.deleteMany({ where: { occurredAt: { lt: cutoff } } }),
      prisma.couponRedemption.deleteMany({
        where: { redeemedAt: { lt: cutoff } },
      }),
      prisma.activity.deleteMany({ where: { createdAt: { lt: cutoff } } }),
      prisma.customerConsent.deleteMany({
        where: { createdAt: { lt: cutoff } },
      }),
    ]);

  console.log(
    `Deleted ${deletedEvents.count} tracking events, ${deletedLeads.count} leads, ` +
      `${deletedConversions.count} conversions, ${deletedRedemptions.count} coupon redemptions, ` +
      `${deletedActivities.count} legacy activities, ${deletedConsents.count} consent records. ` +
      'Audit logs are retained separately for 7 years.',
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
