import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Phase 5 backfill.
 *
 * - Creates CustomerProfile rows for any pre-existing CUSTOMER users.
 * - Converts legacy flat SupportMessage rows into one SupportThread per business.
 *
 * It deliberately does not infer customer identity from lead emails or other
 * PII. Historical anonymous activity stays anonymous.
 */
export async function runPhase5Backfill() {
  let customersCreated = 0;
  let customersSkipped = 0;
  let threadsCreated = 0;
  let messagesAttached = 0;

  const customerUsers = await prisma.user.findMany({
    where: { role: 'CUSTOMER' },
    include: { customerProfile: true, businessProfile: { select: { id: true } } },
  });

  for (const user of customerUsers) {
    if (user.customerProfile) {
      customersSkipped++;
      continue;
    }
    await prisma.customerProfile.create({
      data: {
        userId: user.id,
        chsCustomerId: user.mcomUserId ?? null,
        displayName: user.name ?? user.email.split('@')[0],
      },
    });
    customersCreated++;
    if (user.businessProfile) {
      console.warn(
        `Customer ${user.email} also has a BusinessProfile (${user.businessProfile.id}); review manually.`,
      );
    }
  }

  const legacyMessages = await prisma.supportMessage.findMany({
    where: { threadId: null, userId: { not: null } },
    orderBy: { createdAt: 'asc' },
  });

  const byBusiness = new Map<string, typeof legacyMessages>();
  for (const message of legacyMessages) {
    const user = await prisma.user.findUnique({
      where: { id: message.userId! },
      select: { businessProfile: { select: { id: true } } },
    });
    const businessId = user?.businessProfile?.id;
    if (!businessId) continue;
    const rows = byBusiness.get(businessId) ?? [];
    rows.push(message);
    byBusiness.set(businessId, rows);
  }

  for (const [businessId, messages] of byBusiness.entries()) {
    const thread = await prisma.supportThread.create({
      data: {
        businessId,
        subject: 'Legacy support conversation',
        status: 'resolved',
        lastMessageAt: messages[messages.length - 1].createdAt,
        resolvedAt: messages[messages.length - 1].createdAt,
      },
    });
    threadsCreated++;

    for (const message of messages) {
      await prisma.supportMessage.update({
        where: { id: message.id },
        data: {
          threadId: thread.id,
          authorRole: message.sender === 'user' ? 'business' : 'support',
        },
      });
      messagesAttached++;
    }
  }

  console.log(
    `Phase 5 backfill complete: customersCreated=${customersCreated}, customersSkipped=${customersSkipped}, threadsCreated=${threadsCreated}, messagesAttached=${messagesAttached}`,
  );
}

if (require.main === module) {
  runPhase5Backfill()
    .catch((error) => {
      console.error('Phase 5 backfill failed:', error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
