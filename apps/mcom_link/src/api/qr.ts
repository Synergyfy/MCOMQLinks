import { api } from './apiClient';

export interface QrCodeRecord {
    id: string;
    publicCode: string;
    label: string;
    destinationType: string;
    status: string;
    highStreetId?: string | null;
    groupId?: string | null;
    campaignId?: string | null;
    brandId?: string | null;
    promotionalItemId?: string | null;
    assignedBusinessId?: string | null;
    scanCount: number;
    lastScanAt?: string | null;
    publicUrl: string;
    artworkPath: string;
    artworkPngPath: string;
    currentDynamicLink?: {
        id: string;
        version: number;
        targetType: string;
        targetId: string;
        destinationPath: string;
        status: string;
    } | null;
}

export interface QrListResponse {
    items: QrCodeRecord[];
    total: number;
    page: number;
    limit: number;
}

function queryString(params: Record<string, string | number | undefined>): string {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') query.set(key, String(value));
    }
    const suffix = query.toString();
    return suffix ? `?${suffix}` : '';
}

export function listAdminQrCodes(params: Record<string, string | number | undefined> = {}) {
    return api.get<QrListResponse>(`/admin/qr-codes${queryString(params)}`);
}

export function getAdminQrCode(id: string) {
    return api.get<QrCodeRecord>(`/admin/qr-codes/${encodeURIComponent(id)}`);
}

export function createAdminQrCode(payload: Record<string, unknown>) {
    return api.post<QrCodeRecord>('/admin/qr-codes', payload);
}

export function updateAdminQrCode(id: string, payload: Record<string, unknown>) {
    return api.patch<QrCodeRecord>(`/admin/qr-codes/${encodeURIComponent(id)}`, payload);
}

export function changeAdminQrDestination(id: string, payload: Record<string, unknown>) {
    return api.post<QrCodeRecord>(
        `/admin/qr-codes/${encodeURIComponent(id)}/destination`,
        payload,
    );
}

export function qrLifecycleAction(
    id: string,
    action: 'activate' | 'pause' | 'resume' | 'retire',
    reason?: string,
) {
    return api.post<QrCodeRecord>(
        `/admin/qr-codes/${encodeURIComponent(id)}/${action}`,
        reason ? { reason } : {},
    );
}

export function testQrCode(id: string) {
    return api.post<any>(`/admin/qr-codes/${encodeURIComponent(id)}/test`, {});
}

export function getQrHistory(id: string) {
    return api.get<any>(`/admin/qr-codes/${encodeURIComponent(id)}/history`);
}

export function getAdminQrStats(id: string, from?: string, to?: string) {
    return api.get<any>(
        `/admin/qr-codes/${encodeURIComponent(id)}/stats${queryString({ from, to })}`,
    );
}

export function listBusinessQrCodes() {
    return api.get<QrCodeRecord[]>('/dashboard/qr-codes');
}

export function getBusinessQrStats(id: string, from?: string, to?: string) {
    return api.get<any>(
        `/dashboard/qr-codes/${encodeURIComponent(id)}/stats${queryString({ from, to })}`,
    );
}
