# Phase 6 — Security Review

- **Date:** 2026-12-03
- **Scope:** MCOMLinks backend, customer/business/admin surfaces, public resolver
  and tracking, dependencies.
- **Status:** ✅ Internal review complete with fixes · ⏳ external penetration
  test pending
- **Implementation:** [`22-phase-6-implementation.md`](./22-phase-6-implementation.md)

---

## 1. Summary

The internal review covered authentication, authorization, CORS, headers, rate
limiting, input validation, QR resolution, tracking ingestion, coupon
redemption, file/upload boundaries, secrets and dependency risk.

Fixes landed in Phase 6:

- explicit CORS allowlist;
- baseline security headers;
- global + endpoint-specific rate limiting;
- production JWT secret validation;
- Swagger disabled in production;
- request IDs and structured error responses;
- QR scan dedupe;
- dependency overrides removing the critical and most high advisories.

No critical dependency advisory remains. One high advisory remains in a
build-time Swagger/lodash path and is accepted with a compensating control.

---

## 2. Findings and disposition

| # | Finding | Severity | Disposition |
|---|---|---|---|
| S1 | CORS reflected any origin with credentials | High | **Fixed** — explicit allowlist; disallowed origins receive no ACAO header |
| S2 | No security headers | Medium | **Fixed** — nosniff, frame, referrer, permissions, COOP, HSTS in production |
| S3 | Throttling only on tracking/QR | High | **Fixed** — global guard + per-endpoint overrides |
| S4 | Auth brute-force possible | High | **Fixed** — 10/min + 5-minute block on login/dev login |
| S5 | QR counters could be farmed | Medium | **Fixed** — same-session scan dedupe window |
| S6 | Weak JWT secret could start in production | Critical | **Fixed** — startup refusal for missing/weak secret |
| S7 | Swagger exposed in production | Low | **Fixed** — requires `ENABLE_API_DOCS=true` |
| S8 | Unbounded body size | Medium | **Fixed** — `BODY_LIMIT` default `1mb` |
| S9 | Critical `proxy-addr` advisory via Express | Critical | **Fixed** — override `2.0.8` |
| S10 | High axios/multer/react-router/path-to-regexp advisories | High | **Fixed** — overrides / direct bump |
| S11 | lodash `_.template` advisory via Swagger | High | **Accepted** — pin `4.17.21` to keep Workbox building; Swagger disabled in production; no untrusted template input |
| S12 | CSRF SSO state held in memory | Medium | **Accepted for single-instance** — use a shared store (Redis/DB) before horizontal scaling |
| S13 | No external penetration test yet | High | **Open** — scheduled as a launch gate |
| S14 | Admin MFA not implemented | Medium | **Open** — recommend before public launch; strong password + rate limit only today |
| S15 | Database TLS not enforced by app config | Medium | **Open** — enforce in production connection string / provider |
| S16 | No WAF/CDN-level bot protection | Medium | **Open** — deploy at ingress (Phase 6 external) |

---

## 3. Authentication and authorization checks

Verified by tests and runtime checks:

- `BUSINESS` cannot access admin or customer endpoints.
- `CUSTOMER` cannot access admin or business endpoints.
- `ADMIN` cannot use customer endpoints.
- Customer A cannot read customer B saves/follows/redemptions/activity.
- Business A cannot read business B support threads.
- SSO rejects ADMIN/AGENT/ACCOUNT_MANAGER/CONSULTANT/PARTNER.
- SSO cross-role email collisions are rejected and audited.
- Customer dev login is hard-disabled when `NODE_ENV=production`.
- Coupon redemption respects per-customer and global limits under a transaction.
- Duplicate idempotency keys return the original redemption.

**Residual:** the in-memory SSO state map is single-instance. Before horizontal
scaling, move state to a shared store with TTL.

---

## 4. Input and output validation

- Global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted`, transform and
  implicit conversion.
- DTOs cap string lengths on customer, support and admin inputs.
- Tracking destinations are allowlisted to relative paths or HTTP(S).
- QR resolver never trusts a client destination; destinations come from
  `DynamicLink` records.
- Analytics CSV escapes cells and prefixes formula-leading characters.
- Error responses do not leak Prisma/stack details; internal errors are logged
  server-side.
- Customer export/activity omit IP and user-agent hashes.

---

## 5. Rate limiting and abuse

| Surface | Limit | Behaviour |
|---|---|---|
| Global default | 600/min/IP | Storefront and API baseline |
| Admin login | 10/min | 5-minute block |
| Customer dev login | 10/min | 5-minute block |
| Tracking events | 120/min | Public ingest |
| Leads | 30/min | Lead spam mitigation |
| Public redemptions | 60/min | Abuse mitigation |
| QR resolver | 120/min | Scan flooding mitigation |
| Customer endpoints | 60/min | Per authenticated IP |
| Coupon redemption | 20/min | 2-minute block |

QR scan dedupe is additional to the rate limit: the same session resolving the
same QR within 30 seconds increments once.

---

## 6. Dependency audit

Command:

```bash
pnpm audit --prod
```

Before Phase 6:

- 79 vulnerabilities: 1 critical, 33 high, 41 moderate, 4 low.

After Phase 6:

- 9 vulnerabilities: 1 high, 8 moderate, 0 critical.

The remaining high is lodash `_.template` via `@nestjs/swagger`. Compensating
controls:

- Swagger is disabled in production unless explicitly enabled;
- no user-controlled template source reaches lodash;
- lodash is pinned to a functioning version required by the Workbox build;
- re-evaluate when Swagger/workbox publish compatible updates.

Moderate advisories are tracked for the next dependency maintenance window
(`@nestjs/core`, `qs`, `file-type`).

---

## 7. External penetration-test scope

The external test should cover:

1. SSO callback CSRF/replay, role confusion and email collision.
2. IDOR across customer/business/admin objects.
3. Coupon redemption concurrency, limit bypass and idempotency replay.
4. QR resolver open redirect, destination tampering and scan farming.
5. Tracking ingestion spam, spoofed attribution and consent bypass.
6. CORS, security headers, TLS and HSTS.
7. Rate-limit bypass via proxy headers/IP rotation.
8. Data export/delete authorization and PII leakage.
9. Admin support/audit access control.
10. File/upload and webhook HMAC paths.

Deliverables: findings register, CVSS ratings, retest evidence and sign-off.
