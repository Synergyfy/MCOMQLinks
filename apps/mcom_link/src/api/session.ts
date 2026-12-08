export const ACCESS_TOKEN_KEY = 'access_token';
export const REFRESH_TOKEN_KEY = 'refresh_token';
export const USER_KEY = 'user';

export interface SessionPayload {
    access_token?: string;
    refresh_token?: string;
    user?: unknown;
}

export function saveSession(payload: SessionPayload): void {
    if (payload.access_token) {
        localStorage.setItem(ACCESS_TOKEN_KEY, payload.access_token);
    }
    if (payload.refresh_token) {
        localStorage.setItem(REFRESH_TOKEN_KEY, payload.refresh_token);
    }
    if (payload.user !== undefined) {
        localStorage.setItem(USER_KEY, JSON.stringify(payload.user));
    }
}

export function clearSession(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

export function getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
}

/**
 * Decode the JWT payload without verifying it. The backend is still the only
 * authority on validity; this is only used to refresh slightly ahead of expiry.
 */
function decodeJwtPayload(token: string): Record<string, any> | null {
    try {
        const part = token.split('.')[1];
        if (!part) return null;
        const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
        const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
        return JSON.parse(atob(padded));
    } catch {
        return null;
    }
}

export function isAccessTokenExpiring(token: string, skewSeconds = 60): boolean {
    const payload = decodeJwtPayload(token);
    if (!payload?.exp) return false;
    return Number(payload.exp) * 1000 - Date.now() <= skewSeconds * 1000;
}
