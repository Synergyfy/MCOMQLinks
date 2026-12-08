# Phase 6 — Production Readiness Checklist

- **Date:** 2026-12-03
- **Status:** 🚧 Code-verified items complete · external sign-offs pending
- **Sign-off required from:** Product owner, Engineering, 247GBS Operations,
  Security

Legend: ✅ verified locally · ⏳ external/staging action · 📋 documented only

---

## 1. Application and data

- ✅ Backend builds.
- ✅ Frontend builds.
- ✅ Backend tests pass (14 suites / 73 tests).
- ✅ `prisma migrate diff` is empty.
- ✅ Phase 0–6 migrations are additive and idempotent.
- ✅ Seed fixtures cover public, customer, business, admin, support and
  operations.
- ✅ Backup and restore rehearsed against a disposable Postgres 17 container.
- ✅ Retention script covers tracking, leads, conversions, redemptions, legacy
  activity and consent.
- ⏳ Apply migrations/backfill/seed to staging.
- ⏳ Repeat restore rehearsal with production-sized data.
- ⏳ Confirm database TLS and provider-level encryption.

## 2. Security

- ✅ CORS allowlist.
- ✅ Security headers.
- ✅ Global and endpoint rate limits.
- ✅ Auth brute-force block.
- ✅ QR scan dedupe.
- ✅ Production JWT secret validation.
- ✅ Swagger disabled in production by default.
- ✅ No critical dependency advisories.
- ✅ One high advisory accepted with compensating control (Swagger/lodash).
- ✅ Role/IDOR tests for customer, business and admin.
- ✅ Customer export excludes IP/user-agent hashes.
- ⏳ External penetration test and retest.
- ⏳ Secret manager and credential rotation.
- ⏳ WAF/CDN bot and abuse protection.
- ⏳ Admin MFA decision.
- ⏳ Shared SSO state store before horizontal scaling.

## 3. Observability

- ✅ Structured JSON logs with request IDs.
- ✅ `/metrics` with counters, histograms, uptime and memory.
- ✅ `/health`, `/health/live`, `/health/ready`.
- ✅ Grafana dashboard JSON.
- ✅ Prometheus alert rules.
- ⏳ Deploy scrape configuration and dashboards.
- ⏳ Configure alert routing and on-call.
- ⏳ Log retention and access control.
- ⏳ Trace/OpenTelemetry integration decision.

## 4. Performance

- ✅ Load-test harness.
- ✅ Local baseline recorded.
- ⏳ Staging load test at expected peak.
- ⏳ DB connection pool and index review at production volume.
- ⏳ CDN/cache configuration for public storefront.
- ⏳ Decide whether rotator response caching is needed.

## 5. Accessibility and UX

- ✅ Lighthouse 100 accessibility/best-practices/SEO on storefront.
- ✅ Lighthouse 100 on customer dashboard.
- ✅ Lighthouse 100 on admin customers.
- ✅ Skip links, focus-visible, reduced motion, zoom re-enabled.
- ✅ Contrast and accessible-name fixes.
- ⏳ Keyboard-only full journey.
- ⏳ Screen-reader pass.
- ⏳ 200%/400% zoom pass.
- ⏳ Mobile device pass.

## 6. Operations

- ✅ Backup script and restore script.
- ✅ Retention script.
- ✅ Reminder CLI.
- ✅ Operations runbook.
- ✅ Incident response section.
- ✅ Feature-flag rollback matrix.
- ⏳ Cron/scheduler configured per environment.
- ⏳ Backup storage, encryption and alerting.
- ⏳ On-call rota and escalation.
- ⏳ Rollback rehearsal in staging.

## 7. UAT and launch

- ✅ UAT plan and sign-off template.
- ⏳ Public browsing UAT.
- ⏳ Customer account UAT with real CHS consumer identity.
- ⏳ Business dashboard UAT.
- ⏳ Admin/operations UAT.
- ⏳ Analytics UAT.
- ⏳ Security UAT/pen test.
- ⏳ Accessibility UAT.
- ⏳ Backup/rollback UAT.
- ⏳ Load test UAT.
- ⏳ Go-live approval.

## 8. Go/no-go

Go-live is **NO-GO** until:

1. Staging load test meets the agreed thresholds.
2. Pen-test critical/high findings are closed or formally accepted.
3. UAT scenarios pass and are signed.
4. Backup/restore and rollback are rehearsed in staging.
5. Monitoring, alerts and on-call are live.
6. Production secrets and CORS origins are configured.
7. Customer CHS consumer SSO is validated in staging.

### Sign-off

| Role | Name | Date | Decision |
|---|---|---|---|
| Product owner | | | ☐ Go ☐ No-go |
| Engineering lead | | | ☐ Go ☐ No-go |
| 247GBS operations | | | ☐ Go ☐ No-go |
| Security | | | ☐ Go ☐ No-go |
