import { api } from './apiClient'
import type {
    BusinessMe,
    BusinessProduct,
    BusinessService,
    CampaignRequest,
    ContentStatus,
    PromotionalItem,
    PromotionVersion,
} from '../types'

export interface NotificationListResponse {
    id: string
    title: string
    body?: string | null
    readAt?: string | null
    link?: string | null
    createdAt: string
}

export const coreApi = {
    me: () => api.get<BusinessMe>('/businesses/me'),
    updateMe: (data: Partial<BusinessMe>) =>
        api.patch<BusinessMe>('/businesses/me', data),
    syncFromCentral: () =>
        api.post<BusinessMe>('/businesses/me/sync-from-central', {}),

    products: {
        list: (businessId?: string) =>
            api.get<BusinessProduct[]>(
                `/businesses/me/products${businessId ? `?businessId=${businessId}` : ''}`,
            ),
        create: (data: Partial<BusinessProduct> & { businessId?: string }) =>
            api.post<BusinessProduct>('/businesses/me/products', data),
        update: (id: string, data: Partial<BusinessProduct>) =>
            api.patch<BusinessProduct>(`/businesses/me/products/${id}`, data),
        remove: (id: string) =>
            api.delete<{ deleted: boolean }>(`/businesses/me/products/${id}`),
    },

    services: {
        list: (businessId?: string) =>
            api.get<BusinessService[]>(
                `/businesses/me/services${businessId ? `?businessId=${businessId}` : ''}`,
            ),
        create: (data: Partial<BusinessService> & { businessId?: string }) =>
            api.post<BusinessService>('/businesses/me/services', data),
        update: (id: string, data: Partial<BusinessService>) =>
            api.patch<BusinessService>(`/businesses/me/services/${id}`, data),
        remove: (id: string) =>
            api.delete<{ deleted: boolean }>(`/businesses/me/services/${id}`),
    },

    promotions: {
        list: (businessId?: string, status?: string) => {
            const params = new URLSearchParams()
            if (businessId) params.set('businessId', businessId)
            if (status) params.set('status', status)
            const query = params.toString()
            return api.get<PromotionalItem[]>(
                `/businesses/me/promotions${query ? `?${query}` : ''}`,
            )
        },
        create: (data: Record<string, unknown>) =>
            api.post<PromotionalItem>('/businesses/me/promotions', data),
        update: (id: string, data: Record<string, unknown>) =>
            api.patch<PromotionalItem>(`/businesses/me/promotions/${id}`, data),
        remove: (id: string) =>
            api.delete<{ deleted: boolean }>(`/businesses/me/promotions/${id}`),
        submit: (id: string) =>
            api.post<PromotionalItem>(
                `/businesses/me/promotions/${id}/submit`,
                {},
            ),
        history: (id: string) =>
            api.get<{ currentVersion: number; versions: PromotionVersion[] }>(
                `/businesses/me/promotions/${id}/history`,
            ),
        setParticipation: (id: string, interested: boolean) =>
            api.post<PromotionalItem>(
                `/businesses/me/promotions/${id}/participation`,
                { interested },
            ),
    },

    participation: () =>
        api.get<{
            highStreet: {
                id: string
                slug?: string
                name: string
                city?: string | null
                borough?: string | null
                postcode?: string | null
                status: string
            } | null
            rotator: {
                id: string
                slug: string
                name: string
                status: string
                strategy: string
            } | null
            groups: Array<{ id: string; name: string; status: string }>
            contentByStatus: Record<string, number>
            items: Array<{
                id: string
                title: string
                itemType: string
                status: ContentStatus
                version: number
                participationInterest: boolean
                participationUpdatedAt?: string | null
                endDate?: string | null
                inclusion: {
                    rotatorItemId: string
                    status: string
                    position: number
                    weight: number
                    priority: number
                    startDate?: string | null
                    endDate?: string | null
                    scarcityLimit?: number | null
                    deliveredCount: number
                    claimCount: number
                    pausedAt?: string | null
                    pauseReason?: string | null
                } | null
            }>
            performance: {
                impressions: number
                views: number
                clicks: number
                claims: number
                byRotator: Array<{
                    rotatorId: string
                    name: string
                    impressions: number
                    clicks: number
                    claims: number
                }>
            }
            notes: string
        }>('/businesses/me/participation'),

    campaignRequests: {
        list: (businessId?: string) =>
            api.get<CampaignRequest[]>(
                `/businesses/me/campaign-requests${businessId ? `?businessId=${businessId}` : ''}`,
            ),
        create: (data: Record<string, unknown>) =>
            api.post<CampaignRequest>('/businesses/me/campaign-requests', data),
        update: (id: string, data: Record<string, unknown>) =>
            api.patch<CampaignRequest>(
                `/businesses/me/campaign-requests/${id}`,
                data,
            ),
        submit: (id: string) =>
            api.post<CampaignRequest>(
                `/businesses/me/campaign-requests/${id}/submit`,
                {},
            ),
        cancel: (id: string) =>
            api.post<CampaignRequest>(
                `/businesses/me/campaign-requests/${id}/cancel`,
                {},
            ),
    },

    notifications: {
        list: () => api.get<NotificationListResponse[]>('/notifications'),
    },
}

export const adminApi = {
    businesses: {
        list: (search?: string, status?: string) => {
            const params = new URLSearchParams()
            if (search) params.set('search', search)
            if (status) params.set('status', status)
            const query = params.toString()
            return api.get<
                Array<BusinessMe & { _count?: Record<string, number> }>
            >(`/admin/businesses${query ? `?${query}` : ''}`)
        },
        get: (id: string) => api.get<BusinessMe>(`/admin/businesses/${id}`),
        update: (id: string, data: Record<string, unknown>) =>
            api.patch<BusinessMe>(`/admin/businesses/${id}`, data),
    },
    products: {
        list: (status?: string) =>
            api.get<BusinessProduct[]>(
                `/admin/products${status ? `?status=${status}` : ''}`,
            ),
        setStatus: (id: string, status: ContentStatus) =>
            api.patch<BusinessProduct>(`/admin/products/${id}/status`, {
                status,
            }),
    },
    services: {
        list: (status?: string) =>
            api.get<BusinessService[]>(
                `/admin/services${status ? `?status=${status}` : ''}`,
            ),
        setStatus: (id: string, status: ContentStatus) =>
            api.patch<BusinessService>(`/admin/services/${id}/status`, {
                status,
            }),
    },
    promotions: {
        list: (status?: string, businessId?: string) => {
            const params = new URLSearchParams()
            if (status) params.set('status', status)
            if (businessId) params.set('businessId', businessId)
            const query = params.toString()
            return api.get<PromotionalItem[]>(
                `/admin/promotions${query ? `?${query}` : ''}`,
            )
        },
        decide: (id: string, status: string, notes?: string) =>
            api.post<PromotionalItem>(`/admin/promotions/${id}/decision`, {
                status,
                notes,
            }),
        pause: (id: string, reason?: string) =>
            api.post<PromotionalItem>(`/admin/promotions/${id}/pause`, {
                reason,
            }),
        resume: (id: string) =>
            api.post<PromotionalItem>(`/admin/promotions/${id}/resume`, {}),
    },
    approvals: {
        list: (status?: string) =>
            api.get<Array<Record<string, unknown>>>(
                `/admin/approvals${status ? `?status=${status}` : ''}`,
            ),
    },
    campaignRequests: {
        list: (status?: string) =>
            api.get<CampaignRequest[]>(
                `/admin/campaign-requests${status ? `?status=${status}` : ''}`,
            ),
        decide: (id: string, status: string, notes?: string) =>
            api.post<CampaignRequest>(
                `/admin/campaign-requests/${id}/decision`,
                { status, notes },
            ),
    },
    auditLogs: {
        list: (businessId?: string, entityType?: string) => {
            const params = new URLSearchParams()
            if (businessId) params.set('businessId', businessId)
            if (entityType) params.set('entityType', entityType)
            const query = params.toString()
            return api.get<Array<Record<string, unknown>>>(
                `/admin/audit-logs${query ? `?${query}` : ''}`,
            )
        },
    },
}
