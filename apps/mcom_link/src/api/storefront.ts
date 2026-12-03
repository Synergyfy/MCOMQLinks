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
    // the Phase 0 pool endpoint.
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
