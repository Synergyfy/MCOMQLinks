import { api, apiUpload } from './apiClient'
import type {
    BusinessMe,
    Campaign,
    CampaignPlacement,
    CampaignContentType,
    Group,
} from '../types'

export interface NotificationListResponse {
    id: string
    title: string
    body?: string | null
    readAt?: string | null
    link?: string | null
    createdAt: string
}

export interface CampaignInput {
    name: string
    contentType: CampaignContentType
    placement: CampaignPlacement
    title?: string
    category?: string
    duration?: string
    description?: string
    imageUrl?: string
    imageUrls?: string[]
    destinationType?: string
    destinationUrl?: string
    ctaLabel?: string
    ctaType?: string
    externalCouponCode?: string
    offerType?: string
    price?: number
    originalPrice?: number
    terms?: string
    validityNotes?: string
    instructions?: Array<{ title: string; body: string }>
    includedCampaignIds?: string[]
    startDate?: string
    endDate?: string
}

export interface CampaignLocationHighStreet {
    id: string
    name: string
    slug: string
    status: string
    campaignCount: number
    pendingCount: number
}

export interface CampaignLocationBorough {
    name: string
    campaignCount: number
    pendingCount: number
    highStreets: CampaignLocationHighStreet[]
}

export interface CampaignLocationCity {
    name: string
    campaignCount: number
    pendingCount: number
    boroughs: CampaignLocationBorough[]
}

export interface CampaignLocationTree {
    cities: CampaignLocationCity[]
    totals: {
        cities: number
        highStreets: number
        campaignCount: number
        pendingCount: number
    }
}

export interface CampaignLocationDetail {
    highStreet: {
        id: string
        name: string
        slug: string
        city?: string | null
        borough?: string | null
        postcode?: string | null
        status: string
        isActive: boolean
    }
    active: Campaign[]
    pending: Campaign[]
    counts: { active: number; pending: number }
}

export const coreApi = {
    me: () => api.get<BusinessMe>('/businesses/me'),
    uploads: {
        image: (file: File) => {
            const formData = new FormData()
            formData.append('file', file)
            return apiUpload<{ id?: string; url: string }>('/uploads', formData)
        },
    },
    updateMe: (data: Partial<BusinessMe>) =>
        api.patch<BusinessMe>('/businesses/me', data),
    syncFromCentral: () =>
        api.post<BusinessMe>('/businesses/me/sync-from-central', {}),

    campaigns: {
        list: () =>
            api.get<{ campaigns: Campaign[]; collectionEligible: Campaign[] }>(
                '/businesses/me/campaigns',
            ),
        get: (id: string) =>
            api.get<Campaign>(`/businesses/me/campaigns/${id}`),
        create: (data: CampaignInput) =>
            api.post<Campaign>('/businesses/me/campaigns', data),
        update: (id: string, data: Partial<CampaignInput>) =>
            api.patch<Campaign>(`/businesses/me/campaigns/${id}`, data),
        cancel: (id: string) =>
            api.post<Campaign>(`/businesses/me/campaigns/${id}/cancel`, {}),
        preview: (id: string) =>
            api.get<Record<string, unknown>>(
                `/businesses/me/campaigns/${id}/preview`,
            ),
        qr: (id: string) =>
            api.get<{
                link: string
                placement: string
                ready: boolean
                message: string | null
                publicCode: string | null
                qrId: string | null
                qr: {
                    id: string
                    publicCode: string
                    publicUrl: string
                    artworkPath: string
                    artworkPngPath: string
                    status: string
                    scanCount: number
                    lastScanAt: string | null
                } | null
            }>(`/businesses/me/campaigns/${id}/qr`),
        eligibleForCollection: () =>
            api.get<Campaign[]>(
                '/businesses/me/campaigns/eligible-for-collection',
            ),
    },

    groups: {
        list: () => api.get<Group[]>('/public/groups'),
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
    approvals: {
        list: (status?: string) =>
            api.get<Array<Record<string, unknown>>>(
                `/admin/approvals${status ? `?status=${status}` : ''}`,
            ),
    },
    campaigns: {
        list: (filters: Record<string, string | undefined> = {}) => {
            const params = new URLSearchParams()
            Object.entries(filters).forEach(([key, value]) => {
                if (value) params.set(key, value)
            })
            const query = params.toString()
            return api.get<Campaign[]>(
                `/admin/campaigns${query ? `?${query}` : ''}`,
            )
        },
        create: (data: CampaignInput & { businessId: string }) =>
            api.post<Campaign>('/admin/campaigns', data),
        get: (id: string) =>
            api.get<Campaign>(`/admin/campaigns/${id}`),
        update: (id: string, data: Partial<CampaignInput>) =>
            api.patch<Campaign>(`/admin/campaigns/${id}`, data),
        locations: () =>
            api.get<CampaignLocationTree>('/admin/campaigns/locations'),
        locationDetail: (highStreetId: string) =>
            api.get<CampaignLocationDetail>(
                `/admin/campaigns/locations/${encodeURIComponent(highStreetId)}`,
            ),
        bulkApprove: (data: {
            highStreetId: string
            campaignIds?: string[]
            notes?: string
        }) =>
            api.post<{
                approved: number
                active: number
                scheduled: number
                skipped: number
                campaignIds: string[]
            }>('/admin/campaigns/bulk-approve', data),
        approve: (id: string, notes?: string) =>
            api.post<Campaign>(`/admin/campaigns/${id}/approve`, { notes }),
        reject: (id: string, notes?: string) =>
            api.post<Campaign>(`/admin/campaigns/${id}/reject`, { notes }),
        requestChanges: (id: string, notes?: string) =>
            api.post<Campaign>(`/admin/campaigns/${id}/request-changes`, {
                notes,
            }),
        pause: (id: string, reason?: string) =>
            api.post<Campaign>(`/admin/campaigns/${id}/pause`, { reason }),
        resume: (id: string) =>
            api.post<Campaign>(`/admin/campaigns/${id}/resume`, {}),
        complete: (id: string) =>
            api.post<Campaign>(`/admin/campaigns/${id}/complete`, {}),
        cancel: (id: string) =>
            api.post<Campaign>(`/admin/campaigns/${id}/cancel`, {}),
    },
    highStreets: {
        list: () =>
            api.get<Array<Record<string, unknown>>>('/admin/high-streets'),
        get: (id: string) =>
            api.get<Record<string, unknown>>(`/admin/high-streets/${id}`),
        ensureRotator: (id: string) =>
            api.post(`/admin/high-streets/${id}/rotator`, {}),
        eligibleCampaigns: (id: string) =>
            api.get<{ campaigns: Array<Record<string, unknown>> }>(
                `/admin/high-streets/${id}/eligible-content`,
            ),
    },
    rotators: {
        get: (id: string) =>
            api.get<Record<string, unknown>>(`/admin/rotators/${id}`),
        update: (id: string, data: Record<string, unknown>) =>
            api.patch(`/admin/rotators/${id}`, data),
        addItem: (id: string, campaignId: string) =>
            api.post(`/admin/rotators/${id}/items`, { campaignId }),
        addItems: (id: string, campaignIds: string[]) =>
            api.post(`/admin/rotators/${id}/items/bulk`, { campaignIds }),
        updateItem: (
            id: string,
            itemId: string,
            data: Record<string, unknown>,
        ) => api.patch(`/admin/rotators/${id}/items/${itemId}`, data),
        removeItem: (id: string, itemId: string) =>
            api.delete(`/admin/rotators/${id}/items/${itemId}`),
        reorderItems: (id: string, items: Array<{ id: string; position: number }>) =>
            api.post(`/admin/rotators/${id}/items/reorder`, { items }),
        activate: (id: string) =>
            api.post(`/admin/rotators/${id}/activate`, {}),
        pause: (id: string, reason?: string) =>
            api.post(`/admin/rotators/${id}/pause`, { reason }),
        resume: (id: string) =>
            api.post(`/admin/rotators/${id}/resume`, {}),
        close: (id: string) =>
            api.post(`/admin/rotators/${id}/close`, {}),
        preview: (id: string, count = 8) =>
            api.post(`/admin/rotators/${id}/preview`, { count }),
    },
}
