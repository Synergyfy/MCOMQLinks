export type CTAType = 'claim' | 'redeem' | 'redirect'
export type Season = 'all' | 'winter' | 'spring' | 'summer' | 'autumn'
export type OfferStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'expired'

export interface Offer {
    id: string
    businessName: string
    headline: string
    description: string
    mediaType: 'image' | 'video'
    imageUrl: string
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

export interface AgentProfile {
    id: string;
    name: string;
    email: string;
    role: 'Field Agent' | 'Senior Account Manager';
    avatarUrl?: string;
}

export interface AgentPortfolio {
    agentId: string;
    businessIds: string[];
    targets: {
        newBusinesses: number;
        newBusinessesGoal: number;
        activeOffers: number;
        activeOffersGoal: number;
    };
}

export interface CommLog {
    id: string;
    businessId: string;
    date: string;
    note: string;
    type: 'call' | 'meeting' | 'email';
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
        maxListings?: number;
        maxOffers?: number;
        maxLocations?: number;
        maxActiveCampaigns?: number;
        allowProductListing?: boolean;
        allowServiceListing?: boolean;
        maxProducts?: number;
        maxServices?: number;
        maxGiftCardTemplates?: number;
        maxCouponTemplates?: number;
        maxLoyaltyPrograms?: number;
        maxImagesPerListing?: number;
        featuredListingAllowance?: number;
        allowNearbyExpansion?: boolean;
        allowNationalNetwork?: boolean;
        [key: string]: any;
    };
    featureFlags: {
        priorityInSearch?: boolean;
        priorityBoost?: boolean;
        advancedAnalytics?: boolean;
        dedicatedSupport?: boolean;
        allowCustomBranding?: boolean;
        allowGroupCreation?: boolean;
        allowThirdPartyPromotion?: boolean;
        allowAutoRollover?: boolean;
        allowExpoAccess?: boolean;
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
// Phase 1: core foundation (business catalog, promotions, workflow)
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

export type ItemType = 'PRODUCT' | 'SERVICE' | 'OFFER' | 'COUPON' | 'ANNOUNCEMENT'
export type AssignmentRole = 'ACCOUNT_MANAGER' | 'AGENT'

export interface BusinessAssignment {
    id: string
    businessId: string
    userId: string
    role: AssignmentRole
    isPrimary: boolean
    active: boolean
    user?: { id: string; name?: string; email: string; role: string }
    business?: { id: string; name: string }
}

export interface BusinessProduct {
    id: string
    businessId: string
    name: string
    description: string
    category?: string | null
    price?: number | null
    imageUrl?: string | null
    status: ContentStatus
    createdAt: string
    updatedAt: string
}

export interface BusinessService extends BusinessProduct {
    duration?: string | null
}

export interface PromotionalOfferDetail {
    id?: string
    price?: number | null
    terms?: string | null
    redemptionInstructions?: string | null
    validityNotes?: string | null
}

export interface Coupon {
    id?: string
    code: string
    maxRedemptions?: number | null
    perCustomerLimit?: number | null
    terms?: string | null
}

export interface PromotionalItem {
    id: string
    businessId: string
    itemType: ItemType
    title: string
    shortDescription: string
    imageUrl?: string | null
    mediaType: string
    destinationType: string
    destinationUrl?: string | null
    ctaLabel: string
    ctaType: CTAType
    status: ContentStatus
    startDate: string
    endDate?: string | null
    submittedAt?: string | null
    approvedAt?: string | null
    rejectionReason?: string | null
    changesRequested?: string | null
    createdAt: string
    updatedAt: string
    offerDetail?: PromotionalOfferDetail | null
    coupon?: Coupon | null
    business?: { id: string; name: string }
}

export interface CampaignRequest {
    id: string
    businessId: string
    title: string
    objective: string
    audience?: string | null
    highStreetId?: string | null
    requestedStartDate?: string | null
    requestedEndDate?: string | null
    budget?: number | null
    notes?: string | null
    status: string
    adminNotes?: string | null
    submittedAt?: string | null
    decidedAt?: string | null
    createdAt: string
    business?: { id: string; name: string }
}

export interface TaskSubmission {
    id: string
    taskId: string
    submittedById?: string | null
    notes?: string | null
    assetUrl?: string | null
    status: string
    reviewNotes?: string | null
    createdAt: string
}

export interface TaskItem {
    id: string
    businessId?: string | null
    createdById?: string | null
    assignedToId?: string | null
    title: string
    description: string
    type: string
    priority: string
    status: string
    dueAt?: string | null
    acceptedAt?: string | null
    submittedAt?: string | null
    reviewNotes?: string | null
    completedAt?: string | null
    createdAt: string
    business?: { id: string; name: string } | null
    assignedTo?: { id: string; name?: string; email: string; role: string } | null
    submissions?: TaskSubmission[]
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
    assignments?: BusinessAssignment[]
}

export interface AdminBusiness extends BusinessMe {
    logoUrl?: string | null
    user?: { id: string; name?: string; email: string; role: string }
    assignments?: BusinessAssignment[]
    products?: BusinessProduct[]
    services?: BusinessService[]
    promotionalItems?: PromotionalItem[]
    campaignRequests?: CampaignRequest[]
    tasks?: TaskItem[]
    _count?: {
        products: number
        services: number
        promotionalItems: number
        campaignRequests: number
        tasks?: number
    }
}
