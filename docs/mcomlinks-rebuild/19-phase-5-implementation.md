# Phase 5 — Customer Accounts and Operational Improvements Implementation

- **Status:** ✅ Implemented — 2026-12-03
- **Plan:** [`18-phase-5-implementation-plan.md`](./18-phase-5-implementation-plan.md)
- **Acceptance:** [`20-phase-5-acceptance-report.md`](./20-phase-5-acceptance-report.md)
- **Decisions:** [`03-phase-0-decisions.md`](./03-phase-0-decisions.md) · [`06-ecosystem-boundaries.md`](./06-ecosystem-boundaries.md)

---

## 1. What was delivered

Phase 5 adds an optional customer layer on top of the public storefront and the
deferred operational support surfaces:

- CHS customer SSO with a distinct `CUSTOMER` role and `CustomerProfile`.
- Safe identity matching that refuses cross-role email collisions.
- Saved offers, followed businesses, followed groups and customer discovery.
- Coupon wallet, transactional redemptions, limits and idempotency.
- Customer activity with analytics consent.
- Customer notifications, consent history, data export and account deletion.
- Business ↔ 247GBS support threads with admin replies and status transitions.
- Business audit history (read-only, business-scoped).
- Admin customer list/detail, support inbox and operational alerts.
- Expiry/subscription reminders with dedupe keys and a CLI runner.
- Advanced analytics funnel plus saves, coupon redemptions and identified
  returning-customer metrics.
- Customer-facing and admin/business UI surfaces.

Public browsing remains registration-free.

---

## 2. Schema and migration

### 2.1 New models

| Model | Purpose |
|---|---|
| `CustomerProfile` | One optional profile per customer `User`; no `BusinessProfile` |
| `SavedOffer` | Idempotent customer bookmark of a `PromotionalItem` |
| `CustomerBusinessFollow` | Customer follows a business |
| `CustomerGroupFollow` | Customer follows a group |
| `CouponRedemption` | Append-only coupon redemption history with limits/idempotency |
| `CustomerConsent` | Append-only consent history for analytics/marketing/account |
| `SupportThread` | Business ↔ 247GBS support conversation |

### 2.2 Existing model changes

- `SupportMessage`: `threadId`, `authorRole`, `readAt` plus indexes. Legacy
  `sender`/`time` retained.
- `Notification`: `dedupeKey` unique plus `(type, createdAt)` index.
- `Lead` and `Conversion`: nullable `customerId` plus indexes.
- `TrackingEvent`: `(customerId, occurredAt)` and
  `(customerId, eventType, occurredAt)` indexes.
- `CouponRedemption`: `businessId`, `campaignId`, `groupId` scalar columns for
  reporting without joining customer content.

### 2.3 Migration

- `apps/backend/prisma/phase5-migration.sql`
  - additive and idempotent;
  - guarded foreign keys and CHECK constraints;
  - safe to run twice.
- Verified locally:
  - applied twice successfully;
  - `prisma migrate diff` returns `This is an empty migration.`
- Backfill: `apps/backend/prisma/phase5-backfill.ts`
  - creates profiles for existing `CUSTOMER` users;
  - converts legacy flat support messages into threads;
  - does not infer identity from emails or PII.
- Seed: `prisma/seed.ts` adds two customers, saves, follows, a wallet coupon,
  redemptions, consent, activity, support thread, business audit and operations
  alert fixtures.

---

## 3. Customer identity and access

### 3.1 SSO

- `ALLOWED_LINKS_ROLES = ['BUSINESS', 'CUSTOMER']`.
- `GET /auth/mcom/login?intent=customer` records the intent in the CSRF state.
- `POST /auth/mcom/callback` routes the role:
  - `BUSINESS` keeps the existing package/business-profile path;
  - `CUSTOMER` creates/updates `CustomerProfile` and never a `BusinessProfile`.
- Customer SSO is gated by `FEATURE_CUSTOMER_ACCOUNTS`.
- `GET /auth/customer/dev-login` is replaced by
  `POST /auth/customer/dev-login`, hard-disabled in production and behind
  `FEATURE_CUSTOMER_DEV_LOGIN`.

### 3.2 Identity-collision safety

`linkUserFromCentral()` now:

1. matches by `mcomUserId` first;
2. rejects a stored user whose role differs from the incoming CHS role;
3. falls back to email only for a same-role legacy user without `mcomUserId`;
4. rejects cross-role email collisions and different `mcomUserId` links;
5. writes an `AuditLog` entry for rejected/colliding identities.

### 3.3 Scoping

- New `CustomerScopeService` derives the customer from the JWT and rejects
  suspended/deleted profiles.
- Customer endpoints use `@Roles('CUSTOMER')`.
- Business and admin endpoints keep their existing role guards.
- `OptionalJwtAuthGuard` lets public tracking identify a consented customer
  without gating public browsing.
- `TrackingEvent.customerId` is written only when the profile is active and
  `analyticsOptIn` is true.
- Frontend `apiClient` and `ProtectedRoute` now use role-aware login redirects.

---

## 4. Customer APIs

| Method | Path | Notes |
|---|---|---|
| `GET` | `/customer/me` | Profile, consent and counts |
| `PATCH` | `/customer/me` | Display name, avatar, account opt-in |
| `GET` | `/customer/dashboard` | Recent saves/redemptions/notifications |
| `GET` | `/customer/discover` | Approved public offers with saved/followed flags |
| `GET` | `/customer/offers/:id/state` | Saved/following state for one item |
| `GET` | `/customer/saved-offers` | Paged saves |
| `POST` / `DELETE` | `/customer/saved-offers/:id` | Idempotent save/unsave |
| `GET` | `/customer/follows` | Followed businesses and groups |
| `POST` / `DELETE` | `/customer/follows/businesses/:id` | Idempotent follow |
| `POST` / `DELETE` | `/customer/follows/groups/:id` | Idempotent follow |
| `GET` | `/customer/coupons` | Wallet: available/used/expired with limits |
| `POST` | `/customer/coupons/:id/redeem` | Transactional, idempotent redemption |
| `GET` | `/customer/redemptions` | Redemption history |
| `GET` | `/customer/activity` | Customer-linked tracking events |
| `GET` / `PUT` | `/customer/consent` | Append-only consent history |
| `GET` | `/customer/data-export` | JSON export, audited, no hashes |
| `DELETE` | `/customer/me` | Delete/anonymise, audited |

Redemption rules:

- approved/live item and active business;
- global `maxRedemptions` and per-customer `perCustomerLimit` checked in one
  transaction;
- duplicate `idempotencyKey` returns the original redemption;
- a redemption never creates a `Conversion`.

---

## 5. Admin and business APIs

### 5.1 Admin customers

- `GET /admin/customers` (search/status/paging)
- `GET /admin/customers/summary`
- `GET /admin/customers/:id`
- `PATCH /admin/customers/:id/status`
- `POST /admin/customers/:id/export`
- `DELETE /admin/customers/:id`
- `POST /admin/customers/redemptions/:id/void`

### 5.2 Support desk

Business (`@Roles('BUSINESS')`):

- `GET/POST /dashboard/support/threads`
- `GET /dashboard/support/threads/:id`
- `POST /dashboard/support/threads/:id/messages`
- `PATCH /dashboard/support/threads/:id/resolve`
- Legacy `GET/POST /dashboard/support/messages` retained.

Admin (`@Roles('ADMIN')`):

- `GET /admin/support/threads`
- `GET /admin/support/threads/:id`
- `POST /admin/support/threads/:id/messages`
- `PATCH /admin/support/threads/:id/status`

No Agent or Account Manager identities are created. Replies are labelled
“247GBS Support”.

### 5.3 Business audit and operations

- `GET /dashboard/audit` — business-scoped, read-only.
- `GET /admin/operations/alerts` — empty rotators, expiring content/campaigns/
  subscriptions, overdue approvals and waiting support.
- `GET /admin/operations/reminders` — preview.
- `POST /admin/operations/reminders/run` — idempotent run.
- CLI: `pnpm --filter backend db:operations-reminders`.
- `Notification.dedupeKey` prevents repeat reminders.

### 5.4 Advanced analytics

- New `GET /admin/analytics/funnel` and
  `GET /dashboard/analytics/funnel`.
- Overview adds `saves`, `couponRedemptions`, `identifiedCustomers` and
  `returningCustomers`.
- Business funnel remains behind `advancedAnalytics`; admin is not gated.
- Funnel definitions keep redemptions distinct from confirmed sales.

---

## 6. Frontend

### 6.1 Customer

- `/customer/login` (CHS consumer link plus dev-only seeded login).
- `/account` overview.
- `/account/discover`, `/account/saved`, `/account/coupons`,
  `/account/redemptions`, `/account/activity`, `/account/businesses`,
  `/account/groups`, `/account/notifications`, `/account/privacy`,
  `/account/settings`.
- `CustomerLayout`, `CustomerOfferCard`, `SaveOfferButton`,
  `FollowBusinessButton`, `ConsentBanner`.
- Storefront header shows “Sign in”/“My account”; offer detail adds save/follow;
  redeem records wallet redemptions for signed-in customers.
- `/privacy` public privacy page.

### 6.2 Business

- `/dashboard/support` threaded support UI.
- `/dashboard/notifications` in-app notification list.
- `/dashboard/audit` read-only audit history.
- Navigation entries added.
- Analytics page adds saves, signed-in customers and funnel cards.
- Expiry reminders surface through notifications.

### 6.3 Admin

- `/admin/customers` list/detail, suspend/restore, export, delete and void
  redemption.
- `/admin/support` inbox and replies.
- `/admin/operations` alerts and reminder runner.
- Navigation entries added.
- Admin dashboard Phase 5 placeholder replaced with live links.
- Analytics page adds the customer funnel and new metrics.

---

## 7. Feature flags and environment

Backend:

```text
FEATURE_CUSTOMER_ACCOUNTS=true
FEATURE_CUSTOMER_DASHBOARD=true
FEATURE_CUSTOMER_NOTIFICATIONS=true
FEATURE_CUSTOMER_DATA_EXPORT=true
FEATURE_SUPPORT_DESK=true
FEATURE_OPERATIONAL_ALERTS=true
FEATURE_CUSTOMER_DEV_LOGIN=true   # local only
CUSTOMER_CONSENT_VERSION=2026-12-03
```

Frontend:

```text
VITE_CUSTOMER_DEV_LOGIN=true      # local only
```

`FEATURE_CUSTOMER_DEV_LOGIN` is ignored when `NODE_ENV=production`, and the
endpoint returns 403.

---

## 8. Verification performed

Commands:

```bash
pnpm --filter backend build
pnpm --filter backend test -- --runInBand
pnpm --filter mcom_link build
```

Results:

- Backend build: passed.
- Backend tests: 13 suites / 72 tests passed.
- Frontend build: passed.
- Migration applied twice; `migrate diff` empty.
- Seed completed with Phase 5 fixtures.
- Backfill completed idempotently.

Runtime smoke checks:

- Customer dev login returns a `CUSTOMER` JWT.
- `/customer/me`, `/dashboard`, `/discover`, `/saved-offers`, `/follows`,
  `/coupons`, `/redemptions`, `/activity`, `/consent` all return `200`.
- Save/unsave and offer-state endpoints work.
- Customer → admin endpoint returns `403`; admin → customer endpoint returns
  `403`.
- Coupon redemption succeeds once, replays idempotently and rejects a second
  use with `409`.
- Admin customer list/summary, support threads, operations alerts/reminders,
  and analytics funnel return `200`.
- Reminder run twice: first created 4, second created 0/skipped 4.
- Export returns the expected keys; account deletion removes the user and
  invalidates the token.
- Browser checks: customer dashboard, discover, save, coupons, privacy, public
  storefront, business support/audit and admin customers/support/operations/
  analytics render without console errors.

---

## 9. Deferred items

- **P5-13 / P5-14** (AM and Agent performance reporting) remain deferred to
  `INT-01` / 247GBS Affiliates under D10. MCOM Links does not host those
  identities.
- **P5-12** was implemented as the business ↔ 247GBS support desk, not an
  agent messaging workspace.
- **P5-17** uses rotator/approval/support/subscription alerts because local
  tasks were removed by D10.
- **P5-18** is a business audit view; task audit is out of scope.

---

## 10. Follow-ups for Phase 6

- Add a real scheduler or external cron for `db:operations-reminders` in each
  environment.
- Add email-provider configuration for customer notifications if marketing or
  transactional email is enabled.
- Consider daily aggregate tables if funnel/reporting queries become slow.
- Include customer routes and consent flows in the accessibility and
  penetration-test scopes.
