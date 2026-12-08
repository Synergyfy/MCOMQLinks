import { api, getValidAccessToken } from './apiClient';
import { API_BASE_URL } from './constants';

export interface AnalyticsFilters {
    [key: string]: string | undefined;
    from?: string;
    to?: string;
    city?: string;
    borough?: string;
    highStreetId?: string;
    businessId?: string;
    groupId?: string;
    campaignId?: string;
    rotatorId?: string;
    qrCodeId?: string;
    dimension?: string;
    interval?: string;
}

export interface AnalyticsOverview {
    from: string;
    to: string;
    scans: number;
    impressions: number;
    views: number;
    clicks: number;
    leads: number;
    conversions: number;
    conversionValueCents: number;
    uniqueSessions: number;
    identifiedCustomers: number;
    returningCustomers: number;
    byType: Array<{ eventType: string; count: number }>;
}

export interface AnalyticsFunnel {
    from: string;
    to: string;
    steps: Array<{ key: string; label: string; value: number }>;
    rates: Record<string, number>;
    definitions: Record<string, string>;
}

export interface AnalyticsTimeseriesPoint {
    date: string;
    impressions: number;
    views: number;
    clicks: number;
    scans: number;
}

interface AnalyticsTimeseriesResponse {
    from?: string;
    to?: string;
    interval?: string;
    points?: AnalyticsTimeseriesPoint[];
}

function toSeries(
    value: AnalyticsTimeseriesResponse | AnalyticsTimeseriesPoint[] | null,
): AnalyticsTimeseriesPoint[] {
    if (Array.isArray(value)) return value;
    return value?.points ?? [];
}

function queryString(filters: Record<string, unknown>): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    const suffix = params.toString();
    return suffix ? `?${suffix}` : '';
}

export function getAdminOverview(filters: AnalyticsFilters = {}) {
    return api.get<AnalyticsOverview>(`/admin/analytics/overview${queryString(filters)}`);
}

export async function getAdminTimeseries(filters: AnalyticsFilters = {}) {
    const response = await api.get<
        AnalyticsTimeseriesResponse | AnalyticsTimeseriesPoint[]
    >(`/admin/analytics/timeseries${queryString(filters)}`);
    return toSeries(response);
}

export function getAdminFunnel(filters: AnalyticsFilters = {}) {
    return api.get<AnalyticsFunnel>(`/admin/analytics/funnel${queryString(filters)}`);
}

export function getAdminBreakdown(filters: AnalyticsFilters = {}) {
    return api.get<any>(`/admin/analytics/breakdown${queryString(filters)}`);
}

export function getAdminLeads(filters: Record<string, string | number | undefined> = {}) {
    return api.get<any>(`/admin/analytics/leads${queryString(filters)}`);
}

export function getAdminConversions(filters: Record<string, string | number | undefined> = {}) {
    return api.get<any[]>(`/admin/analytics/conversions${queryString(filters)}`);
}

export function getBusinessOverview(filters: AnalyticsFilters = {}) {
    return api.get<AnalyticsOverview>(`/dashboard/analytics/overview${queryString(filters)}`);
}

export async function getBusinessTimeseries(filters: AnalyticsFilters = {}) {
    const response = await api.get<
        AnalyticsTimeseriesResponse | AnalyticsTimeseriesPoint[]
    >(`/dashboard/analytics/timeseries${queryString(filters)}`);
    return toSeries(response);
}

export function getBusinessFunnel(filters: AnalyticsFilters = {}) {
    return api.get<AnalyticsFunnel>(`/dashboard/analytics/funnel${queryString(filters)}`);
}

export function getBusinessBreakdown(filters: AnalyticsFilters = {}) {
    return api.get<any>(`/dashboard/analytics/breakdown${queryString(filters)}`);
}

export function getBusinessLeads(filters: Record<string, string | number | undefined> = {}) {
    return api.get<any>(`/dashboard/analytics/leads${queryString(filters)}`);
}

export function getBusinessConversions(filters: Record<string, string | number | undefined> = {}) {
    return api.get<any[]>(`/dashboard/analytics/conversions${queryString(filters)}`);
}

export async function downloadAnalyticsCsv(
    path: '/admin/analytics/export' | '/dashboard/analytics/export',
    filters: Record<string, string | number | undefined>,
    filename: string,
): Promise<void> {
    const token = await getValidAccessToken();
    const base = API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
    const response = await fetch(`${base}${path}${queryString(filters)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
        throw new Error('Could not export analytics');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
