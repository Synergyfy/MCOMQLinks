export type CTAType = 'claim' | 'redeem' | 'redirect' | 'call' | 'contact'
export type Season = 'all' | 'winter' | 'spring' | 'summer' | 'autumn'
export type OfferStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'expired'

export interface Offer {
    id: string
    businessId?: string
    businessName: string
    businessLogoUrl?: string | null
    headline: string
    description: string
    mediaType: 'image' | 'video'
    imageUrl: string
    imageUrls?: string[]
    videoUrl?: string
    ctaType: CTAType
    ctaLabel: string
    // Real backend field (backend uses `leadDestination`, not `redirectUrl`)
    leadDestination?: string
    redirectUrl?: string
    redemptionCode?: string
    redemptionInstructions?: string
    isPremium: boolean
    status: OfferStatus
    visibility: 'national' | 'hyperlocal' | 'nearby'
    targetPostcode?: string
    // Backend counters & timestamps. The dashboard endpoint nests these under
    // `performance`, while the storefront returns them at the top level.
    scans?: number
    claims?: number
    activeViewers?: number
    createdAt?: string
    updatedAt?: string
    startDate: string // ISO date string
    endDate: string   // ISO date string
    rejectionReason?: string
    // Frontend-only extras (mock data / admin UI); not sent to the backend
    season?: Season
    exposureType?: 'national' | 'hyperlocal' | 'nearby'
    rotatorWeight?: number // 0-100 percentage
    targetRadius?: number // in km, for nearby
    billingStatus?: 'active' | 'suspended' | 'pending'
    googleMapsLocation?: string
    isActive?: boolean
    // Phase 2 High Street QLink context.
    highStreetId?: string
    highStreetSlug?: string
    rotatorItemId?: string
    campaignId?: string
    campaignSlug?: string
    contentType?: string
    placement?: string
    category?: string | null
    duration?: string | null
    externalCouponCode?: string | null
    instructions?: Array<{ title: string; body: string }>
    disclosure?: string | null
    performance?: {
        scans: number
        claims: number
    }
    claimFields?: ClaimField[]
    activities?: EngagementActivity[]
}

export interface EngagementActivity {
    id: string
    visitorId: string
    type: 'view' | 'click' | 'directions' | 'claim' | 'save'
    timestamp: string
    duration?: number
    location?: string
    device?: string
    interestScore: 'low' | 'medium' | 'high' | 'verified'
    verifiedData?: {
        email?: string
        phone?: string
    }
}

export interface ClaimField {
    name: string
    label: string
    type: 'text' | 'email' | 'tel'
    required: boolean
    placeholder: string
}

export interface BusinessProfile {
    id: string;
    name: string;
    description: string;
    logoUrl?: string;
    contactEmail: string;
    contactPhone?: string;
    address?: string;
    primaryColor: string;
    secondaryColor: string;
    ownerName: string;
    plan: 'Basic' | 'Premium';
    subscriptionStatus: 'active' | 'suspended';
    offers: string[];
}

// Session user stored in localStorage. Includes Central Hub SSO fields when the
// user authenticated via MCOM Solutions.
export interface SessionUser {
    id: string;
    email: string;
    name: string;
    role: string;
    postalCode?: string;
    mcomUserId?: string;
    mcomRole?: string;
    permissions?: Record<string, boolean>;
    membershipLevel?: string;
    membershipStatus?: string;
}

// MCOM Ecosystem: centrally-managed plan (Plan CRUD & centralized payments)
export type BillingCycle = 'monthly' | 'quarterly' | 'annual'
export type PaymentProvider = 'stripe' | 'paypal' | 'wallet' | 'mcom_wallet'
export type PlanType = 'STANDARD' | 'TRIAL' | 'SEASONAL'
export type PlanTierLevelName = 'STANDARD' | 'PRO' | 'PRO_PLUS'

export interface PlanVariantConfiguration {
    quotas: {
        /** High Street campaigns the business can create. -1 = unlimited. */
        maxHighStreetCampaigns?: number;
        /** Independent campaigns the business can create. -1 = unlimited. */
        maxIndependentCampaigns?: number;
        /** Group campaigns the business can create. -1 = unlimited. */
        maxGroupCampaigns?: number;
        /** High Street QLink frequency weight (1 least – 10 most). */
        highStreetPriority?: number;
        /** Maximum images in a campaign gallery. */
        maxImagesPerCampaign?: number;
        // Legacy keys retained when reading historical configured plans.
        maxCampaigns?: number;
        maxActiveIndependentCampaigns?: number;
        maxActiveCampaigns?: number;
        maxImagesPerListing?: number;
        [key: string]: any;
    };
    featureFlags: {
        [key: string]: any;
    };
    disabledNavIds?: string[];
}

export interface PlanTierLevel {
    id: string;
    name: PlanTierLevelName;
    sortOrder: number;
    durationDays: number | null;
    isCalendarYear: boolean;
}

export interface PlanPrice {
    id: string;
    amount: number;
    currency: string;
    stripePriceId?: string;
    paypalPlanId?: string;
    isActive: boolean;
    effectiveFrom: string;
    effectiveTo?: string | null;
}

export interface PlanVariant {
    id: string;
    planId: string;
    tierLevelId: string;
    tier: PlanTierLevelName;
    tierLevel?: PlanTierLevel;
    isActive: boolean;
    features: string[];
    limitations: string[];
    configuration: PlanVariantConfiguration;
    price: number;
    activePrice?: PlanPrice | null;
    plan?: Plan;
    createdAt?: string;
    updatedAt?: string;
}

export interface Plan {
    id: string
    name: string
    slug: string
    description?: string
    tagline?: string
    bestFor?: string
    isFree?: boolean
    monthlyPrice: number
    quarterlyPrice: number
    annualPrice: number
    features: string[]
    limitations?: string[]
    configuration: PlanVariantConfiguration
    isActive: boolean
    isDefault: boolean
    type: PlanType
    trialDuration?: number
    seasonId?: string
    variants: PlanVariant[]
    stripeMonthlyPriceId?: string
    stripeQuarterlyPriceId?: string
    stripeAnnualPriceId?: string
    paypalMonthlyPlanId?: string
    paypalQuarterlyPlanId?: string
    paypalAnnualPlanId?: string
    createdAt?: string
    updatedAt?: string
}

export interface Membership {
    id: string;
    userId: string;
    planVariantId: string;
    planId?: string;
    planName: string;
    displayName: string;
    status?: 'ACTIVE' | 'EXPIRED' | string;
    tier: PlanTierLevelName;
    tierLabel: string;
    isActive: boolean;
    isTrial: boolean;
    startDate: string;
    expiresAt: string;
    endDate: string;
    price: number;
    currency: string;
    features: string[];
    configuration: PlanVariantConfiguration;
    planVariant?: PlanVariant | null;
    plan?: Plan | null;
    payment?: {
        id: string;
        amount: number;
        currency: string;
        paymentMethod: string;
        transactionId: string;
    } | null;
    payments?: Array<{
        id: string;
        userId: string;
        amount: number;
        currency: string;
        paymentMethod: string;
        transactionId: string;
        tierLevel?: string;
        status: string;
        createdAt: string;
    }>;
}

export interface PurchasedPackage {
    id?: string
    planId?: string
    planVariantId?: string
    planName?: string
    packageName?: string
    tier?: string
    billingCycle?: BillingCycle
    status?: 'active' | 'cancelled' | 'expired'
    expiresAt?: string
}


// ---------------------------------------------------------------------------
// Business catalog and campaigns
// ---------------------------------------------------------------------------

export type ContentStatus =
    | 'draft'
    | 'submitted'
    | 'under_review'
    | 'changes_required'
    | 'approved'
    | 'scheduled'
    | 'active'
    | 'paused'
    | 'completed'
    | 'rejected'
    | 'expired'

export type CampaignContentType = 'PRODUCT' | 'SERVICE' | 'COUPON' | 'OFFER' | 'COLLECTION'
export type CampaignPlacement = 'HIGH_STREET' | 'GROUP' | 'INDEPENDENT'
export type CampaignStatus =
    | 'pending'
    | 'scheduled'
    | 'active'
    | 'paused'
    | 'completed'
    | 'cancelled'
    | 'rejected'
    | 'changes_required'

export interface CampaignInstructionStep {
    title: string
    body: string
}

export interface CampaignCollectionItem {
    id?: string
    campaignId?: string
    includedCampaignId: string
    position?: number
    includedCampaign?: {
        id: string
        slug: string
        name: string
        title: string
        contentType: string
        status: string
        imageUrl?: string | null
        shortDescription?: string
        ctaLabel?: string
        destinationUrl?: string | null
        externalCouponCode?: string | null
    }
}

export interface Campaign {
    id: string
    slug: string
    name: string
    campaignType: 'BUSINESS' | 'GROUP'
    contentType: CampaignContentType
    placement: CampaignPlacement
    businessId: string
    business?: { id: string; name: string; logoUrl?: string | null } | null
    highStreetId?: string | null
    highStreet?: { id: string; name: string; slug: string } | null
    status: CampaignStatus
    title: string
    shortDescription: string
    imageUrl?: string | null
    imageUrls?: string[]
    mediaType?: string
    destinationType: string
    destinationUrl?: string | null
    ctaLabel: string
    ctaType: CTAType
    category?: string | null
    duration?: string | null
    externalCouponCode?: string | null
    offerType?: string | null
    price?: number | null
    originalPrice?: number | null
    terms?: string | null
    validityNotes?: string | null
    startDate?: string | null
    endDate?: string | null
    submittedAt?: string | null
    reviewedAt?: string | null
    reviewNotes?: string | null
    approvedAt?: string | null
    pausedAt?: string | null
    pausedReason?: string | null
    completedAt?: string | null
    cancelledAt?: string | null
    steps?: CampaignInstructionStep[]
    collectionItems?: CampaignCollectionItem[]
    rotatorItems?: Array<Record<string, unknown>>
    createdAt: string
    updatedAt: string
    performance?: {
        impressions: number
        views: number
        clicks: number
        leads: number
    }
}

export interface Group {
    id: string
    slug: string
    name: string
    description: string
    imageUrl?: string | null
    highStreet?: { id: string; name: string; slug: string } | null
    status: string
    memberCount?: number
    campaignCount?: number
    rotatorCount?: number
    memberships?: Array<Record<string, unknown>>
    _count?: {
        memberships?: number
        campaigns?: number
        rotators?: number
    }
}

export interface NotificationItem {
    id: string
    userId: string
    type: string
    title: string
    body?: string | null
    link?: string | null
    readAt?: string | null
    createdAt: string
}

export interface BusinessMe {
    id: string
    name: string
    description: string
    contactEmail: string
    contactPhone?: string | null
    address?: string | null
    ownerName?: string
    borough?: string | null
    city?: string | null
    postcode?: string | null
    highStreetId?: string | null
    highStreet?: { id: string; name: string; city?: string | null } | null
    plan: string
    subscriptionStatus: string
    status: string
}

export interface AdminBusiness extends BusinessMe {
    logoUrl?: string | null
    user?: { id: string; name?: string; email: string; role: string }
    campaigns?: Campaign[]
    _count?: {
        campaigns: number
    }
}
