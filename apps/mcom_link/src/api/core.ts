import { api } from './apiClient'
import type {
    BusinessMe,
    BusinessProduct,
    BusinessService,
    CampaignRequest,
    ContentStatus,
    PromotionalItem,
    TaskItem,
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
    },

    participation: () =>
        api.get<{
            highStreet: { id: string; name: string; city?: string | null; status: string } | null
            groups: Array<{ id: string; name: string; status: string }>
            assignments: Array<{
                id: string
                role: string
                isPrimary: boolean
                user?: { id: string; name?: string; email: string; role: string }
            }>
            contentByStatus: Record<string, number>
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

export const workflowApi = {
    tasks: {
        list: (status?: string) =>
            api.get<TaskItem[]>(
                `/workspace/tasks${status ? `?status=${status}` : ''}`,
            ),
        accept: (id: string) =>
            api.post<TaskItem>(`/workspace/tasks/${id}/accept`, {}),
        submit: (id: string, data: { notes?: string; assetUrl?: string }) =>
            api.post<TaskItem>(`/workspace/tasks/${id}/submit`, data),
        review: (id: string, decision: string, notes?: string) =>
            api.post<TaskItem>(`/workspace/tasks/${id}/review`, {
                decision,
                notes,
            }),
    },
    businesses: {
        list: () => api.get<BusinessMe[]>('/workspace/businesses'),
        get: (id: string) => api.get<BusinessMe>(`/workspace/businesses/${id}`),
    },
    performance: () =>
        api.get<{
            businesses: number
            pendingPromotions: number
            openTasks: number
            pendingCampaignRequests: number
        }>('/workspace/performance'),
}

export const adminApi = {
    businesses: {
        list: (search?: string, status?: string) => {
            const params = new URLSearchParams()
            if (search) params.set('search', search)
            if (status) params.set('status', status)
            const query = params.toString()
            return api.get<
                Array<
                    BusinessMe & {
                        assignments?: Array<{
                            id: string
                            role: string
                            isPrimary: boolean
                            user?: { id: string; name?: string; email: string }
                        }>
                        _count?: Record<string, number>
                    }
                >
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
    assignments: {
        list: (businessId?: string) =>
            api.get<
                Array<{
                    id: string
                    businessId: string
                    userId: string
                    role: string
                    isPrimary: boolean
                    active: boolean
                    business?: { id: string; name: string }
                    user?: { id: string; name?: string; email: string; role: string }
                }>
            >(
                `/admin/assignments${businessId ? `?businessId=${businessId}` : ''}`,
            ),
        create: (data: {
            businessId: string
            userId: string
            role: string
            isPrimary?: boolean
        }) => api.post('/admin/assignments', data),
        update: (id: string, data: Record<string, unknown>) =>
            api.patch(`/admin/assignments/${id}`, data),
    },
    users: {
        list: (role?: string) =>
            api.get<
                Array<{ id: string; name?: string; email: string; role: string }>
            >(`/admin/users${role ? `?role=${role}` : ''}`),
    },
    tasks: {
        list: (status?: string) =>
            api.get<TaskItem[]>(
                `/admin/tasks${status ? `?status=${status}` : ''}`,
            ),
        create: (data: Record<string, unknown>) =>
            api.post<TaskItem>('/admin/tasks', data),
        review: (id: string, decision: string, notes?: string) =>
            api.post<TaskItem>(`/admin/tasks/${id}/review`, {
                decision,
                notes,
            }),
    },
    auditLogs: {
        list: (businessId?: string) =>
            api.get<Array<Record<string, unknown>>>(
                `/admin/audit-logs${businessId ? `?businessId=${businessId}` : ''}`,
            ),
    },
}
