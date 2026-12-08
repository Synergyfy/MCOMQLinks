import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Removes legacy local users that belonged to the removed Agent / Account
 * Manager workspace. Those identities now live in 247GBS Affiliates.
 *
 * Dry-run by default. Pass --apply to delete.
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const roles = ['AGENT', 'ACCOUNT_MANAGER', 'CONSULTANT', 'PARTNER'];

  const users = await prisma.user.findMany({
    where: { role: { in: roles } },
    select: {
      id: true,
      email: true,
      role: true,
      businessProfile: { select: { id: true } },
    },
  });

  const deletable = users.filter((user) => !user.businessProfile);
  const protectedUsers = users.filter((user) => user.businessProfile);

  console.log(`Found ${users.length} legacy non-business user(s).`);
  console.log(`  deletable: ${deletable.length}`);
  console.log(`  protected (owns a business profile): ${protectedUsers.length}`);

  for (const user of deletable) {
    console.log(`  - ${user.email} (${user.role})`);
  }
  for (const user of protectedUsers) {
    console.log(
      `  ! ${user.email} (${user.role}) owns a business profile and was not deleted`,
    );
  }

  if (!apply) {
    console.log('\nDry run only. Re-run with --apply to delete the listed users.');
    return;
  }

  if (deletable.length > 0) {
    await prisma.user.deleteMany({
      where: { id: { in: deletable.map((user) => user.id) } },
    });
  }

  console.log(`\nDeleted ${deletable.length} legacy non-business user(s).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
