import "dotenv/config";
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth/password.util';

const prisma = new PrismaClient();

async function main() {
    console.log('Starting to seed the database...');

    const seededPassword = await hashPassword('password123');

    // 1. Create demo users (email/password login is ADMIN-only; other roles
    // must authenticate via Central Hub Solution SSO, so only admin is seeded).
    const demoAdmin = await prisma.user.upsert({
        where: { email: 'admin@mcomlinks.com' },
        update: {},
        create: {
            email: 'admin@mcomlinks.com',
            password: seededPassword,
            name: 'Demo Admin',
            role: 'ADMIN',
        },
    });

    console.log(`Created/Updated admin user: ${demoAdmin.email}`);

    // 1b. Seed the 3 platform-wide PlanTierLevels:
    // STANDARD (90 Days), PRO (180 Days), PRO_PLUS (1 Calendar Year)
    const tierLevelsData = [
        { name: 'STANDARD', sortOrder: 1, durationDays: 90, isCalendarYear: false },
        { name: 'PRO', sortOrder: 2, durationDays: 180, isCalendarYear: false },
        { name: 'PRO_PLUS', sortOrder: 3, durationDays: null, isCalendarYear: true },
    ];

    const seededTierLevels: Record<string, any> = {};
    for (const tl of tierLevelsData) {
        const tier = await prisma.planTierLevel.upsert({
            where: { name: tl.name },
            update: { sortOrder: tl.sortOrder, durationDays: tl.durationDays, isCalendarYear: tl.isCalendarYear },
            create: { name: tl.name, sortOrder: tl.sortOrder, durationDays: tl.durationDays, isCalendarYear: tl.isCalendarYear },
        });
        seededTierLevels[tl.name] = tier;
    }
    console.log('Seeded PlanTierLevels: STANDARD (90d), PRO (180d), PRO_PLUS (1yr)');

    // 1c. Seed Plan Families with their 3 Variants and active Prices
    const seedPlans = [
        {
            name: 'Hyper-local',
            slug: 'hyper-local',
            description: 'The free base tier to get your storefront on the rotator.',
            tagline: 'Start showing your business on MCOMQLinks',
            bestFor: 'Businesses just getting started, testing the platform, local storefront presence',
            isFree: true,
            isActive: true,
            isDefault: true,
            type: 'STANDARD',
            variants: [
                {
                    tier: 'STANDARD',
                    price: 0,
                    features: ['1 Active Campaign', 'Postcode-Locked Exposure', 'Standard Support (90 Days)'],
                    limitations: ['No promotion of third-party products', 'Expires after 90 days', 'Standard visibility only'],
                    configuration: { quotas: { maxActiveCampaigns: 1, maxOffers: 5, maxLocations: 1, maxImagesPerListing: 5, featuredListingAllowance: 0 }, featureFlags: { priorityBoost: false, priorityInSearch: false, advancedAnalytics: false, customBranding: false, dedicatedSupport: false, allowThirdPartyPromotion: false, allowAutoRollover: false, allowExpoAccess: false } },
                },
                {
                    tier: 'PRO',
                    price: 0,
                    features: ['1 Active Campaign', 'Postcode-Locked Exposure', 'Standard Support (180 Days)'],
                    limitations: ['No promotion of third-party products', 'Standard visibility only'],
                    configuration: { quotas: { maxActiveCampaigns: 1, maxOffers: 5, maxLocations: 1, maxImagesPerListing: 5, featuredListingAllowance: 0 }, featureFlags: { priorityBoost: false, priorityInSearch: false, advancedAnalytics: false, customBranding: false, dedicatedSupport: false, allowThirdPartyPromotion: false, allowAutoRollover: true, allowExpoAccess: false } },
                },
                {
                    tier: 'PRO_PLUS',
                    price: 0,
                    features: ['1 Active Campaign', 'Postcode-Locked Exposure', 'Standard Support (1 Full Year)'],
                    limitations: ['No promotion of third-party products', 'Standard visibility only'],
                    configuration: { quotas: { maxActiveCampaigns: 1, maxOffers: 5, maxLocations: 1, maxImagesPerListing: 5, featuredListingAllowance: 0 }, featureFlags: { priorityBoost: false, priorityInSearch: false, advancedAnalytics: false, customBranding: false, dedicatedSupport: false, allowThirdPartyPromotion: false, allowAutoRollover: true, allowExpoAccess: false } },
                },
            ],
        },
        {
            name: 'Nearby Expansion',
            slug: 'nearby-expansion',
            description: 'B2B outreach and cross-high-street partnerships.',
            tagline: 'Grow beyond your storefront and scale your campaigns',
            bestFor: 'Businesses ready to scale, multi-product/service sellers, partner/collaboration businesses',
            isFree: false,
            isActive: true,
            isDefault: false,
            type: 'STANDARD',
            variants: [
                {
                    tier: 'STANDARD',
                    price: 29.99,
                    features: ['Expansion Radius Add-ons', 'Multiple Nearby Districts', 'B2B Partnerships', 'Growth Support (90 Days)'],
                    limitations: ['No Expo access', 'Standard priority boost'],
                    configuration: { quotas: { maxActiveCampaigns: 5, maxOffers: 20, maxLocations: 5, maxImagesPerListing: 15, featuredListingAllowance: 2, allowNearbyExpansion: true }, featureFlags: { priorityBoost: true, priorityInSearch: true, advancedAnalytics: true, customBranding: true, dedicatedSupport: false, allowThirdPartyPromotion: true, allowAutoRollover: true, allowExpoAccess: false } },
                },
                {
                    tier: 'PRO',
                    price: 54.99,
                    features: ['Expansion Radius Add-ons', 'Multiple Nearby Districts', 'B2B Partnerships', 'Growth Support (180 Days)', 'Continuous Rollover'],
                    limitations: ['No Expo access'],
                    configuration: { quotas: { maxActiveCampaigns: 8, maxOffers: 35, maxLocations: 10, maxImagesPerListing: 20, featuredListingAllowance: 4, allowNearbyExpansion: true }, featureFlags: { priorityBoost: true, priorityInSearch: true, advancedAnalytics: true, customBranding: true, dedicatedSupport: true, allowThirdPartyPromotion: true, allowAutoRollover: true, allowExpoAccess: false } },
                },
                {
                    tier: 'PRO_PLUS',
                    price: 99.99,
                    features: ['Expansion Radius Add-ons', 'Multiple Nearby Districts', 'B2B Partnerships', 'Growth Support (1 Full Year)', 'VIP Priority Support'],
                    limitations: [],
                    configuration: { quotas: { maxActiveCampaigns: 12, maxOffers: 50, maxLocations: 15, maxImagesPerListing: 30, featuredListingAllowance: 8, allowNearbyExpansion: true }, featureFlags: { priorityBoost: true, priorityInSearch: true, advancedAnalytics: true, customBranding: true, dedicatedSupport: true, allowThirdPartyPromotion: true, allowAutoRollover: true, allowExpoAccess: false } },
                },
            ],
        },
        {
            name: 'National Network',
            slug: 'national-network',
            description: 'Platform-wide fallback campaigns and corporate branding.',
            tagline: 'Maximum exposure, priority access, and event promotion',
            bestFor: 'Serious businesses, brands launching products/services, businesses that want maximum visibility',
            isFree: false,
            isActive: true,
            isDefault: false,
            type: 'STANDARD',
            variants: [
                {
                    tier: 'STANDARD',
                    price: 99.99,
                    features: ['CPM or Fixed Slot Access', 'Premium Override Rights', 'Platform-Wide Exposure', 'Platinum Concierge (90 Days)'],
                    limitations: [],
                    configuration: { quotas: { maxActiveCampaigns: 20, maxOffers: 100, maxLocations: 50, maxImagesPerListing: 50, featuredListingAllowance: 10, allowNearbyExpansion: true, allowNationalNetwork: true }, featureFlags: { priorityBoost: true, priorityInSearch: true, advancedAnalytics: true, customBranding: true, dedicatedSupport: true, allowThirdPartyPromotion: true, allowAutoRollover: true, allowExpoAccess: true } },
                },
                {
                    tier: 'PRO',
                    price: 189.99,
                    features: ['CPM or Fixed Slot Access', 'Premium Override Rights', 'Platform-Wide Exposure', 'Platinum Concierge (180 Days)', 'Expo Guaranteed Pass'],
                    limitations: [],
                    configuration: { quotas: { maxActiveCampaigns: 35, maxOffers: 200, maxLocations: 100, maxImagesPerListing: 100, featuredListingAllowance: 25, allowNearbyExpansion: true, allowNationalNetwork: true }, featureFlags: { priorityBoost: true, priorityInSearch: true, advancedAnalytics: true, customBranding: true, dedicatedSupport: true, allowThirdPartyPromotion: true, allowAutoRollover: true, allowExpoAccess: true } },
                },
                {
                    tier: 'PRO_PLUS',
                    price: 349.99,
                    features: ['CPM or Fixed Slot Access', 'Premium Override Rights', 'Platform-Wide Exposure', 'Platinum Concierge (1 Full Year)', 'Unlimited Expo Access', 'Dedicated Account Manager'],
                    limitations: [],
                    configuration: { quotas: { maxActiveCampaigns: 50, maxOffers: 500, maxLocations: 250, maxImagesPerListing: 200, featuredListingAllowance: 50, allowNearbyExpansion: true, allowNationalNetwork: true }, featureFlags: { priorityBoost: true, priorityInSearch: true, advancedAnalytics: true, customBranding: true, dedicatedSupport: true, allowThirdPartyPromotion: true, allowAutoRollover: true, allowExpoAccess: true } },
                },
            ],
        },
    ];

    for (const p of seedPlans) {
        let plan = await prisma.plan.findUnique({ where: { slug: p.slug } });
        const planData = {
            name: p.name,
            slug: p.slug,
            description: p.description,
            tagline: p.tagline,
            bestFor: p.bestFor,
            isFree: p.isFree,
            isActive: p.isActive,
            isDefault: p.isDefault,
            type: p.type,
            monthlyPrice: p.variants[0]?.price ?? 0,
            quarterlyPrice: p.variants[1]?.price ?? 0,
            annualPrice: p.variants[2]?.price ?? 0,
            features: JSON.stringify(p.variants[0]?.features ?? []),
            configuration: JSON.stringify(p.variants[0]?.configuration ?? {}),
        };

        if (plan) {
            plan = await prisma.plan.update({ where: { id: plan.id }, data: planData });
        } else {
            plan = await prisma.plan.create({ data: planData });
        }

        for (const v of p.variants) {
            const tierLevel = seededTierLevels[v.tier];
            if (!tierLevel) continue;

            let variant = await prisma.planVariant.findFirst({
                where: { planId: plan.id, tierLevelId: tierLevel.id },
            });

            const variantData = {
                planId: plan.id,
                tierLevelId: tierLevel.id,
                isActive: true,
                features: JSON.stringify(v.features),
                limitations: JSON.stringify(v.limitations || []),
                configuration: JSON.stringify(v.configuration),
            };

            if (variant) {
                variant = await prisma.planVariant.update({ where: { id: variant.id }, data: variantData });
            } else {
                variant = await prisma.planVariant.create({ data: variantData });
            }

            // Ensure active price
            const existingPrice = await prisma.planPrice.findFirst({
                where: { planVariantId: variant.id, isActive: true },
            });

            if (existingPrice) {
                if (existingPrice.amount !== v.price) {
                    await prisma.planPrice.update({
                        where: { id: existingPrice.id },
                        data: { isActive: false, effectiveTo: new Date() },
                    });
                    await prisma.planPrice.create({
                        data: {
                            planVariantId: variant.id,
                            currency: 'GBP',
                            amount: v.price,
                            isActive: true,
                            effectiveFrom: new Date(),
                        },
                    });
                }
            } else {
                await prisma.planPrice.create({
                    data: {
                        planVariantId: variant.id,
                        currency: 'GBP',
                        amount: v.price,
                        isActive: true,
                        effectiveFrom: new Date(),
                    },
                });
            }
        }
    }

    console.log(`Seeded ${seedPlans.length} plans with 3 variants each.`);

    // 2. Clear old data
    await prisma.notification.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.taskSubmission.deleteMany();
    await prisma.task.deleteMany();
    await prisma.approval.deleteMany();
    await prisma.campaignRequest.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.promotionalOffer.deleteMany();
    await prisma.promotionalItem.deleteMany();
    await prisma.businessAssignment.deleteMany();
    await prisma.businessProduct.deleteMany();
    await prisma.businessService.deleteMany();
    await prisma.rotatorConfig.deleteMany();
    await prisma.location.deleteMany();
    await prisma.businessProfile.deleteMany();
    await prisma.activity.deleteMany();
    await prisma.offer.deleteMany();
    await prisma.supportMessage.deleteMany();

    // 2. Phase 0 fixtures: businesses, agent, customer and a real High Street.
    // Group/business/brand campaign fixtures live in
    // prisma/fixtures/phase0-future.json until their models land in Phase 1.
    const seededAgent = await prisma.user.upsert({
        where: { email: 'agent@mcomlinks.com' },
        update: { role: 'AGENT' },
        create: {
            email: 'agent@mcomlinks.com',
            password: seededPassword,
            name: 'Demo Field Agent',
            role: 'AGENT',
        },
    });

    const seededAccountManager = await prisma.user.upsert({
        where: { email: 'manager@mcomlinks.com' },
        update: { role: 'ACCOUNT_MANAGER' },
        create: {
            email: 'manager@mcomlinks.com',
            password: seededPassword,
            name: 'Demo Account Manager',
            role: 'ACCOUNT_MANAGER',
        },
    });

    await prisma.user.upsert({
        where: { email: 'customer@mcomlinks.com' },
        update: { role: 'CUSTOMER' },
        create: {
            email: 'customer@mcomlinks.com',
            password: seededPassword,
            name: 'Demo Customer',
            role: 'CUSTOMER',
        },
    });

    const businessFixtures = [
        { key: 'bella', name: "Bella's Boutique", email: 'bella@mcomlinks.com', postcode: 'SE15 4ST' },
        { key: 'fashion', name: 'Fashion Hub', email: 'fashion@mcomlinks.com', postcode: 'SE15 5DQ' },
        { key: 'tech', name: 'Tech World', email: 'tech@mcomlinks.com', postcode: 'SE15 6AA' },
    ];

    const businesses: Record<string, { profileId: string; userId: string }> = {};
    const demoVariant = await prisma.planVariant.findFirst({
        where: {
            plan: { slug: 'hyper-local' },
            tierLevel: { name: 'STANDARD' },
        },
        include: { prices: { where: { isActive: true }, take: 1 } },
    });
    for (const fixture of businessFixtures) {
        const owner = await prisma.user.upsert({
            where: { email: fixture.email },
            update: { role: 'BUSINESS', name: fixture.name },
            create: {
                email: fixture.email,
                password: seededPassword,
                name: fixture.name,
                role: 'BUSINESS',
                postalCode: fixture.postcode,
            },
        });

        const profile = await prisma.businessProfile.create({
            data: {
                userId: owner.id,
                name: fixture.name,
                description: `${fixture.name} on Peckham High Street`,
                contactEmail: fixture.email,
                contactPhone: '+44 20 7000 0000',
                address: `${fixture.postcode}, London`,
                plan: 'Hyper-local',
                subscriptionStatus: 'active',
                agentId: seededAgent.id,
            },
        });
        businesses[fixture.key] = { profileId: profile.id, userId: owner.id };

        if (demoVariant) {
            const expiry = new Date(Date.now() + 180 * 86_400_000);
            await prisma.membership.upsert({
                where: { userId: owner.id },
                update: { isActive: true, expiresAt: expiry, endDate: expiry },
                create: {
                    userId: owner.id,
                    planVariantId: demoVariant.id,
                    priceId: demoVariant.prices[0]?.id,
                    isActive: true,
                    startDate: new Date(),
                    expiresAt: expiry,
                    endDate: expiry,
                },
            });
        }
    }

    console.log(`Created ${businessFixtures.length} business profiles and demo agent/customer fixtures.`);

    // 3. Create multiple offers for rotation
    const offer1 = await prisma.offer.create({
        data: {
            businessId: businesses.bella.profileId,
            businessName: "Bella's Boutique",
            headline: '☕ Buy 1 Get 1 Free on Any Latte',
            description: 'Start your morning right with our premium handcrafted lattes.',
            imageUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=600&h=400&fit=crop',
            startDate: new Date(),
            endDate: new Date('2030-12-31T23:59:59Z'),
            ctaLabel: 'Save to Phone',
            ctaType: 'claim',
            leadDestination: 'https://example.com/claim',
            status: 'approved',
        },
    });

    const offer2 = await prisma.offer.create({
        data: {
            businessId: businesses.fashion.profileId,
            businessName: "Fashion Hub",
            headline: '👗 20% OFF Spring Collection',
            description: 'Exclusive discount for mall visitors. Valid this weekend only!',
            imageUrl: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=600&h=400&fit=crop',
            startDate: new Date(),
            endDate: new Date('2030-12-31T23:59:59Z'),
            ctaLabel: 'Get Discount',
            ctaType: 'redeem',
            redemptionCode: 'MALL20',
            status: 'approved',
        },
    });

    const offer3 = await prisma.offer.create({
        data: {
            businessId: businesses.tech.profileId,
            businessName: "Tech World",
            headline: '📱 Free Screen Protector with Repairs',
            description: 'Visit us on the 2nd floor for expert gadget repairs while you wait.',
            imageUrl: 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?w=600&h=400&fit=crop',
            startDate: new Date(),
            endDate: new Date('2030-12-31T23:59:59Z'),
            ctaLabel: 'Visit Store',
            ctaType: 'redirect',
            leadDestination: 'https://techworld.com',
            status: 'approved',
        },
    });

    console.log(`Created 3 offers for rotation.`);

    // 4. Create a demo location and its rotator config
    const location = await prisma.location.create({
        data: {
            id: 'demo-mall',
            slug: 'demo-mall-central',
            name: 'Demo Mall Central Hub',
            campaignName: 'Full Rotation Campaign',
            address: 'Central Plaza, Shopping District',
            isActive: true,
            rotatorConfig: {
                create: {
                    type: 'sequential',
                    offerSequence: JSON.stringify([offer1.id, offer2.id, offer3.id]),
                }
            }
        }
    });
    // Phase 0 fixture: Peckham High Street reuses the existing Location model
    // until the HighStreet model is introduced in Phase 2.
    const peckham = await prisma.location.create({
        data: {
            id: 'loc-peckham-01',
            slug: 'peckham-high-street',
            name: 'Peckham High Street',
            campaignName: 'Peckham Local Rotation',
            address: 'Rye Lane, Peckham, London',
            city: 'London',
            postcode: 'SE15',
            scope: 'hyperlocal',
            isActive: true,
            rotatorConfig: {
                create: {
                    type: 'sequential',
                    offerSequence: JSON.stringify([offer1.id, offer2.id]),
                }
            }
        }
    });
    console.log(`Created location: ${peckham.name} (id: ${peckham.id})`);

    // 4b. Phase 1 fixtures: high street links, assignments, catalog, promotions,
    // campaign requests and tasks.
    await prisma.businessProfile.updateMany({
        data: {
            highStreetId: peckham.id,
            borough: 'Southwark',
            city: 'London',
            postcode: 'SE15',
        },
    });

    for (const key of Object.keys(businesses)) {
        await prisma.businessAssignment.createMany({
            data: [
                {
                    businessId: businesses[key].profileId,
                    userId: seededAccountManager.id,
                    role: 'ACCOUNT_MANAGER',
                    isPrimary: true,
                    assignedById: demoAdmin.id,
                },
                {
                    businessId: businesses[key].profileId,
                    userId: seededAgent.id,
                    role: 'AGENT',
                    isPrimary: true,
                    assignedById: demoAdmin.id,
                },
            ],
        });
    }

    const bellaProduct = await prisma.businessProduct.create({
        data: {
            businessId: businesses.bella.profileId,
            name: 'Handmade Leather Tote',
            description: 'Locally made leather tote in three colourways.',
            category: 'Accessories',
            price: 89.0,
            imageUrl: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=600',
            status: 'approved',
        },
    });
    await prisma.businessProduct.create({
        data: {
            businessId: businesses.tech.profileId,
            name: 'Refurbished Smartphone',
            description: 'Grade A refurbished devices with a 12-month warranty.',
            category: 'Electronics',
            price: 249.0,
            status: 'draft',
        },
    });

    await prisma.businessService.create({
        data: {
            businessId: businesses.bella.profileId,
            name: 'Personal Styling Session',
            description: 'One-to-one styling appointment with a boutique stylist.',
            category: 'Styling',
            price: 35.0,
            duration: '45 minutes',
            status: 'approved',
        },
    });
    const techService = await prisma.businessService.create({
        data: {
            businessId: businesses.tech.profileId,
            name: 'While-you-wait Screen Repair',
            description: 'Most phone screens replaced within 30 minutes.',
            category: 'Repairs',
            price: 45.0,
            duration: '30 minutes',
            status: 'draft',
        },
    });

    await prisma.promotionalItem.create({
        data: {
            businessId: businesses.bella.profileId,
            itemType: 'OFFER',
            title: 'Spring Accessories Event',
            shortDescription: '20% off all accessories this weekend.',
            imageUrl: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=600',
            destinationType: 'EXTERNAL',
            destinationUrl: 'https://example.com/bella-spring',
            ctaLabel: 'Claim offer',
            ctaType: 'claim',
            productId: bellaProduct.id,
            status: 'approved',
            submittedAt: new Date(),
            approvedAt: new Date(),
            approvedById: demoAdmin.id,
            createdById: businesses.bella.userId,
            offerDetail: {
                create: {
                    price: 0,
                    terms: 'One per customer. Cannot be combined with other offers.',
                    redemptionInstructions: 'Show this offer at the till.',
                },
            },
        },
    });

    await prisma.promotionalItem.create({
        data: {
            businessId: businesses.fashion.profileId,
            itemType: 'COUPON',
            title: '£10 Off Orders Over £50',
            shortDescription: 'Use the code at checkout in store or online.',
            destinationType: 'EXTERNAL',
            destinationUrl: 'https://example.com/fashion-coupon',
            ctaLabel: 'Redeem coupon',
            ctaType: 'redeem',
            status: 'approved',
            submittedAt: new Date(),
            approvedAt: new Date(),
            approvedById: demoAdmin.id,
            createdById: businesses.fashion.userId,
            coupon: {
                create: {
                    code: 'STYLE10',
                    maxRedemptions: 250,
                    perCustomerLimit: 1,
                    terms: 'Minimum spend £50.',
                },
            },
        },
    });

    const techPromotion = await prisma.promotionalItem.create({
        data: {
            businessId: businesses.tech.profileId,
            itemType: 'SERVICE',
            title: 'Free Diagnostics Week',
            shortDescription: 'No-cost diagnostics on all repairs booked this week.',
            destinationType: 'INTERNAL',
            ctaLabel: 'Book a slot',
            ctaType: 'redirect',
            serviceId: techService.id,
            status: 'submitted',
            submittedAt: new Date(),
            createdById: businesses.tech.userId,
        },
    });

    await prisma.approval.create({
        data: {
            entityType: 'PROMOTIONAL_ITEM',
            entityId: techPromotion.id,
            status: 'pending',
            requestedById: businesses.tech.userId,
        },
    });

    await prisma.promotionalItem.create({
        data: {
            businessId: businesses.tech.profileId,
            itemType: 'PRODUCT',
            title: 'Trade-in Your Old Phone',
            shortDescription: 'Get an instant valuation and trade in at the counter.',
            destinationType: 'INTERNAL',
            ctaLabel: 'Learn more',
            ctaType: 'redirect',
            status: 'draft',
            createdById: businesses.tech.userId,
        },
    });

    const campaignRequest = await prisma.campaignRequest.create({
        data: {
            businessId: businesses.bella.profileId,
            title: 'Mother’s Day Boutique Weekend',
            objective: 'Drive footfall for a three-day gifting event.',
            audience: 'Local shoppers and existing customers',
            highStreetId: peckham.id,
            requestedStartDate: new Date('2027-03-12T00:00:00Z'),
            requestedEndDate: new Date('2027-03-14T23:59:59Z'),
            budget: 250,
            status: 'submitted',
            submittedAt: new Date(),
        },
    });
    await prisma.approval.create({
        data: {
            entityType: 'CAMPAIGN_REQUEST',
            entityId: campaignRequest.id,
            status: 'pending',
            requestedById: businesses.bella.userId,
        },
    });

    const openTask = await prisma.task.create({
        data: {
            businessId: businesses.bella.profileId,
            createdById: demoAdmin.id,
            assignedToId: seededAgent.id,
            title: 'Photograph the spring window display',
            description: 'Capture three landscape images and upload them for the rotator.',
            type: 'CONTENT',
            priority: 'high',
            status: 'open',
            dueAt: new Date(Date.now() + 3 * 86_400_000),
        },
    });

    const submittedTask = await prisma.task.create({
        data: {
            businessId: businesses.fashion.profileId,
            createdById: seededAccountManager.id,
            assignedToId: seededAgent.id,
            title: 'Confirm coupon terms with the owner',
            description: 'Check the £10 minimum spend and redemption limits.',
            type: 'REVIEW',
            priority: 'normal',
            status: 'submitted',
            acceptedAt: new Date(Date.now() - 2 * 86_400_000),
            submittedAt: new Date(Date.now() - 86_400_000),
        },
    });
    await prisma.taskSubmission.create({
        data: {
            taskId: submittedTask.id,
            submittedById: seededAgent.id,
            notes: 'Owner confirmed £50 minimum spend and one redemption per customer.',
            status: 'submitted',
        },
    });

    await prisma.task.create({
        data: {
            businessId: businesses.tech.profileId,
            createdById: demoAdmin.id,
            assignedToId: seededAgent.id,
            title: 'Collect approved repair images',
            description: 'Images received and added to the tech content library.',
            type: 'CONTENT',
            priority: 'low',
            status: 'completed',
            acceptedAt: new Date(Date.now() - 5 * 86_400_000),
            submittedAt: new Date(Date.now() - 4 * 86_400_000),
            completedAt: new Date(Date.now() - 3 * 86_400_000),
            reviewedById: seededAccountManager.id,
            reviewNotes: 'Approved.',
        },
    });

    await prisma.notification.createMany({
        data: [
            {
                userId: demoAdmin.id,
                type: 'workflow',
                title: 'Promotion awaiting review',
                body: 'Tech World submitted "Free Diagnostics Week".',
                link: '/admin/approvals',
            },
            {
                userId: seededAgent.id,
                type: 'task',
                title: 'New task assigned',
                body: openTask.title,
                link: '/agent/tasks',
            },
            {
                userId: businesses.bella.userId,
                type: 'approval',
                title: 'Promotion approved',
                body: 'Spring Accessories Event is now approved.',
                link: '/dashboard/offers',
            },
        ],
    });

    console.log('Created Phase 1 fixtures: assignments, catalog, promotions, campaign request and tasks.');

    // 5. Create some initial activities
    await prisma.activity.createMany({
        data: [
            {
                type: 'SCAN',
                description: 'Scan at Demo Mall',
                visitorId: 'User1',
                offerId: offer1.id,
                createdAt: new Date()
            }
        ]
    });

    // Bulk fake stats
    await prisma.activity.createMany({
        data: Array.from({ length: 1541 }).map(() => ({ type: 'SCAN', description: 'Anonymous Scan' })),
    });
    await prisma.activity.createMany({
        data: Array.from({ length: 522 }).map(() => ({ type: 'CLAIM', description: 'Anonymous Claim' })),
    });
    await prisma.activity.createMany({
        data: Array.from({ length: 311 }).map(() => ({ type: 'REDEMPTION', description: 'Anonymous Redemption' })),
    });

    console.log(`Created initial activity records for the dashboard.`);

    console.log('Seeding finished.');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
