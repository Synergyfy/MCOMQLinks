# Phase 6 — Launch Readiness and Hardening Implementation

- **Status:** ✅ Code complete — external UAT / penetration test sign-off pending
- **Plan:** [`21-phase-6-implementation-plan.md`](./21-phase-6-implementation-plan.md)
- **Date:** 2026-12-03

---

## 1. Observability

### Request correlation

`src/observability/http.middleware.ts` adds `requestContextMiddleware`:

- accepts a safe inbound `x-request-id` or generates a UUID;
- stores it on `req.requestId`;
- returns it as `x-request-id`;
- includes it in error responses.

`LoggingInterceptor` now emits one structured JSON line per request:

```json
{"event":"http_request","requestId":"...","method":"GET","path":"/h/:slug","status":200,"durationMs":47}
```

### Metrics

`MetricsService` is a dependency-free in-memory registry with:

- counters and label sets;
- millisecond histogram buckets;
- process uptime and memory gauges;
- Prometheus text rendering.

`GET /metrics`:

- returns `text/plain; version=0.0.4`;
- requires `Authorization: Bearer $METRICS_TOKEN` or `X-Metrics-Token` when
  `METRICS_TOKEN` is set;
- is intentionally unauthenticated only when no token is configured.

### Health

`GET /health`, `/health/live` and `/health/ready` provide liveness and readiness.
`/health` and `/health/ready` execute `SELECT 1` and return `503` if the database
is unavailable.

### Dashboards and alerts

- `docs/mcomlinks-rebuild/observability/grafana-dashboard.json`
- `docs/mcomlinks-rebuild/observability/alerts.yml`

Panels cover request rate, 5xx ratio, p50/p95/p99 latency, 429s, process memory
and uptime. Alerts cover target down, high error rate, high latency, throttle
spikes and readiness failure.

---

## 2. Security hardening

### Headers

`securityHeadersMiddleware` adds:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`
- `Cross-Origin-Opener-Policy: same-origin`
- `X-Permitted-Cross-Domain-Policies: none`
- HSTS in production

CSP remains at the frontend/CDN layer because it must know asset and API
origins.

### CORS

`configureApp` now uses an explicit allowlist:

- `CORS_ALLOWED_ORIGINS` (comma-separated)
- `WEB_PUBLIC_URL`
- localhost/127.0.0.1 in non-production

Disallowed origins receive no `Access-Control-Allow-Origin` header (browser
blocks), rather than reflecting any origin or returning a 500.

### Rate limiting

Global `ThrottlerGuard` via `APP_GUARD`, default **600 requests/minute/IP**.

Overrides:

| Surface | Limit |
|---|---|
| Admin login / customer dev login | 10/min, 5-minute block |
| Public tracking events | 120/min |
| Public leads | 30/min |
| Public redemptions | 60/min |
| QR resolver | 120/min |
| Customer endpoints | 60/min |
| Customer coupon redemption | 20/min, 2-minute block |

`THROTTLE_DISABLED=true` skips throttling only for isolated load tests.

### Production safety

- Startup refuses a missing/weak `JWT_SECRET` when `NODE_ENV=production`.
- Swagger is disabled in production unless `ENABLE_API_DOCS=true`.
- `BODY_LIMIT` defaults to `1mb`.
- `TRUST_PROXY_HOPS` controls Express `trust proxy`; set `0` when directly
  exposed.

### QR farming

`QrService.recordScan` deduplicates the same `(qrCodeId, sessionId)` scan within
`QR_SCAN_DEDUPE_SECONDS` (default 30). A legitimate later revisit still counts.
This uses the new
`TrackingEvent(qrCodeId, sessionId, occurredAt)` index in
`phase6-migration.sql`.

### Dependencies

Root `pnpm.overrides` pin patched transitives:

- `proxy-addr@2.0.8`
- `multer@2.5.0`
- `path-to-regexp@8.4.0`
- `axios@1.20.0`
- `react-router@7.18.5`
- `react-router-dom@7.18.5`
- `form-data@4.0.6`
- `js-yaml@4.3.2`
- `body-parser@2.4.0`

`lodash` is pinned to `4.17.21` because `4.18.0` is broken for Workbox’s
`_.template` usage. The remaining high advisory is build-time Swagger usage and
is documented with a compensating control (Swagger disabled in production).
No critical advisories remain.

---

## 3. Backup, restore and retention

### Backup

`scripts/backup-db.sh`:

- reads `DATABASE_URL`/`DIRECT_URL` or `apps/backend/.env`;
- writes a custom-format dump to `BACKUP_DIR`;
- verifies the dump with `pg_restore --list`;
- deletes dumps older than `BACKUP_RETENTION_DAYS`.

### Restore

`scripts/restore-db.sh`:

- requires `CONFIRM_RESTORE=YES`;
- refuses to restore over the source DB unless `ALLOW_SAME_DB=YES`;
- uses `pg_restore --clean --if-exists --single-transaction
  --exit-on-error --dbname=...`.

### Retention

`prisma/prune-tracking.ts` now supports:

- `RETENTION_MONTHS` or `--months=N` (default 24);
- `--apply` for real deletion;
- dry-run counts by default;
- tracking events, leads, conversions, coupon redemptions, legacy activity and
  customer consent;
- audit logs retained for 7 years and never pruned by this script.

Scripts: `db:prune-tracking`, `db:backup`, `db:restore`.

---

## 4. Performance

`scripts/load-test.mjs`:

- configurable `BASE_URL`, `DURATION`, `CONCURRENCY`, `TARGETS`,
  `TRACKING_TARGET`, `MAX_ERROR_RATE`;
- reports requests, errors, error rate, RPS, min/p50/p95/p99/max;
- exits non-zero above the error threshold.

Use `THROTTLE_DISABLED=true` only on an isolated staging/load target.

---

## 5. Accessibility

- `SkipLink` component and `#main-content` targets on public, customer, business
  and admin layouts.
- Global `:focus-visible` outline and `prefers-reduced-motion` handling.
- Zoom restriction removed from `index.html`.
- Storefront badge, trust text, footer and bottom-nav contrast corrected.
- Consent privacy link underlined, not colour-only.
- Admin menu buttons have accessible names.
- Form inputs across customer/admin/support surfaces have labels or
  `aria-label`.
- `public/robots.txt` added with public allow and private disallow rules.

---

## 6. Files added

Backend:

- `src/observability/metrics.service.ts`
- `src/observability/observability.module.ts`
- `src/observability/observability.controller.ts`
- `src/observability/http.middleware.ts`
- `src/observability/metrics.service.spec.ts`
- `prisma/phase6-migration.sql`

Frontend:

- `src/components/SkipLink.tsx`
- `public/robots.txt`

Scripts:

- `scripts/backup-db.sh`
- `scripts/restore-db.sh`
- `scripts/load-test.mjs`

Docs:

- `docs/mcomlinks-rebuild/observability/grafana-dashboard.json`
- `docs/mcomlinks-rebuild/observability/alerts.yml`
- `docs/mcomlinks-rebuild/21`–`28` Phase 6 documents.

---

## 7. Verification performed

- Backend build: passed.
- Backend tests: **14 suites / 73 tests passed**.
- Frontend production build: passed.
- `prisma migrate diff`: empty.
- `/health` returns database latency; `/health/live` returns 200.
- `/metrics` returns `401` without a token and `200` with one.
- Security headers present; allowed origin reflected; disallowed origin receives
  no CORS header.
- Auth rate limit returns `429` after 10 requests.
- QR scan dedupe increments `scanCount` once for two resolves in the same
  session.
- Lighthouse: accessibility/best-practices/SEO **100** on storefront, customer
  dashboard and admin customers.
- Backup dump verifies; restore into a disposable Postgres 17 container matches
  `BusinessProfile`, `CustomerProfile`, `TrackingEvent` and `Rotator` counts.
- Load baseline: ~184 req/s, p95 ~170ms, 0 errors at 20 concurrency for 8s
  against a local single instance with throttling disabled.

External verification still required:

- staging load test at expected peak;
- third-party penetration test;
- real 247GBS/business UAT;
- production monitoring deployment and on-call sign-off.
