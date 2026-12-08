import { api } from './apiClient'
import type { SessionUser } from '../types'

export function getSessionUser(): SessionUser | null {
    try {
        const raw = localStorage.getItem('user')
        return raw ? (JSON.parse(raw) as SessionUser) : null
    } catch {
        return null
    }
}

export function isCustomer(): boolean {
    return getSessionUser()?.role === 'CUSTOMER'
}

export function isBusiness(): boolean {
    return getSessionUser()?.role === 'BUSINESS'
}

export function isAdmin(): boolean {
    return getSessionUser()?.role === 'ADMIN'
}

export function newIdempotencyKey(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        return crypto.randomUUID()
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export const customerApi = {
    me: () => api.get<any>('/customer/me'),
    updateMe: (data: Record<string, unknown>) => api.patch<any>('/customer/me', data),
    dashboard: () => api.get<any>('/customer/dashboard'),
    discover: (page = 1, pageSize = 20) =>
        api.get<any>(`/customer/discover?page=${page}&pageSize=${pageSize}`),
    follows: () => api.get<any>('/customer/follows'),
    discoverGroups: () => api.get<any[]>('/public/groups'),
    followBusiness: (id: string) =>
        api.post<any>(`/customer/follows/businesses/${id}`, {}),
    unfollowBusiness: (id: string) =>
        api.delete<any>(`/customer/follows/businesses/${id}`),
    followGroup: (id: string) =>
        api.post<any>(`/customer/follows/groups/${id}`, {}),
    unfollowGroup: (id: string) =>
        api.delete<any>(`/customer/follows/groups/${id}`),
    activity: (page = 1, pageSize = 20) =>
        api.get<any>(`/customer/activity?page=${page}&pageSize=${pageSize}`),
    consent: () => api.get<any>('/customer/consent'),
    updateConsent: (purpose: string, state: string) =>
        api.put<any>('/customer/consent', { purpose, state }),
    exportData: () => api.get<any>('/customer/data-export'),
    deleteAccount: (confirm: string) =>
        api.delete<any>('/customer/me', { body: JSON.stringify({ confirm }) } as any),
}

export const adminCustomerApi = {    list: (params: { search?: string; status?: string; page?: number; pageSize?: number } = {}) => {
        const query = new URLSearchParams()
        if (params.search) query.set('search', params.search)
        if (params.status) query.set('status', params.status)
        if (params.page) query.set('page', String(params.page))
        if (params.pageSize) query.set('pageSize', String(params.pageSize))
        const suffix = query.toString() ? `?${query.toString()}` : ''
        return api.get<any>(`/admin/customers${suffix}`)
    },
    summary: () => api.get<any>('/admin/customers/summary'),
    get: (id: string) => api.get<any>(`/admin/customers/${id}`),
    setStatus: (id: string, status: string, reason?: string) =>
        api.patch<any>(`/admin/customers/${id}/status`, { status, reason }),
    exportData: (id: string) => api.post<any>(`/admin/customers/${id}/export`, {}),
    remove: (id: string, reason?: string) =>
        api.delete<any>(`/admin/customers/${id}`, {
            body: JSON.stringify({ reason }),
        } as any),
}

