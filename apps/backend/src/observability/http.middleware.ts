import { randomUUID } from 'crypto';

/**
 * Assigns a request ID for log correlation and returns it to the caller. The
 * inbound value is preserved when it is a short, safe token (for example from a
 * gateway), otherwise a new UUID is generated.
 */
export function requestContextMiddleware(req: any, res: any, next: any): void {
  const inbound = req.headers?.['x-request-id'];
  const requestId =
    typeof inbound === 'string' && /^[A-Za-z0-9._-]{8,128}$/.test(inbound)
      ? inbound
      : randomUUID();
  req.id = requestId;
  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);
  next();
}

/**
 * Baseline security headers for an API + SPA deployment. CSP is intentionally
 * left to the frontend/CDN, which knows the asset and API origins.
 */
export function securityHeadersMiddleware(req: any, res: any, next: any): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(self), payment=(self)',
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
  }
  next();
}
