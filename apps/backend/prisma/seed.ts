import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth/password.util';

const prisma = new PrismaClient();

const IMAGES = {
  boutique:
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200&h=800&fit=crop',
  fashion:
    'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1200&h=800&fit=crop',
  tech: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=1200&h=800&fit=crop',
  coffee:
    'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&h=800&fit=crop',
};

async function clearData() {
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.supportMessage.deleteMany();
  await prisma.supportThread.deleteMany();
  await prisma.customerConsent.deleteMany();
  await prisma.customerBusinessFollow.deleteMany();
  await prisma.customerGroupFollow.deleteMany();
  await prisma.customerProfile.deleteMany();
  await prisma.conversion.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.trackingEvent.deleteMany();
  await prisma.dynamicLink.deleteMany();
  await prisma.qRCode.deleteMany();
  await prisma.approval.deleteMany();
  await prisma.campaignCollectionItem.deleteMany();
  await prisma.campaignInstructionStep.deleteMany();
  await prisma.rotatorItem.deleteMany();
  await prisma.rotator.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.groupMembership.deleteMany();
  await prisma.group.deleteMany();
  await prisma.highStreet.deleteMany();
  await prisma.businessProfile.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.membershipPayment.deleteMany();
  await prisma.user.deleteMany({
    where: {
      email: {
        notIn: ['admin@mcomlinks.com', 'admin@centralhubsolution.com'],
      },
    },
  });
}

async function seedPlans() {
  const standard = await prisma.planTierLevel.upsert({
    where: { name: 'STANDARD' },
    update: { sortOrder: 1, durationDays: 90 },
    create: { name: 'STANDARD', sortOrder: 1, durationDays: 90, isCalendarYear: false },
  });
  await prisma.planTierLevel.upsert({
    where: { name: 'PRO' },
    update: { sortOrder: 2, durationDays: 180 },
    create: { name: 'PRO', sortOrder: 2, durationDays: 180, isCalendarYear: false },
  });
  await prisma.planTierLevel.upsert({
    where: { name: 'PRO_PLUS' },
    update: { sortOrder: 3, durationDays: null, isCalendarYear: true },
    create: { name: 'PRO_PLUS', sortOrder: 3, durationDays: null, isCalendarYear: true },
  });

  const configuration = JSON.stringify({
    quotas: {
      maxHighStreetCampaigns: 5,
      maxIndependentCampaigns: 3,
      maxGroupCampaigns: 1,
      maxImagesPerCampaign: 5,
      highStreetPriority: 5,
    },
    featureFlags: {},
  });

  const plan = await prisma.plan.upsert({
    where: { slug: 'hyper-local' },
    update: {
      name: 'Hyper-local',
      isFree: false,
      isActive: true,
      isDefault: true,
      configuration,
      monthlyPrice: 49,
    },
    create: {
      name: 'Hyper-local',
      slug: 'hyper-local',
      description: 'Get your business into the local High Street QLink.',
      tagline: 'Start showing your campaigns locally',
      bestFor: 'Independent local businesses',
      isFree: false,
      isActive: true,
      isDefault: true,
      type: 'STANDARD',
      monthlyPrice: 49,
      quarterlyPrice: 99,
      annualPrice: 179,
      features: JSON.stringify([
        'High Street campaign placement',
        'Independent collection page',
        'QR code and link tracking',
      ]),
      configuration,
    },
  });

  let variant = await prisma.planVariant.findFirst({
    where: { planId: plan.id, tierLevelId: standard.id },
  });
  if (!variant) {
    variant = await prisma.planVariant.create({
      data: {
        planId: plan.id,
        tierLevelId: standard.id,
        isActive: true,
        features: JSON.stringify(['High Street placement', 'Performance analytics']),
        limitations: JSON.stringify([]),
        configuration,
      },
    });
  }

  const price = await prisma.planPrice.findFirst({
    where: { planVariantId: variant.id, isActive: true },
  });
  if (!price) {
    await prisma.planPrice.create({
      data: {
        planVariantId: variant.id,
        currency: 'GBP',
        amount: 49,
        isActive: true,
        effectiveFrom: new Date(),
      },
    });
  }

  return { plan, variant };
}

async function main() {
  console.log('Seeding MCOM Links...');
  const password = await hashPassword('password123');

  const admin = await prisma.user.upsert({
    where: { email: 'admin@mcomlinks.com' },
    update: { password, name: 'Demo Admin', role: 'ADMIN' },
    create: {
      email: 'admin@mcomlinks.com',
      password,
      name: 'Demo Admin',
      role: 'ADMIN',
    },
  });

  const centralAdminPassword = await hashPassword('AdminPass2026!');
  await prisma.user.upsert({
    where: { email: 'admin@centralhubsolution.com' },
    update: {
      password: centralAdminPassword,
      name: 'Central Hub Admin',
      role: 'ADMIN',
    },
    create: {
      email: 'admin@centralhubsolution.com',
      password: centralAdminPassword,
      name: 'Central Hub Admin',
      role: 'ADMIN',
    },
  });

  await clearData();
  const { plan, variant } = await seedPlans();

  const highStreet = await prisma.highStreet.create({
    data: {
      slug: 'peckham-high-street',
      name: 'Peckham High Street',
      campaignName: 'Discover Peckham',
      address: 'Rye Lane',
      city: 'London',
      borough: 'Southwark',
      postcode: 'SE15 4ST',
      status: 'active',
      isActive: true,
    },
  });

  const rotator = await prisma.rotator.create({
    data: {
      slug: 'peckham-high-street-rotator',
      name: 'Peckham High Street QLink',
      rotatorType: 'HIGH_STREET',
      highStreetId: highStreet.id,
      status: 'active',
      strategy: 'split',
      activatedAt: new Date(),
      activatedById: admin.id,
    },
  });

  const businessSeeds = [
    {
      key: 'bella',
      name: "Bella's Boutique",
      email: 'bella@mcomlinks.com',
      owner: 'Bella Danes',
      description: 'Independent womenswear and accessories on Rye Lane.',
      logo: IMAGES.boutique,
    },
    {
      key: 'fashion',
      name: 'Fashion Hub',
      email: 'fashion@mcomlinks.com',
      owner: 'Amara Cole',
      description: 'Contemporary fashion and seasonal edits.',
      logo: IMAGES.fashion,
    },
    {
      key: 'tech',
      name: 'Tech World',
      email: 'tech@mcomlinks.com',
      owner: 'Dev Patel',
      description: 'Local electronics, repairs and accessories.',
      logo: IMAGES.tech,
    },
  ];

  const businesses: Record<string, any> = {};
  for (const row of businessSeeds) {
    const user = await prisma.user.create({
      data: {
        email: row.email,
        password,
        name: row.owner,
        role: 'BUSINESS',
      },
    });
    const business = await prisma.businessProfile.create({
      data: {
        userId: user.id,
        name: row.name,
        description: row.description,
        logoUrl: row.logo,
        contactEmail: row.email,
        contactPhone: '+44 20 7946 0000',
        ownerName: row.owner,
        address: '12 Rye Lane',
        city: 'London',
        borough: 'Southwark',
        postcode: 'SE15 4ST',
        highStreetId: highStreet.id,
        plan: 'Hyper-local',
        subscriptionStatus: 'active',
        status: 'active',
        activePlanId: plan.id,
        planExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
    });
    await prisma.membership.create({
      data: {
        userId: user.id,
        planVariantId: variant.id,
        isActive: true,
        startDate: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
    });
    businesses[row.key] = business;
  }

  const now = new Date();
  const inSixMonths = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);

  const productCampaign = await prisma.campaign.create({
    data: {
      slug: 'bella-leather-tote',
      name: 'Bella leather tote',
      campaignType: 'BUSINESS',
      contentType: 'PRODUCT',
      placement: 'HIGH_STREET',
      businessId: businesses.bella.id,
      highStreetId: highStreet.id,
      status: 'active',
      title: 'Handmade leather tote',
      shortDescription: 'Full-grain leather, hand-finished in Peckham.',
      imageUrl: IMAGES.boutique,
      destinationType: 'EXTERNAL',
      destinationUrl: 'https://example.com/bella/leather-tote',
      ctaLabel: 'Shop the tote',
      ctaType: 'redirect',
      category: 'Bags',
      price: 89,
      startDate: now,
      endDate: inSixMonths,
      approvedById: admin.id,
      approvedAt: now,
      activatedById: admin.id,
      activatedAt: now,
      createdById: admin.id,
    },
  });

  const couponCampaign = await prisma.campaign.create({
    data: {
      slug: 'bella-xmas-coupon',
      name: 'Bella Christmas coupon',
      campaignType: 'BUSINESS',
      contentType: 'COUPON',
      placement: 'HIGH_STREET',
      businessId: businesses.bella.id,
      highStreetId: highStreet.id,
      status: 'active',
      title: '20% off your Christmas shop',
      shortDescription: 'Use the code online or show it in store.',
      imageUrl: IMAGES.boutique,
      destinationType: 'EXTERNAL',
      destinationUrl: 'https://example.com/bella/christmas',
      ctaLabel: 'Use the coupon',
      ctaType: 'redirect',
      externalCouponCode: 'XMAS2026',
      offerType: 'DISCOUNT',
      price: 20,
      terms: 'One use per customer. Minimum spend £40.',
      validityNotes: 'Valid until 31 December 2026.',
      startDate: now,
      endDate: inSixMonths,
      approvedById: admin.id,
      approvedAt: now,
      activatedById: admin.id,
      activatedAt: now,
      createdById: admin.id,
      steps: {
        create: [
          {
            position: 0,
            title: 'Copy the code',
            body: 'Tap Copy on the coupon code above.',
          },
          {
            position: 1,
            title: 'Open Bella’s shop',
            body: 'Press the CTA to open the Bella’s Boutique checkout.',
          },
          {
            position: 2,
            title: 'Paste at checkout',
            body: 'Enter XMAS2026 in the discount code box and apply.',
          },
        ],
      },
    },
  });

  const pendingOffer = await prisma.campaign.create({
    data: {
      slug: 'fashion-winter-edit',
      name: 'Fashion Hub winter edit',
      campaignType: 'BUSINESS',
      contentType: 'OFFER',
      placement: 'HIGH_STREET',
      businessId: businesses.fashion.id,
      highStreetId: highStreet.id,
      status: 'pending',
      title: 'Winter edit — 15% off',
      shortDescription: 'A curated winter capsule at 15% off this week.',
      imageUrl: IMAGES.fashion,
      destinationType: 'EXTERNAL',
      destinationUrl: 'https://example.com/fashion/winter',
      ctaLabel: 'Shop the edit',
      ctaType: 'redirect',
      offerType: 'DISCOUNT',
      terms: 'Selected lines only.',
      startDate: now,
      endDate: inSixMonths,
      createdById: admin.id,
      steps: {
        create: [
          {
            position: 0,
            title: 'Open the winter edit',
            body: 'Press the CTA to open Fashion Hub’s winter collection.',
          },
          {
            position: 1,
            title: 'Look for the winter badge',
            body: 'The 15% discount is applied to items marked Winter Edit.',
          },
        ],
      },
    },
  });

  const pendingService = await prisma.campaign.create({
    data: {
      slug: 'tech-free-diagnostic',
      name: 'Tech World free diagnostic',
      campaignType: 'BUSINESS',
      contentType: 'SERVICE',
      placement: 'HIGH_STREET',
      businessId: businesses.tech.id,
      highStreetId: highStreet.id,
      status: 'pending',
      title: 'Free laptop diagnostic',
      shortDescription: 'Book a free 30-minute diagnostic with any repair.',
      imageUrl: IMAGES.tech,
      destinationType: 'EXTERNAL',
      destinationUrl: 'https://example.com/tech/diagnostic',
      ctaLabel: 'Book a diagnostic',
      ctaType: 'redirect',
      category: 'Repairs',
      duration: '30 minutes',
      price: 0,
      startDate: now,
      endDate: inSixMonths,
      createdById: admin.id,
    },
  });

  const collection = await prisma.campaign.create({
    data: {
      slug: 'bella-favourites',
      name: 'Bella’s favourites',
      campaignType: 'BUSINESS',
      contentType: 'COLLECTION',
      placement: 'INDEPENDENT',
      businessId: businesses.bella.id,
      status: 'active',
      title: 'Bella’s favourites',
      shortDescription: 'A hand-picked collection of Bella’s current campaigns.',
      imageUrl: IMAGES.boutique,
      destinationType: 'INTERNAL',
      ctaLabel: 'Explore',
      ctaType: 'redirect',
      startDate: now,
      endDate: inSixMonths,
      approvedById: admin.id,
      approvedAt: now,
      activatedById: admin.id,
      activatedAt: now,
      createdById: admin.id,
      collectionItems: {
        create: [
          { includedCampaignId: productCampaign.id, position: 0 },
          { includedCampaignId: couponCampaign.id, position: 1 },
        ],
      },
    },
  });

  const publicCode = 'BELLAXMAS01';
  const qr = await prisma.qRCode.create({
    data: {
      publicCode,
      label: 'Bella’s favourites',
      destinationType: 'INDEPENDENT_CAMPAIGN',
      campaignId: collection.id,
      assignedBusinessId: businesses.bella.id,
      status: 'active',
      createdById: admin.id,
      activatedById: admin.id,
      activatedAt: now,
    },
  });
  const link = await prisma.dynamicLink.create({
    data: {
      qrCodeId: qr.id,
      version: 1,
      targetType: 'INDEPENDENT_CAMPAIGN',
      targetId: collection.id,
      destinationPath: `/i/${collection.slug}`,
      status: 'active',
      createdById: admin.id,
    },
  });
  await prisma.qRCode.update({
    where: { id: qr.id },
    data: { currentDynamicLinkId: link.id },
  });

  const highStreetQr = await prisma.qRCode.create({
    data: {
      publicCode: 'PECKHAM2026',
      label: 'Peckham High Street',
      destinationType: 'HIGH_STREET',
      highStreetId: highStreet.id,
      status: 'active',
      createdById: admin.id,
      activatedById: admin.id,
      activatedAt: now,
    },
  });
  const highStreetLink = await prisma.dynamicLink.create({
    data: {
      qrCodeId: highStreetQr.id,
      version: 1,
      targetType: 'HIGH_STREET',
      targetId: highStreet.id,
      destinationPath: `/h/${highStreet.slug}`,
      status: 'active',
      createdById: admin.id,
    },
  });
  await prisma.qRCode.update({
    where: { id: highStreetQr.id },
    data: { currentDynamicLinkId: highStreetLink.id },
  });

  await prisma.rotatorItem.createMany({
    data: [
      {
        rotatorId: rotator.id,
        campaignId: productCampaign.id,
        businessId: businesses.bella.id,
        position: 0,
        status: 'included',
        startDate: now,
        endDate: inSixMonths,
        createdById: admin.id,
      },
      {
        rotatorId: rotator.id,
        campaignId: couponCampaign.id,
        businessId: businesses.bella.id,
        position: 1,
        status: 'included',
        startDate: now,
        endDate: inSixMonths,
        createdById: admin.id,
      },
    ],
  });

  await prisma.approval.createMany({
    data: [
      {
        entityType: 'CAMPAIGN',
        entityId: productCampaign.id,
        status: 'approved',
        reviewerId: admin.id,
        decidedAt: now,
      },
      {
        entityType: 'CAMPAIGN',
        entityId: couponCampaign.id,
        status: 'approved',
        reviewerId: admin.id,
        decidedAt: now,
      },
      {
        entityType: 'CAMPAIGN',
        entityId: collection.id,
        status: 'approved',
        reviewerId: admin.id,
        decidedAt: now,
      },
      {
        entityType: 'CAMPAIGN',
        entityId: pendingOffer.id,
        status: 'pending',
      },
      {
        entityType: 'CAMPAIGN',
        entityId: pendingService.id,
        status: 'pending',
      },
    ],
  });

  await prisma.trackingEvent.createMany({
    data: [
      {
        eventType: 'IMPRESSION',
        businessId: businesses.bella.id,
        highStreetId: highStreet.id,
        rotatorId: rotator.id,
        campaignId: productCampaign.id,
        sessionId: 'seed-session-1',
        consentState: 'unknown',
      },
      {
        eventType: 'CAMPAIGN_VIEW',
        businessId: businesses.bella.id,
        highStreetId: highStreet.id,
        rotatorId: rotator.id,
        campaignId: productCampaign.id,
        sessionId: 'seed-session-1',
        consentState: 'unknown',
      },
      {
        eventType: 'CLICK',
        businessId: businesses.bella.id,
        highStreetId: highStreet.id,
        rotatorId: rotator.id,
        campaignId: productCampaign.id,
        sessionId: 'seed-session-1',
        destinationUrl: productCampaign.destinationUrl,
        consentState: 'unknown',
      },
      {
        eventType: 'QR_SCAN',
        businessId: businesses.bella.id,
        campaignId: collection.id,
        qrCodeId: qr.id,
        sessionId: 'seed-session-2',
        consentState: 'unknown',
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: (await prisma.businessProfile.findUnique({
          where: { id: businesses.bella.id },
          select: { userId: true },
        }))!.userId,
        type: 'campaign',
        title: 'Campaign approved',
        body: '"Bella Christmas coupon" is now active.',
        link: '/dashboard/campaigns',
      },
      {
        userId: admin.id,
        type: 'workflow',
        title: 'Campaign awaiting approval',
        body: '"Fashion Hub winter edit" is waiting for review.',
        link: '/admin/campaigns?status=pending',
      },
    ],
  });

  const customerUser = await prisma.user.create({
    data: {
      email: 'customer@mcomlinks.com',
      password,
      name: 'Demo Customer',
      role: 'CUSTOMER',
    },
  });
  const customer = await prisma.customerProfile.create({
    data: {
      userId: customerUser.id,
      displayName: 'Demo Customer',
      status: 'active',
      analyticsOptIn: true,
      accountOptIn: true,
    },
  });
  await prisma.customerBusinessFollow.create({
    data: { customerId: customer.id, businessId: businesses.bella.id },
  });

  await prisma.promoBanner.upsert({
    where: { id: 'promo-settings' },
    update: {},
    create: {
      id: 'promo-settings',
      bannerText: 'Get your High Street campaign live this week.',
      ctaText: 'Create a campaign',
      ctaLink: '/dashboard/campaigns',
      isActive: true,
    },
  });

  await prisma.globalConfig.upsert({
    where: { id: 'global-settings' },
    update: {},
    create: {
      id: 'global-settings',
      headerText: 'Supporting Local Business',
      footerText: 'Powered by MCOMLinks',
    },
  });

  await prisma.seasonalRule.create({
    data: {
      name: 'Christmas 2026',
      startDate: new Date('2026-11-15T00:00:00.000Z'),
      endDate: new Date('2026-12-31T23:59:59.000Z'),
      isActive: true,
    },
  });

  console.log('Seed complete.');
  console.log('Admin: admin@mcomlinks.com / password123');
  console.log('Admin: admin@centralhubsolution.com / AdminPass2026!');
  console.log('Business: bella@mcomlinks.com / password123');
  console.log('Customer: customer@mcomlinks.com / password123');
  console.log(`High Street: /h/${highStreet.slug}`);
  console.log(`Independent collection: /i/${collection.slug}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
