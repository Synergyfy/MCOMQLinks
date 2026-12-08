import { createHmac, timingSafeEqual } from 'crypto';

export interface AttributionPayload {
  qrCodeId: string;
  dynamicLinkId: string;
  sessionId: string;
  issuedAt: number;
  expiresAt: number;
}

function secret(): string | null {
  return (
    process.env.TRACKING_SIGNING_SECRET ||
    process.env.JWT_SECRET ||
    null
  );
}

function base64Url(value: string | Buffer): string {
  return Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(value: string): Buffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64');
}

/** Signs a short-lived QR attribution token. Returns null when no secret exists. */
export function signAttribution(
  payload: AttributionPayload,
): string | null {
  const key = secret();
  if (!key) return null;
  const body = base64Url(JSON.stringify(payload));
  const signature = createHmac('sha256', key).update(body).digest();
  return `${body}.${base64Url(signature)}`;
}

/** Verifies a token and returns its payload only when valid and unexpired. */
export function verifyAttribution(
  token?: string | null,
  now = Date.now(),
): AttributionPayload | null {
  if (!token) return null;
  const key = secret();
  if (!key) return null;

  const [body, signature] = token.split('.');
  if (!body || !signature) return null;

  const expected = createHmac('sha256', key).update(body).digest();
  const actual = fromBase64Url(signature);
  if (actual.length !== expected.length) return null;
  if (!timingSafeEqual(actual, expected)) return null;

  try {
    const payload = JSON.parse(fromBase64Url(body).toString('utf8')) as
      | AttributionPayload
      | null;
    if (!payload || typeof payload !== 'object') return null;
    if (
      typeof payload.qrCodeId !== 'string' ||
      typeof payload.dynamicLinkId !== 'string' ||
      typeof payload.sessionId !== 'string' ||
      typeof payload.expiresAt !== 'number'
    ) {
      return null;
    }
    if (payload.expiresAt < now) return null;
    return payload;
  } catch {
    return null;
  }
}
