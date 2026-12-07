import { apiRequest } from './apiClient'
import type { Offer } from '../types'

export interface PublicRotatorItem {
    rotatorItemId: string
    promotionalItemId: string
    businessId: string | null
    businessName: string
    businessLogoUrl: string | null
    brandId: string | null
    brandName: string | null
    groupId: string | null
    campaignId: string | null
    campaignType: string | null
    ownerType: 'BUSINESS' | 'BRAND'
    itemType: string
    title: string
    description: string
    imageUrl: string | null
    mediaType: string
    destinationType: string
    destinationUrl: string | null
    ctaLabel: string
    ctaType: string
    isPremium: boolean
    disclosure: string | null
    startDate: string | null
    endDate: string | null
}

export interface HighStreetSummary {
    id: string
    highStreetId: string
    slug: string
    name: string
    campaignName: string
    city: string | null
    borough: string | null
    postcode: string | null
    status: string
    isActive: boolean
    scope: string
}

export interface HighStreetRotatorSummary {
    id: string
    slug: string
    name: string
    strategy: string
    status: string
}

export interface HighStreetFallback {
    type: 'default' | 'link' | 'expired'
    url?: string
    message?: string
}

export interface HighStreetNextResponse {
    highStreet: HighStreetSummary
    rotator: HighStreetRotatorSummary | null
    item: PublicRotatorItem
    totalEligible: number
    fallback: HighStreetFallback
}

export interface HighStreetExperience {
    highStreet: HighStreetSummary
    rotator: HighStreetRotatorSummary | null
    items: PublicRotatorItem[]
    fallback: HighStreetFallback
}

export type RotatorContextType =
    | 'HIGH_STREET'
    | 'GROUP'
    | 'BUSINESS_CAMPAIGN'
    | 'BRAND'

export interface RotatorContextSummary {
    type: RotatorContextType
    id: string
    slug: string
    name: string
    campaignName: string
    status: string
    city: string | null
    borough: string | null
    postcode: string | null
    scope: string
    disclosure: string | null
}

export interface RotatorNextResponse {
    context: RotatorContextSummary
    rotator: HighStreetRotatorSummary | null
    item: PublicRotatorItem
    totalEligible: number
    fallback: HighStreetFallback
}

export type StorefrontContext = 'high-street' | 'group' | 'business' | 'brand'

function contextFromHighStreet(
    highStreet: HighStreetSummary,
): RotatorContextSummary {
    return {
        type: 'HIGH_STREET',
        id: highStreet.highStreetId ?? highStreet.id,
        slug: highStreet.slug,
        name: highStreet.name,
        campaignName: highStreet.campaignName,
        status: highStreet.status,
        city: highStreet.city,
        borough: highStreet.borough,
        postcode: highStreet.postcode,
        scope: highStreet.scope,
        disclosure: null,
    }
}

/**
 * Phase 2 server-driven rotator delivery. Every call advances the configured
 * strategy and records an impression server-side, so weights and scarcity are
 * enforced consistently across devices.
 */
export async function fetchHighStreetNext(
    idOrSlug: string,
    sessionId?: string,
    attributionToken?: string,
): Promise<HighStreetNextResponse> {
    const params = new URLSearchParams()
    if (sessionId) params.set('sessionId', sessionId)
    if (attributionToken) params.set('a', attributionToken)
    const suffix = params.toString() ? `?${params.toString()}` : ''
    return apiRequest<HighStreetNextResponse>(
        `/h/${encodeURIComponent(idOrSlug)}${suffix}`,
    )
}

export async function fetchHighStreetItems(
    idOrSlug: string,
): Promise<HighStreetExperience> {
    return apiRequest<HighStreetExperience>(
        `/h/${encodeURIComponent(idOrSlug)}/items`,
    )
}

/**
 * Unified Phase 3 storefront fetch. High Street keeps its existing endpoint
 * contract; group, business and brand campaigns return a generic context.
 */
export async function fetchRotatorNext(
    context: StorefrontContext,
    idOrSlug: string,
    sessionId?: string,
    attributionToken?: string,
): Promise<RotatorNextResponse> {
    const params = new URLSearchParams()
    if (sessionId) params.set('sessionId', sessionId)
    if (attributionToken) params.set('a', attributionToken)
    const suffix = params.toString() ? `?${params.toString()}` : ''

    if (context === 'high-street') {
        const response = await fetchHighStreetNext(idOrSlug, sessionId, attributionToken)
        return {
            context: contextFromHighStreet(response.highStreet),
            rotator: response.rotator,
            item: response.item,
            totalEligible: response.totalEligible,
            fallback: response.fallback,
        }
    }

    const prefix =
        context === 'group' ? 'g' : context === 'business' ? 'c' : 'b'
    return apiRequest<RotatorNextResponse>(
        `/${prefix}/${encodeURIComponent(idOrSlug)}${suffix}`,
    )
}

export async function fetchPublicOffer(id: string): Promise<any> {
    return apiRequest<any>(`/offers/${encodeURIComponent(id)}`)
}

/**
 * Maps the Phase 2 public rotator item to the existing storefront card/CTA
 * shape. The promotional item is the canonical claim/redeem identifier.
 */
export function toStorefrontOffer(
    item: PublicRotatorItem,
    context: RotatorContextSummary | HighStreetSummary,
): Offer {
    const contextId =
        'type' in context ? context.id : (context.highStreetId ?? context.id)
    const contextSlug = context.slug
    return {
        id: item.promotionalItemId,
        businessId: item.businessId ?? undefined,
        businessName: item.businessName,
        businessLogoUrl: item.businessLogoUrl,
        headline: item.title,
        description: item.description,
        mediaType: item.mediaType === 'video' ? 'video' : 'image',
        imageUrl:
            item.imageUrl ??
            'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&h=400&fit=crop',
        ctaType: item.ctaType as Offer['ctaType'],
        ctaLabel: item.ctaLabel,
        leadDestination: item.destinationUrl ?? undefined,
        redirectUrl: item.destinationUrl ?? undefined,
        isPremium: item.isPremium,
        status: 'approved',
        visibility:
            'scope' in context && context.scope === 'national'
                ? 'national'
                : 'hyperlocal',
        startDate: item.startDate ?? new Date().toISOString(),
        endDate: item.endDate ?? new Date('2099-12-31').toISOString(),
        highStreetId: contextId,
        highStreetSlug: contextSlug,
        rotatorItemId: item.rotatorItemId,
        promotionalItemId: item.promotionalItemId,
        disclosure: item.disclosure,
    }
}
