# Phase 6 — Launch Readiness and Hardening Implementation Plan

- **Status:** 🚧 Code hardening complete; external UAT / penetration test sign-off pending
- **Date:** 2026-12-03
- **Scope:** Phase 6 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Prior evidence:** [`19-phase-5-implementation.md`](./19-phase-5-implementation.md) · [`20-phase-5-acceptance-report.md`](./20-phase-5-acceptance-report.md)
- **Implementation:** [`22-phase-6-implementation.md`](./22-phase-6-implementation.md)
- **Security:** [`23-phase-6-security-review.md`](./23-phase-6-security-review.md)
- **Accessibility:** [`24-phase-6-accessibility-report.md`](./24-phase-6-accessibility-report.md)
- **Load/restore:** [`25-phase-6-load-and-restore-report.md`](./25-phase-6-load-and-restore-report.md)
- **UAT:** [`26-phase-6-uat-plan.md`](./26-phase-6-uat-plan.md)
- **Runbook:** [`27-phase-6-operations-runbook.md`](./27-phase-6-operations-runbook.md)
- **Checklist:** [`28-phase-6-production-readiness-checklist.md`](./28-phase-6-production-readiness-checklist.md)

---

## 1. Goal

Make MCOMLinks operable, observable and safe enough to run in production, then
prove the launch path with a repeatable UAT and rollback rehearsal.

Phase 6 must answer:

- Can operators detect, diagnose and recover from failures?
- Can the platform resist basic abuse, flooding and QR farming?
- Are public and dashboard screens usable with assistive technology?
- Can we back up and restore the database, and roll back a deployment?
- Do the public, business, admin and customer journeys pass UAT?
- Is there a written runbook for launch, incidents, retention and support?

---

## 2. Current-state audit before Phase 6

| Area | Before | Gap |
|---|---|---|
| HTTP logs | Plain `METHOD URL ms` | No request IDs, status, structured fields or collector-friendly format |
| Metrics | None | No scrape endpoint, request counters, latency histogram or process metrics |
| Health | Admin-only engine status | No public liveness/readiness probe for load balancers |
| Security headers | None | Missing nosniff, frame, referrer, permissions and HSTS headers |
| CORS | `origin: true` with credentials | Any origin reflected; unsafe for credentialed APIs |
| Rate limiting | Module registered, applied only to tracking/QR | Storefront, auth and customer writes unprotected globally |
| Auth abuse | No specific limit | Password/dev-login brute force possible |
| QR farming | Every resolve incremented counters | A session could inflate scans with repeated requests |
| Secrets | No production validation | Weak/default `JWT_SECRET` could start in production |
| API docs | Always enabled | Swagger exposed in production |
| Backups | No script | No repeatable dump, verification or restore procedure |
| Retention | Tracking/leads only | Conversions, redemptions, legacy activity and consent not pruned |
| Load testing | None | No baseline or repeatable harness |
| Accessibility | No audit | Contrast, zoom, button names, robots and link affordances |
| Dependency security | No audit | Critical/high transitives in Express/axios/react-router |
| Observability deploy | None | No dashboard, alert rules or scrape guidance |
| Runbooks/UAT | None | No launch, incident or UAT procedure |

---

## 3. Deliverables

### 3.1 Observability

- Request-ID middleware and `x-request-id` response header.
- Structured JSON HTTP logs with method, route, status, duration and request ID.
- `GET /metrics` Prometheus text endpoint, optionally protected by `METRICS_TOKEN`.
- `GET /health`, `/health/live`, `/health/ready` with database check.
- Grafana dashboard JSON and Prometheus alert rules under
  `docs/mcomlinks-rebuild/observability/`.

### 3.2 Security hardening

- Security headers middleware.
- Explicit CORS allowlist via `CORS_ALLOWED_ORIGINS` plus `WEB_PUBLIC_URL`.
- Global throttling with endpoint overrides:
  - auth: 10/min with 5-minute block;
  - tracking: 120/min, leads 30/min, redemptions 60/min;
  - QR resolver: 120/min;
  - customer endpoints: 60/min, redemption 20/min.
- `THROTTLE_DISABLED` only for isolated load tests.
- Production startup refuses missing/weak `JWT_SECRET`.
- Swagger disabled in production unless `ENABLE_API_DOCS=true`.
- `BODY_LIMIT`, `TRUST_PROXY_HOPS` configuration.
- QR scan dedupe (`QR_SCAN_DEDUPE_SECONDS`, default 30).
- Dependency overrides for critical/high advisories where compatible.

### 3.3 Backup, restore and retention

- `scripts/backup-db.sh` — verified custom-format dump, retention cleanup.
- `scripts/restore-db.sh` — confirmation-guarded restore with `--clean`.
- Restore rehearsal into a disposable Postgres 17 container.
- `prisma/prune-tracking.ts` expanded to tracking, leads, conversions, coupon
  redemptions, legacy activity and consent with `--apply` and configurable months.

### 3.4 Performance and load

- `scripts/load-test.mjs` — concurrency/duration harness with p50/p95/p99,
  error rate and RPS.
- Local baseline recorded; staging load test remains an external run.

### 3.5 Accessibility

- Global focus-visible styles, skip links and reduced-motion support.
- Viewport zoom re-enabled in `index.html`.
- Contrast fixes on storefront badges, trust/footer text and bottom nav.
- Accessible names for admin menu controls.
- `robots.txt` added.
- Lighthouse audits on storefront, customer dashboard and admin customers.

### 3.6 UAT and operations

- UAT plan covering public, customer, business, admin, support, privacy,
  operations, analytics and mobile.
- Operations runbook: deploy, rollback, restore, incident, monitoring, cron,
  retention and support escalation.
- Production readiness checklist with code-verified vs external items.

---

## 4. Delivery sequence

1. **Slice 1 — Observability**: request IDs, structured logs, metrics, health,
   dashboards and alerts.
2. **Slice 2 — Security**: headers, CORS, rate limits, production secrets,
   Swagger gating, QR dedupe, dependency audit/overrides.
3. **Slice 3 — Data operations**: backup, restore, retention, restore rehearsal.
4. **Slice 4 — Performance**: load harness and baseline.
5. **Slice 5 — Accessibility**: skip links, focus, contrast, names, robots,
   Lighthouse verification.
6. **Slice 6 — UAT and runbooks**: UAT plan, operations runbook, checklist.
7. **Slice 7 — External sign-off**: staging load test, penetration test, real
   UAT with 247GBS and businesses.

---

## 5. Verification

Code-verified locally:

- backend build;
- backend tests;
- frontend production build;
- `prisma migrate diff` empty;
- `/health` and `/metrics`;
- security headers and CORS behavior;
- auth rate limit returns `429`;
- QR scan dedupe increments once for the same session;
- dependency audit has no critical/high except the documented build-time lodash
  advisory (see security report);
- Lighthouse 100 accessibility / best-practices / SEO on the audited surfaces;
- backup dump verifies with `pg_restore --list`;
- restore into a disposable Postgres 17 container matches table counts;
- load baseline captured.

External (not executable in this workspace):

- staging load test at production-like scale;
- third-party penetration test;
- real 247GBS/business UAT;
- production DNS/TLS/CDN/WAF configuration;
- production secret manager and database SSL;
- monitoring deployment and on-call rotation.

---

## 6. Definition of done

- Observability endpoints and dashboards are deployed and scraped.
- Critical/high audit findings are fixed or explicitly accepted with a
  compensating control.
- Rate limits and CORS are configured for production origins.
- Backup/restore is rehearsed and documented.
- Accessibility audit passes the agreed threshold on public and dashboard
  screens.
- UAT scenarios pass and are signed off by product/operations.
- Rollback is rehearsed and documented.
- Production readiness checklist is signed.
- Phase 6 is marked complete in the roadmap.
