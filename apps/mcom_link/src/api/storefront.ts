import { apiRequest } from './apiClient'
import type { Campaign, Offer } from '../types'

export interface PublicRotatorItem {
    rotatorItemId: string
    campaignId: string
    campaignSlug: string
    businessId: string | null
    businessName: string
    businessLogoUrl: string | null
    highStreetId: string | null
    campaignType: string | null
    contentType: string
    placement: string
    title: string
    description: string
    category: string | null
    duration: string | null
    imageUrl: string | null
    imageUrls: string[]
    mediaType: string
    destinationType: string
    destinationUrl: string | null
    ctaLabel: string
    ctaType: string
    externalCouponCode: string | null
    instructions: Array<{ title: string; body: string }>
    isPremium: boolean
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

export interface RotatorContextSummary {
    type: 'HIGH_STREET'
    id: string
    slug: string
    name: string
    campaignName: string
    status: string
    city: string | null
    borough: string | null
    postcode: string | null
    scope: string
    disclosure: null
}

export interface RotatorNextResponse {
    context: RotatorContextSummary
    rotator: HighStreetRotatorSummary | null
    item: PublicRotatorItem
    totalEligible: number
    fallback: HighStreetFallback
}

export type StorefrontContext = 'high-street'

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

export async function fetchRotatorNext(
    _context: StorefrontContext,
    idOrSlug: string,
    sessionId?: string,
    attributionToken?: string,
): Promise<RotatorNextResponse> {
    const response = await fetchHighStreetNext(
        idOrSlug,
        sessionId,
        attributionToken,
    )
    return {
        context: contextFromHighStreet(response.highStreet),
        rotator: response.rotator,
        item: response.item,
        totalEligible: response.totalEligible,
        fallback: response.fallback,
    }
}

export async function fetchPublicCampaign(slug: string): Promise<any> {
    return apiRequest<any>(`/campaigns/${encodeURIComponent(slug)}`)
}

export async function fetchPublicCollection(slug: string): Promise<{
    campaign: Record<string, unknown>
    items: Array<Record<string, unknown>>
}> {
    return apiRequest(`/i/${encodeURIComponent(slug)}`)
}

/**
 * Maps the public rotator item to the existing storefront card/CTA shape.
 */
export function toStorefrontOffer(
    item: PublicRotatorItem,
    context: RotatorContextSummary | HighStreetSummary,
): Offer {
    const contextId =
        'type' in context ? context.id : (context.highStreetId ?? context.id)
    const contextSlug = context.slug
    return {
        id: item.campaignId,
        businessId: item.businessId ?? undefined,
        businessName: item.businessName,
        businessLogoUrl: item.businessLogoUrl,
        headline: item.title,
        description: item.description,
        mediaType: item.mediaType === 'video' ? 'video' : 'image',
        imageUrl:
            item.imageUrl ??
            'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&h=400&fit=crop',
        imageUrls:
            Array.isArray(item.imageUrls) && item.imageUrls.length
                ? item.imageUrls
                : item.imageUrl
                  ? [item.imageUrl]
                  : [],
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
        campaignId: item.campaignId,
        campaignSlug: item.campaignSlug,
        contentType: item.contentType,
        placement: item.placement,
        category: item.category,
        duration: item.duration,
        externalCouponCode: item.externalCouponCode,
        instructions: item.instructions,
        disclosure: null,
    }
}

export function campaignToOffer(campaign: Campaign): Offer {
    return {
        id: campaign.id,
        businessId: campaign.businessId,
        businessName: campaign.business?.name ?? 'MCOMLINKS',
        businessLogoUrl: campaign.business?.logoUrl ?? null,
        headline: campaign.title,
        description:
            campaign.shortDescription ||
            (campaign as unknown as { description?: string }).description ||
            '',
        mediaType:
            campaign.mediaType === 'video' ? 'video' : 'image',
        imageUrl:
            campaign.imageUrl ??
            'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&h=400&fit=crop',
        imageUrls:
            Array.isArray(campaign.imageUrls) && campaign.imageUrls.length
                ? campaign.imageUrls
                : campaign.imageUrl
                  ? [campaign.imageUrl]
                  : [],
        ctaType: campaign.ctaType,
        ctaLabel: campaign.ctaLabel,
        leadDestination: campaign.destinationUrl ?? undefined,
        redirectUrl: campaign.destinationUrl ?? undefined,
        isPremium: false,
        status: 'approved',
        visibility: 'hyperlocal',
        startDate: campaign.startDate ?? new Date().toISOString(),
        endDate: campaign.endDate ?? new Date('2099-12-31').toISOString(),
        campaignId: campaign.id,
        campaignSlug: campaign.slug,
        contentType: campaign.contentType,
        placement: campaign.placement,
        category: campaign.category,
        duration: campaign.duration,
        externalCouponCode: campaign.externalCouponCode,
        instructions: campaign.steps,
        disclosure: null,
    }
}
