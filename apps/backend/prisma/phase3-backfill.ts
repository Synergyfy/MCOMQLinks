import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Phase 3 is additive: existing production data has no groups, campaigns or
 * brands. This command validates the invariants after the migration, reports
 * anything that needs an Admin decision, and never rewrites business data.
 *
 * It is safe to run repeatedly and supports `--dry-run` for parity with the
 * Phase 2 backfill command.
 */
async function main() {
  const dryRun = process.argv.includes("--dry-run");

  const [
    groups,
    memberships,
    brands,
    campaigns,
    participants,
    targets,
    requestItems,
  ] = await Promise.all([
    prisma.group.count(),
    prisma.groupMembership.count(),
    prisma.brand.count(),
    prisma.campaign.count(),
    prisma.campaignParticipant.count(),
    prisma.campaignTarget.count(),
    prisma.campaignRequestItem.count(),
  ]);

  const [
    ownerlessItems,
    ownerlessRotatorItems,
    badCampaignOwners,
    duplicateActiveGroupCampaigns,
    duplicateActiveBrandCampaigns,
    unconvertedApprovedRequests,
  ] = await Promise.all([
    prisma.promotionalItem.count({
      where: {
        OR: [
          { businessId: null, brandId: null },
          { businessId: { not: null }, brandId: { not: null } },
        ],
      },
    }),
    prisma.rotatorItem.count({
      where: {
        OR: [
          { businessId: null, brandId: null },
          { businessId: { not: null }, brandId: { not: null } },
        ],
      },
    }),
    prisma.campaign.count({
      where: {
        OR: [
          {
            campaignType: "GROUP",
            OR: [{ groupId: null }, { businessId: { not: null } }, { brandId: { not: null } }],
          },
          {
            campaignType: "BUSINESS",
            OR: [{ businessId: null }, { groupId: { not: null } }, { brandId: { not: null } }],
          },
          {
            campaignType: "BRAND",
            OR: [{ brandId: null }, { groupId: { not: null } }, { businessId: { not: null } }],
          },
        ],
      },
    }),
    prisma.$queryRaw<Array<{ groupId: string; count: bigint }>>`
      SELECT "groupId", COUNT(*)::bigint AS "count"
      FROM "Campaign"
      WHERE "campaignType" = 'GROUP'
        AND "status" IN ('active', 'scheduled')
        AND "groupId" IS NOT NULL
      GROUP BY "groupId"
      HAVING COUNT(*) > 1
    `,
    prisma.$queryRaw<Array<{ brandId: string; count: bigint }>>`
      SELECT "brandId", COUNT(*)::bigint AS "count"
      FROM "Campaign"
      WHERE "campaignType" = 'BRAND'
        AND "status" IN ('active', 'scheduled')
        AND "brandId" IS NOT NULL
      GROUP BY "brandId"
      HAVING COUNT(*) > 1
    `,
    prisma.campaignRequest.count({
      where: {
        status: "approved",
        campaignId: null,
        convertedAt: null,
      },
    }),
  ]);

  const report = {
    dryRun,
    counts: {
      groups,
      memberships,
      brands,
      campaigns,
      participants,
      targets,
      requestItems,
    },
    integrity: {
      ownerlessItems,
      ownerlessRotatorItems,
      badCampaignOwners,
      duplicateActiveGroupCampaigns:
        duplicateActiveGroupCampaigns.length,
      duplicateActiveBrandCampaigns:
        duplicateActiveBrandCampaigns.length,
    },
    pendingAdminActions: {
      approvedRequestsAwaitingConfiguration:
        unconvertedApprovedRequests,
    },
  };

  console.log(JSON.stringify(report, null, 2));

  if (
    ownerlessItems ||
    ownerlessRotatorItems ||
    badCampaignOwners ||
    duplicateActiveGroupCampaigns.length ||
    duplicateActiveBrandCampaigns.length
  ) {
    process.exitCode = 2;
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
