import "dotenv/config";
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth/password.util';
import { runPhase2Backfill } from './phase2-backfill-rotators';
import { runPhase4Backfill } from './phase4-backfill';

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
    await prisma.couponRedemption.deleteMany();
    await prisma.savedOffer.deleteMany();
    await prisma.customerBusinessFollow.deleteMany();
    await prisma.customerGroupFollow.deleteMany();
    await prisma.customerConsent.deleteMany();
    await prisma.supportMessage.deleteMany();
    await prisma.supportThread.deleteMany();
    await prisma.customerProfile.deleteMany();
    await prisma.conversion.deleteMany();
    await prisma.lead.deleteMany();
    await prisma.trackingEvent.deleteMany();
    await prisma.dynamicLink.deleteMany();
    await prisma.qRCode.deleteMany();
    await prisma.approval.deleteMany();
    await prisma.campaignRequestItem.deleteMany();
    await prisma.campaignParticipant.deleteMany();
    await prisma.campaignTarget.deleteMany();
    await prisma.campaignRequest.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.promotionalOffer.deleteMany();
    await prisma.promotionalItem.deleteMany();
    await prisma.businessProduct.deleteMany();
    await prisma.businessService.deleteMany();
    await prisma.rotatorItem.deleteMany();
    await prisma.rotator.deleteMany();
    await prisma.campaign.deleteMany();
    await prisma.groupMembership.deleteMany();
    await prisma.group.deleteMany();
    await prisma.brand.deleteMany();
    await prisma.rotatorConfig.deleteMany();
    await prisma.highStreet.deleteMany();
    await prisma.businessProfile.deleteMany();
    await prisma.activity.deleteMany();
    await prisma.offer.deleteMany();

    // 2. Business fixtures and a real High Street. Agents and Account
    // Managers live in the 247GBS Affiliates platform, not here.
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
    const location = await prisma.highStreet.create({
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
    const peckham = await prisma.highStreet.create({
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

    // 4b. Phase 1 fixtures: high street links, catalog, promotions and
    // campaign requests.
    await prisma.businessProfile.updateMany({
        data: {
            highStreetId: peckham.id,
            borough: 'Southwark',
            city: 'London',
            postcode: 'SE15',
        },
    });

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

    const bellaSpringPromotion = await prisma.promotionalItem.create({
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

    const fashionCouponPromotion = await prisma.promotionalItem.create({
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
                userId: businesses.bella.userId,
                type: 'approval',
                title: 'Promotion approved',
                body: 'Spring Accessories Event is now approved.',
                link: '/dashboard/offers',
            },
        ],
    });

    console.log('Created Phase 1 fixtures: catalog, promotions and campaign request.');

    // 4c. Phase 3 fixtures: a group campaign, an individual business campaign
    // and a brand campaign. The High Street baseline is deliberately left at
    // two items; brand placement into a shared rotator is exercised through the
    // Admin placement endpoint in the acceptance pass.
    const group = await prisma.group.create({
        data: {
            slug: 'peckham-independents',
            name: 'Peckham Independents',
            description: 'A collective of independent Peckham businesses.',
            highStreetId: peckham.id,
            status: 'active',
            createdById: demoAdmin.id,
            memberships: {
                create: [
                    { businessId: businesses.bella.profileId, status: 'active', approvedById: demoAdmin.id },
                    { businessId: businesses.fashion.profileId, status: 'active', approvedById: demoAdmin.id },
                    { businessId: businesses.tech.profileId, status: 'active', approvedById: demoAdmin.id },
                ],
            },
        },
    });

    const groupCampaign = await prisma.campaign.create({
        data: {
            slug: 'peckham-independents-spring',
            name: 'Peckham Independents Spring Collective',
            campaignType: 'GROUP',
            groupId: group.id,
            status: 'active',
            objective: 'Bring local shoppers onto Rye Lane for a spring collective.',
            startDate: new Date(),
            endDate: new Date('2030-12-31T23:59:59Z'),
            createdById: demoAdmin.id,
            approvedById: demoAdmin.id,
            approvedAt: new Date(),
            activatedById: demoAdmin.id,
            activatedAt: new Date(),
        },
    });
    const groupRotator = await prisma.rotator.create({
        data: {
            slug: 'peckham-independents-spring-rotator',
            name: 'Peckham Independents Spring Rotator',
            rotatorType: 'GROUP',
            campaignId: groupCampaign.id,
            groupId: group.id,
            status: 'active',
            strategy: 'sequential',
            createdById: demoAdmin.id,
        },
    });
    await prisma.campaignParticipant.createMany({
        data: [
            {
                campaignId: groupCampaign.id,
                businessId: businesses.bella.profileId,
                promotionalItemId: bellaSpringPromotion.id,
                status: 'included',
                source: 'admin',
                createdById: demoAdmin.id,
                decidedById: demoAdmin.id,
                decidedAt: new Date(),
            },
            {
                campaignId: groupCampaign.id,
                businessId: businesses.fashion.profileId,
                promotionalItemId: fashionCouponPromotion.id,
                status: 'included',
                source: 'admin',
                createdById: demoAdmin.id,
                decidedById: demoAdmin.id,
                decidedAt: new Date(),
            },
        ],
    });
    await prisma.rotatorItem.createMany({
        data: [
            {
                rotatorId: groupRotator.id,
                promotionalItemId: bellaSpringPromotion.id,
                businessId: businesses.bella.profileId,
                campaignId: groupCampaign.id,
                position: 0,
                status: 'included',
                startDate: bellaSpringPromotion.startDate,
                endDate: bellaSpringPromotion.endDate,
                createdById: demoAdmin.id,
            },
            {
                rotatorId: groupRotator.id,
                promotionalItemId: fashionCouponPromotion.id,
                businessId: businesses.fashion.profileId,
                campaignId: groupCampaign.id,
                position: 1,
                status: 'included',
                startDate: fashionCouponPromotion.startDate,
                endDate: fashionCouponPromotion.endDate,
                createdById: demoAdmin.id,
            },
        ],
    });

    const businessCampaignRequest = await prisma.campaignRequest.create({
        data: {
            businessId: businesses.bella.profileId,
            title: 'Bella’s Spring Weekend',
            objective: 'Promote the spring accessories collection over one weekend.',
            audience: 'Local shoppers',
            highStreetId: peckham.id,
            requestedStartDate: new Date('2027-04-10T00:00:00Z'),
            requestedEndDate: new Date('2027-04-11T23:59:59Z'),
            desiredOutcome: 'Increase footfall and accessories sales.',
            budget: 150,
            status: 'approved',
            reviewedById: demoAdmin.id,
            submittedAt: new Date(),
            decidedAt: new Date(),
        },
    });
    const businessCampaign = await prisma.campaign.create({
        data: {
            slug: 'bellas-spring-weekend',
            name: 'Bella’s Spring Weekend',
            campaignType: 'BUSINESS',
            businessId: businesses.bella.profileId,
            status: 'active',
            objective: 'Promote the spring accessories collection over one weekend.',
            audience: 'Local shoppers',
            desiredOutcome: 'Increase footfall and accessories sales.',
            budget: 150,
            startDate: new Date(),
            endDate: new Date('2030-12-31T23:59:59Z'),
            createdById: demoAdmin.id,
            approvedById: demoAdmin.id,
            approvedAt: new Date(),
            activatedById: demoAdmin.id,
            activatedAt: new Date(),
        },
    });
    const businessRotator = await prisma.rotator.create({
        data: {
            slug: 'bellas-spring-weekend-rotator',
            name: 'Bella’s Spring Weekend Rotator',
            rotatorType: 'BUSINESS_CAMPAIGN',
            campaignId: businessCampaign.id,
            businessId: businesses.bella.profileId,
            status: 'active',
            strategy: 'sequential',
            createdById: demoAdmin.id,
        },
    });
    await prisma.campaignParticipant.create({
        data: {
            campaignId: businessCampaign.id,
            businessId: businesses.bella.profileId,
            promotionalItemId: bellaSpringPromotion.id,
            status: 'included',
            source: 'business_request',
            createdById: demoAdmin.id,
            decidedById: demoAdmin.id,
            decidedAt: new Date(),
        },
    });
    await prisma.rotatorItem.create({
        data: {
            rotatorId: businessRotator.id,
            promotionalItemId: bellaSpringPromotion.id,
            businessId: businesses.bella.profileId,
            campaignId: businessCampaign.id,
            position: 0,
            status: 'included',
            startDate: bellaSpringPromotion.startDate,
            endDate: bellaSpringPromotion.endDate,
            createdById: demoAdmin.id,
        },
    });
    await prisma.campaignRequest.update({
        where: { id: businessCampaignRequest.id },
        data: { campaignId: businessCampaign.id, convertedAt: new Date() },
    });

    const brand = await prisma.brand.create({
        data: {
            slug: '247gbs',
            name: '247GBS',
            description: 'The 247GBS national partner network.',
            partnerType: 'platform',
            disclosure: 'Paid partnership with 247GBS',
            status: 'active',
            createdById: demoAdmin.id,
        },
    });
    const brandItem = await prisma.promotionalItem.create({
        data: {
            brandId: brand.id,
            itemType: 'ANNOUNCEMENT',
            title: 'Shop Local with 247GBS',
            shortDescription: 'Discover independent businesses across the network.',
            destinationType: 'EXTERNAL',
            destinationUrl: 'https://247gbs.com',
            ctaLabel: 'Learn more',
            ctaType: 'redirect',
            status: 'approved',
            submittedAt: new Date(),
            approvedAt: new Date(),
            approvedById: demoAdmin.id,
            publishedAt: new Date(),
            createdById: demoAdmin.id,
        },
    });
    const brandCampaign = await prisma.campaign.create({
        data: {
            slug: '247gbs-shop-local',
            name: '247GBS Shop Local',
            campaignType: 'BRAND',
            brandId: brand.id,
            status: 'active',
            objective: 'Promote the 247GBS local business network.',
            disclosure: 'Paid partnership with 247GBS',
            startDate: new Date(),
            endDate: new Date('2030-12-31T23:59:59Z'),
            createdById: demoAdmin.id,
            approvedById: demoAdmin.id,
            approvedAt: new Date(),
            activatedById: demoAdmin.id,
            activatedAt: new Date(),
        },
    });
    const brandRotator = await prisma.rotator.create({
        data: {
            slug: '247gbs-shop-local-rotator',
            name: '247GBS Shop Local Rotator',
            rotatorType: 'BRAND',
            campaignId: brandCampaign.id,
            brandId: brand.id,
            status: 'active',
            strategy: 'sequential',
            createdById: demoAdmin.id,
        },
    });
    await prisma.campaignParticipant.create({
        data: {
            campaignId: brandCampaign.id,
            brandId: brand.id,
            promotionalItemId: brandItem.id,
            status: 'included',
            source: 'admin',
            createdById: demoAdmin.id,
            decidedById: demoAdmin.id,
            decidedAt: new Date(),
        },
    });
    await prisma.rotatorItem.create({
        data: {
            rotatorId: brandRotator.id,
            promotionalItemId: brandItem.id,
            brandId: brand.id,
            campaignId: brandCampaign.id,
            position: 0,
            status: 'included',
            startDate: brandItem.startDate,
            endDate: brandItem.endDate,
            createdById: demoAdmin.id,
        },
    });
    await prisma.campaignTarget.create({
        data: {
            campaignId: brandCampaign.id,
            highStreetId: peckham.id,
            status: 'active',
        },
    });

    console.log('Created Phase 3 fixtures: group, business and brand campaigns.');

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

    // Phase 2: build HighStreet rotators and items from the legacy Location
    // fixtures, then project approved promotions into the legacy Offer table
    // used by claim/redeem.
    await runPhase2Backfill(prisma, { quiet: true });

    // Phase 4: create managed QR fixtures and import the legacy Activity rows.
    await runPhase4Backfill(prisma, { quiet: true });

    const qrCodes = await prisma.qRCode.findMany({
        include: { currentDynamicLink: true },
    });
    const now = Date.now();
    await prisma.trackingEvent.createMany({
        data: qrCodes.flatMap((qr) =>
            Array.from({ length: 8 }).map((_, index) => ({
                eventKey: `seed-scan-${qr.id}-${index}`,
                eventType: 'QR_SCAN',
                occurredAt: new Date(now - (index + 1) * 24 * 60 * 60 * 1000),
                sessionId: `seed-qr-${qr.id}-${index}`,
                qrCodeId: qr.id,
                dynamicLinkId: qr.currentDynamicLinkId,
                metadata: JSON.stringify({ source: 'QR' }),
                consentState: 'unknown',
            })),
        ),
        skipDuplicates: true,
    });
    for (const qr of qrCodes) {
        await prisma.qRCode.update({
            where: { id: qr.id },
            data: {
                scanCount: 8,
                lastScanAt: new Date(now - 24 * 60 * 60 * 1000),
            },
        });
    }

    const activeRotators = await prisma.rotator.findMany({
        where: { status: 'active' },
        include: {
            items: {
                where: { status: 'included' },
                include: {
                    promotionalItem: {
                        select: { legacyOfferId: true },
                    },
                },
            },
        },
    });

    const itemEvents: any[] = [];
    for (const rotator of activeRotators) {
        for (const item of rotator.items) {
            const context = {
                businessId: item.businessId,
                highStreetId: rotator.highStreetId,
                rotatorId: rotator.id,
                rotatorItemId: item.id,
                promotionalItemId: item.promotionalItemId,
                offerId: item.promotionalItem?.legacyOfferId ?? null,
                campaignId: item.campaignId ?? rotator.campaignId,
                groupId: rotator.groupId,
                brandId: item.brandId ?? rotator.brandId,
            };
            const sessionId = `seed-item-${item.id}`;
            const events = [
                ['IMPRESSION', 10],
                ['OFFER_VIEW', 6],
                ['CLICK', 3],
                ['CALL_CLICK', 1],
            ] as const;
            for (const [eventType, count] of events) {
                for (let index = 0; index < count; index += 1) {
                    itemEvents.push({
                        eventKey: `seed-item-${item.id}-${eventType}-${index}`,
                        eventType,
                        occurredAt: new Date(
                            now - (index + 1) * 12 * 60 * 60 * 1000,
                        ),
                        sessionId,
                        ...context,
                        consentState: 'unknown',
                    });
                }
            }
        }
    }
    if (itemEvents.length) {
        await prisma.trackingEvent.createMany({
            data: itemEvents,
            skipDuplicates: true,
        });
    }

    const peckhamQr = qrCodes.find(
        (qr) => qr.sourceKey === 'high-street:loc-peckham-01',
    );
    const peckhamRotator = activeRotators.find(
        (rotator) => rotator.highStreetId === 'loc-peckham-01',
    );
    const leadItem = peckhamRotator?.items[0];
    if (leadItem) {
        const leadEvent = await prisma.trackingEvent.create({
            data: {
                eventKey: 'seed-lead-1',
                eventType: 'LEAD',
                occurredAt: new Date(now - 6 * 60 * 60 * 1000),
                sessionId: 'seed-session-lead',
                businessId: leadItem.businessId,
                highStreetId: peckhamRotator.highStreetId,
                rotatorId: peckhamRotator.id,
                rotatorItemId: leadItem.id,
                promotionalItemId: leadItem.promotionalItemId,
                offerId: leadItem.promotionalItem?.legacyOfferId ?? null,
                qrCodeId: peckhamQr?.id ?? null,
                dynamicLinkId: peckhamQr?.currentDynamicLinkId ?? null,
                consentState: 'granted',
            },
        });
        await prisma.lead.create({
            data: {
                businessId: leadItem.businessId,
                promotionalItemId: leadItem.promotionalItemId,
                offerId: leadItem.promotionalItem?.legacyOfferId ?? null,
                qrCodeId: peckhamQr?.id ?? null,
                trackingEventId: leadEvent.id,
                name: 'Demo Customer',
                email: 'customer@example.com',
                phone: '07000000000',
                consentState: 'granted',
                source: 'CLAIM',
            },
        });
        const conversionEvent = await prisma.trackingEvent.create({
            data: {
                eventKey: 'seed-conversion-1',
                eventType: 'CONVERSION',
                occurredAt: new Date(now - 2 * 60 * 60 * 1000),
                sessionId: 'seed-session-lead',
                businessId: leadItem.businessId,
                highStreetId: peckhamRotator.highStreetId,
                rotatorId: peckhamRotator.id,
                rotatorItemId: leadItem.id,
                promotionalItemId: leadItem.promotionalItemId,
                offerId: leadItem.promotionalItem?.legacyOfferId ?? null,
                qrCodeId: peckhamQr?.id ?? null,
                dynamicLinkId: peckhamQr?.currentDynamicLinkId ?? null,
                consentState: 'granted',
            },
        });
        await prisma.conversion.create({
            data: {
                businessId: leadItem.businessId,
                promotionalItemId: leadItem.promotionalItemId,
                offerId: leadItem.promotionalItem?.legacyOfferId ?? null,
                qrCodeId: peckhamQr?.id ?? null,
                trackingEventId: conversionEvent.id,
                status: 'confirmed',
                valueCents: 2500,
                currency: 'GBP',
                source: 'MANUAL',
                externalReference: 'seed-order-1',
            },
        });
    }

    // 6. Phase 5 fixtures: optional customer accounts, saved content,
    // coupon wallet, support desk and operational alerts.
    const customerUser = await prisma.user.upsert({
        where: { email: 'customer@mcomlinks.com' },
        update: { role: 'CUSTOMER', name: 'Demo Customer' },
        create: {
            email: 'customer@mcomlinks.com',
            password: seededPassword,
            name: 'Demo Customer',
            role: 'CUSTOMER',
        },
    });
    const secondCustomerUser = await prisma.user.upsert({
        where: { email: 'customer2@mcomlinks.com' },
        update: { role: 'CUSTOMER', name: 'Second Customer' },
        create: {
            email: 'customer2@mcomlinks.com',
            password: seededPassword,
            name: 'Second Customer',
            role: 'CUSTOMER',
        },
    });

    const customer = await prisma.customerProfile.create({
        data: {
            userId: customerUser.id,
            displayName: 'Demo Customer',
            analyticsOptIn: true,
            marketingOptIn: false,
            accountOptIn: true,
            lastLoginAt: new Date(),
        },
    });
    await prisma.customerProfile.create({
        data: {
            userId: secondCustomerUser.id,
            displayName: 'Second Customer',
            analyticsOptIn: false,
            marketingOptIn: false,
            accountOptIn: true,
        },
    });

    await prisma.customerConsent.createMany({
        data: [
            {
                customerId: customer.id,
                purpose: 'analytics',
                state: 'granted',
                version: '2026-12-03',
                source: 'registration',
            },
            {
                customerId: customer.id,
                purpose: 'marketing',
                state: 'denied',
                version: '2026-12-03',
                source: 'registration',
            },
            {
                customerId: customer.id,
                purpose: 'account',
                state: 'granted',
                version: '2026-12-03',
                source: 'registration',
            },
        ],
    });

    await prisma.savedOffer.createMany({
        data: [
            { customerId: customer.id, promotionalItemId: fashionCouponPromotion.id },
            { customerId: customer.id, promotionalItemId: bellaSpringPromotion.id },
        ],
    });

    await prisma.customerBusinessFollow.create({
        data: { customerId: customer.id, businessId: businesses.bella.profileId },
    });
    await prisma.customerGroupFollow.create({
        data: { customerId: customer.id, groupId: group.id },
    });

    const fashionCoupon = await prisma.coupon.findUnique({
        where: { promotionalItemId: fashionCouponPromotion.id },
    });
    if (fashionCoupon) {
        await prisma.couponRedemption.create({
            data: {
                customerId: customer.id,
                businessId: businesses.fashion.profileId,
                couponId: fashionCoupon.id,
                promotionalItemId: fashionCouponPromotion.id,
                code: fashionCoupon.code,
                status: 'recorded',
                source: 'CUSTOMER',
                metadata: JSON.stringify({ businessId: businesses.fashion.profileId }),
            },
        });
    }

    const expiringPromotion = await prisma.promotionalItem.create({
        data: {
            businessId: businesses.bella.profileId,
            itemType: 'OFFER',
            title: 'Weekend Flash Discount',
            shortDescription: 'A short-lived offer used to exercise expiry reminders.',
            status: 'approved',
            startDate: new Date(now - 2 * 24 * 60 * 60 * 1000),
            endDate: new Date(now + 5 * 24 * 60 * 60 * 1000),
            submittedAt: new Date(now - 3 * 24 * 60 * 60 * 1000),
            approvedAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
            approvedById: demoAdmin.id,
            createdById: businesses.bella.userId,
        },
    });

    await prisma.campaign.create({
        data: {
            slug: 'bella-flash-weekend-alert',
            name: 'Bella Flash Weekend',
            campaignType: 'BUSINESS',
            businessId: businesses.bella.profileId,
            status: 'active',
            startDate: new Date(now - 2 * 24 * 60 * 60 * 1000),
            endDate: new Date(now + 5 * 24 * 60 * 60 * 1000),
            createdById: demoAdmin.id,
        },
    });

    await prisma.approval.create({
        data: {
            entityType: 'PROMOTIONAL_ITEM',
            entityId: expiringPromotion.id,
            status: 'pending',
            requestedById: businesses.bella.userId,
            createdAt: new Date(now - 3 * 24 * 60 * 60 * 1000),
        },
    });

    await prisma.rotator.create({
        data: {
            // A deliberately empty SPECIAL rotator used only to exercise the
            // zero-content operations alert. It must not share a High Street
            // context with the live Phase 2 rotator.
            slug: 'seed-empty-rotator',
            name: 'Empty Alert Rotator',
            rotatorType: 'SPECIAL',
            status: 'active',
            strategy: 'sequential',
            createdById: demoAdmin.id,
        },
    });

    const supportThread = await prisma.supportThread.create({
        data: {
            businessId: businesses.bella.profileId,
            subject: 'Help updating our spring offer',
            status: 'waiting_support',
            createdById: businesses.bella.userId,
            lastMessageAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
            messages: {
                create: [
                    {
                        text: 'Could you help us update the spring offer image?',
                        sender: 'user',
                        authorRole: 'business',
                        userId: businesses.bella.userId,
                        time: '2 days ago, 10:15 AM',
                        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
                    },
                    {
                        text: 'We are checking the artwork now and will confirm today.',
                        sender: 'agent',
                        authorRole: 'support',
                        userId: demoAdmin.id,
                        time: '2 days ago, 2:30 PM',
                        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
                    },
                ],
            },
        },
    });

    await prisma.auditLog.create({
        data: {
            actorId: demoAdmin.id,
            actorRole: 'ADMIN',
            action: 'PROMOTIONAL_ITEM_APPROVED',
            entityType: 'PromotionalItem',
            entityId: bellaSpringPromotion.id,
            businessId: businesses.bella.profileId,
        },
    });

    await prisma.notification.createMany({
        data: [
            {
                userId: customerUser.id,
                type: 'customer_welcome',
                title: 'Welcome to MCOMLinks',
                body: 'Save offers, follow businesses and keep your coupons in one place.',
                link: '/account',
            },
            {
                userId: customerUser.id,
                type: 'coupon_expiring',
                title: 'Your STYLE10 coupon is still available',
                body: 'Check the terms before it expires.',
                link: '/account/coupons',
            },
            {
                userId: businesses.bella.userId,
                type: 'support_reply',
                title: '247GBS Support replied: Help updating our spring offer',
                body: 'We are checking the artwork now and will confirm today.',
                link: `/dashboard/support/${supportThread.id}`,
            },
        ],
    });

    const customerEvents = [
        {
            eventKey: 'seed-customer-qr-scan',
            eventType: 'QR_SCAN',
            occurredAt: new Date(now - 6 * 60 * 60 * 1000),
            sessionId: 'seed-customer-session',
            customerId: customer.id,
            qrCodeId: peckhamQr?.id ?? null,
            dynamicLinkId: peckhamQr?.currentDynamicLinkId ?? null,
            consentState: 'granted',
        },
        {
            eventKey: 'seed-customer-offer-view',
            eventType: 'OFFER_VIEW',
            occurredAt: new Date(now - 5 * 60 * 60 * 1000),
            sessionId: 'seed-customer-session',
            customerId: customer.id,
            promotionalItemId: fashionCouponPromotion.id,
            businessId: businesses.fashion.profileId,
            consentState: 'granted',
        },
        {
            eventKey: 'seed-customer-click',
            eventType: 'CLICK',
            occurredAt: new Date(now - 4 * 60 * 60 * 1000),
            sessionId: 'seed-customer-session',
            customerId: customer.id,
            promotionalItemId: fashionCouponPromotion.id,
            businessId: businesses.fashion.profileId,
            consentState: 'granted',
        },
        {
            eventKey: 'seed-customer-save',
            eventType: 'SAVE',
            occurredAt: new Date(now - 3 * 60 * 60 * 1000),
            sessionId: 'seed-customer-session',
            customerId: customer.id,
            promotionalItemId: fashionCouponPromotion.id,
            businessId: businesses.fashion.profileId,
            consentState: 'granted',
        },
        {
            eventKey: 'seed-customer-redemption',
            eventType: 'REDEMPTION',
            occurredAt: new Date(now - 2 * 60 * 60 * 1000),
            sessionId: 'seed-customer-session',
            customerId: customer.id,
            promotionalItemId: fashionCouponPromotion.id,
            businessId: businesses.fashion.profileId,
            consentState: 'granted',
        },
    ];
    await prisma.trackingEvent.createMany({
        data: customerEvents,
        skipDuplicates: true,
    });

    console.log(
        'Created Phase 5 fixtures: customer, saved offers, follows, coupon wallet, support thread and operations alerts.',
    );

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
