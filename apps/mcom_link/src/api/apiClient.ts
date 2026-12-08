import { API_BASE_URL } from './constants';
import {
    clearSession,
    getAccessToken,
    getRefreshToken,
    isAccessTokenExpiring,
    saveSession,
} from './session';

const baseUrl = () => (API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL);

let refreshInFlight: Promise<boolean> | null = null;

function redirectToLogin(): void {
    let loginPath = '/login';
    try {
        const stored = localStorage.getItem('user');
        const role = stored ? JSON.parse(stored)?.role : null;
        if (role === 'CUSTOMER') loginPath = '/customer/login';
        else if (role === 'ADMIN') loginPath = '/admin/login';
    } catch {
        // fall through to the business login
    }
    clearSession();
    window.location.href = loginPath;
}

async function performRefresh(): Promise<boolean> {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;

    try {
        const response = await fetch(`${baseUrl()}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
        });
        if (!response.ok) return false;

        const data = await response.json();
        if (!data?.access_token) return false;

        saveSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
        });
        return true;
    } catch {
        return false;
    }
}

/** Refresh the session once, sharing the in-flight request across callers. */
export function refreshSession(): Promise<boolean> {
    if (!refreshInFlight) {
        refreshInFlight = performRefresh().finally(() => {
            refreshInFlight = null;
        });
    }
    return refreshInFlight;
}

export async function getValidAccessToken(): Promise<string | null> {
    const token = getAccessToken();
    if (!token) return null;

    if (isAccessTokenExpiring(token) && getRefreshToken()) {
        const refreshed = await refreshSession();
        if (refreshed) return getAccessToken();
    }

    return token;
}

export async function apiRequest<T>(
    endpoint: string,
    options: RequestInit = {},
    allowRefresh = true,
): Promise<T> {
    const token = await getValidAccessToken();

    const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...options.headers,
    };

    // Sanitize URL construction to avoid double slashes
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${baseUrl()}${cleanEndpoint}`;

    const response = await fetch(url, {
        ...options,
        headers,
    });

    if (response.status === 401 && !endpoint.startsWith('/auth/')) {
        if (allowRefresh) {
            const refreshed = await refreshSession();
            if (refreshed) {
                return apiRequest<T>(endpoint, options, false);
            }
        }
        redirectToLogin();
        throw new Error('Your session has expired. Please sign in again.');
    }

    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'An unknown error occurred' }));
        throw new Error(error.message || 'API request failed');
    }

    const text = await response.text();
    if (!text) return {} as T;
    return JSON.parse(text);
}

/** Upload multipart form data (for example an image file). */
export async function apiUpload<T>(
    endpoint: string,
    formData: FormData,
    allowRefresh = true,
): Promise<T> {
    const token = await getValidAccessToken();
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${baseUrl()}${cleanEndpoint}`, {
        method: 'POST',
        headers,
        body: formData,
    });

    if (response.status === 401 && !endpoint.startsWith('/auth/')) {
        if (allowRefresh) {
            const refreshed = await refreshSession();
            if (refreshed) {
                return apiUpload<T>(endpoint, formData, false);
            }
        }
        redirectToLogin();
        throw new Error('Your session has expired. Please sign in again.');
    }

    if (!response.ok) {
        const error = await response
            .json()
            .catch(() => ({ message: 'An unknown error occurred' }));
        throw new Error(error.message || 'Upload failed');
    }

    const text = await response.text();
    if (!text) return {} as T;
    return JSON.parse(text);
}

export const api = {
    get: <T>(endpoint: string, options?: RequestInit) =>
        apiRequest<T>(endpoint, { ...options, method: 'GET' }),

    post: <T>(endpoint: string, body: any, options?: RequestInit) =>
        apiRequest<T>(endpoint, {
            ...options,
            method: 'POST',
            body: JSON.stringify(body)
        }),

    put: <T>(endpoint: string, body: any, options?: RequestInit) =>
        apiRequest<T>(endpoint, {
            ...options,
            method: 'PUT',
            body: JSON.stringify(body)
        }),

    patch: <T>(endpoint: string, body: any, options?: RequestInit) =>
        apiRequest<T>(endpoint, {
            ...options,
            method: 'PATCH',
            body: JSON.stringify(body)
        }),

    delete: <T>(endpoint: string, options?: RequestInit) =>
        apiRequest<T>(endpoint, { ...options, method: 'DELETE' }),
};
