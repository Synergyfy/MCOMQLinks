import { api, apiRequest } from './apiClient'
import { USE_MOCK } from './constants'
import { getOfferPool as getMockOfferPool } from '../mock/rotatorEngine'
import type { Offer } from '../types'

export interface StorefrontPool {
    offers: Offer[]
    location: {
        id: string
        name: string
        campaignName: string
    }
    exposureType: string
}

export interface PublicRotatorItem {
    rotatorItemId: string
    promotionalItemId: string
    offerId: string | null
    businessId: string
    businessName: string
    businessLogoUrl: string | null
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

/**
 * Customer storefront data source.
 *
 * Production always uses the backend rotator. The in-browser mock engine is
 * development-only (USE_MOCK is hard-disabled in production builds).
 */
export async function fetchOfferPool(locationId: string): Promise<StorefrontPool> {
    if (USE_MOCK) {
        return (await getMockOfferPool(locationId)) as StorefrontPool
    }

    // Rollback switch: 'single' uses the legacy one-offer endpoint instead of
    // the Phase 2 High Street endpoint.
    const source = import.meta.env.VITE_STOREFRONT_SOURCE || 'backend'
    if (source === 'single') {
        const response = await apiRequest<any>(`/r/${encodeURIComponent(locationId)}`)
        return {
            offers: [response.offer],
            location: response.location,
            exposureType: 'legacy-single',
        }
    }

    return apiRequest<StorefrontPool>(`/r/${encodeURIComponent(locationId)}/pool`)
}

/**
 * Phase 2 server-driven rotator delivery. Every call advances the configured
 * strategy and records an impression server-side, so weights and scarcity are
 * enforced consistently across devices.
 */
export async function fetchHighStreetNext(
    idOrSlug: string,
    sessionId?: string,
): Promise<HighStreetNextResponse> {
    const params = new URLSearchParams()
    if (sessionId) params.set('sessionId', sessionId)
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

export async function trackStorefrontEvent(
    locationId: string,
    offerId: string,
    type: string,
    params: Record<string, string | number | undefined> = {},
): Promise<void> {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
            query.set(key, String(value))
        }
    }
    const suffix = query.toString() ? `?${query.toString()}` : ''
    await api.get(
        `/r/${encodeURIComponent(locationId)}/track/${encodeURIComponent(offerId)}/${type}${suffix}`,
    )
}

/**
 * Maps the Phase 2 public rotator item to the existing storefront card/CTA
 * shape. `offerId` remains the legacy claim/redeem identifier while the
 * rotator context is carried alongside it.
 */
export function toStorefrontOffer(
    item: PublicRotatorItem,
    highStreet: HighStreetSummary,
): Offer {
    return {
        id: item.offerId ?? item.promotionalItemId,
        businessId: item.businessId,
        businessName: item.businessName,
        businessLogoUrl: item.businessLogoUrl,
        headline: item.title,
        description: item.description,
        mediaType: item.mediaType === 'video' ? 'video' : 'image',
        imageUrl: item.imageUrl ?? '',
        ctaType: item.ctaType as Offer['ctaType'],
        ctaLabel: item.ctaLabel,
        leadDestination: item.destinationUrl ?? undefined,
        redirectUrl: item.destinationUrl ?? undefined,
        isPremium: item.isPremium,
        status: 'approved',
        visibility: 'hyperlocal',
        startDate: item.startDate ?? new Date().toISOString(),
        endDate: item.endDate ?? new Date('2099-12-31').toISOString(),
        highStreetId: highStreet.highStreetId,
        highStreetSlug: highStreet.slug,
        rotatorItemId: item.rotatorItemId,
        promotionalItemId: item.promotionalItemId,
    }
}
