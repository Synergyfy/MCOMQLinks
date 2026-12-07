import { API_BASE_URL } from './constants';
import { api } from './apiClient';

const SESSION_KEY = 'mcom-storefront-session';
const ATTRIBUTION_KEY = 'mcom-qr-attribution';
const CONSENT_KEY = 'mcom-consent';
export const CONSENT_VERSION = '2026-12-03';

export type ConsentChoice = 'granted' | 'denied' | 'unknown';

export function getConsentChoice(): ConsentChoice {
    try {
        const value = localStorage.getItem(CONSENT_KEY);
        return value === 'granted' || value === 'denied' ? value : 'unknown';
    } catch {
        return 'unknown';
    }
}

export function setConsentChoice(value: Exclude<ConsentChoice, 'unknown'>): void {
    try {
        localStorage.setItem(CONSENT_KEY, value);
    } catch {
        // ignore storage failures
    }
}

export interface QrAttribution {
    sessionId: string;
    token?: string | null;
    qrCodeId?: string | null;
    dynamicLinkId?: string | null;
}

export function getOrCreateSessionId(): string {
    try {
        const existing = sessionStorage.getItem(SESSION_KEY);
        if (existing) return existing;
        const generated =
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        sessionStorage.setItem(SESSION_KEY, generated);
        return generated;
    } catch {
        return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
}

export function setSessionId(sessionId: string): void {
    try {
        sessionStorage.setItem(SESSION_KEY, sessionId);
    } catch {
        // storage may be unavailable in private mode; attribution simply degrades.
    }
}

export function getAttribution(): QrAttribution | null {
    try {
        const raw = sessionStorage.getItem(ATTRIBUTION_KEY);
        return raw ? (JSON.parse(raw) as QrAttribution) : null;
    } catch {
        return null;
    }
}

export function setAttribution(value: QrAttribution): void {
    try {
        sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(value));
        sessionStorage.setItem(SESSION_KEY, value.sessionId);
    } catch {
        // ignore
    }
}

export function clearAttribution(): void {
    try {
        sessionStorage.removeItem(ATTRIBUTION_KEY);
    } catch {
        // ignore
    }
}

export function apiAssetUrl(path?: string | null): string {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    const base = API_BASE_URL.endsWith('/')
        ? API_BASE_URL.slice(0, -1)
        : API_BASE_URL;
    return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function resolveQrCode(publicCode: string, sessionId?: string) {
    const params = new URLSearchParams();
    if (sessionId) params.set('sessionId', sessionId);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return api.get<any>(
        `/public/q/${encodeURIComponent(publicCode)}/resolve${suffix}`,
    );
}

export async function trackPublicEvent(payload: Record<string, unknown>) {
    return api.post('/public/tracking/events', {
        consentState: getConsentChoice(),
        consentVersion: CONSENT_VERSION,
        ...payload,
    });
}

export async function createLead(payload: Record<string, unknown>) {
    return api.post('/public/leads', payload);
}

export async function recordRedemption(payload: Record<string, unknown>) {
    return api.post('/public/redemptions', payload);
}
