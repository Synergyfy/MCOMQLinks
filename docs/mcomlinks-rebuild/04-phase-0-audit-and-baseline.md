# Phase 0 — Mock-Data Audit and Baseline

- **Status:** ✅ Complete — 2026-12-03
- **Date:** 2026-12-03
- **Environment used for verification:** local PostgreSQL 18 database seeded with
  `apps/backend/prisma/seed.ts` (see “Verification” below).

---

## 1. Mock-data audit (P0-06)

Every production path was reviewed for imports from `src/mock/`.

| File | Mock usage | Production exposure | Phase 0 action |
|---|---|---|---|
| `src/pages/StorefrontPage.tsx` | Imported `mock/rotatorEngine.getOfferPool` | **Yes — customer rotator** | Fixed: now calls `src/api/storefront.ts` → `GET /r/:id/pool` |
| `src/api/mockHandler.ts` | Full offline API (offers, locations, business, plans, admin) | Only when `USE_MOCK` | Guarded: `USE_MOCK` is impossible in production builds |
| `src/App.tsx` | `getHomeSettings()`, `mockAdData` | Yes — public marketing home | Documented; home CMS/ads are Phase 1/4 work. Not part of the customer rotator |
| `src/components/AgentLayout.tsx` | `mockAgents` for the signed-in agent identity | Yes — agent workspace chrome | Documented; replace with session/agent profile in Phase 1 |
| `src/components/PromoBanner.tsx` | `getPromoSettings()` (localStorage) | Yes — promo banner | Documented; replace with CMS setting in Phase 1 |
| `src/pages/PromoPricingPage.tsx` | `getPromoSettings()` | Yes — promo pricing page | Documented; replace with CMS setting in Phase 1 |
| `src/pages/admin/AdminPromoControl.tsx` | Read/write promo settings in localStorage | Yes — admin promo control | Documented; backend promo API already exists and will be wired in Phase 1 |
| `src/pages/admin/AdminOfferManager.tsx` | `mockSeasons` fallback | Yes — admin seasons selector | Documented; seasons API exists, fallback is non-blocking |
| `src/pages/agent/BusinessCommLogPage.tsx` | `mockCommLogs` fallback | Yes — agent comm log | `agent/comm` API exists; wire in Phase 1 |
| `src/pages/dashboard/OffersPage.tsx` | Imported the `Offer` type from `mock/offers` | Type-only import | Fixed: imports from `src/types` |

### Production mock guard (P0-07)

`src/api/constants.ts` now computes:

```ts
const mockRequested = import.meta.env.VITE_USE_MOCK === 'true';
export const USE_MOCK = import.meta.env.DEV && mockRequested;
```

A production build cannot enable mock mode even if `VITE_USE_MOCK=true` is set,
and logs a console error when the mistake is detected.

### Customer storefront backend wiring (P0-08)

- New backend endpoint: `GET /r/:locationId/pool`.
- It returns `{ offers, location, exposureType }`.
- It applies the same eligibility, billing, weighting and fallback rules as the
  single-offer rotator endpoint.
- `StorefrontPage` no longer imports the mock engine.
- Emergency rollback: `VITE_STOREFRONT_SOURCE=single` uses the legacy
  `GET /r/:id` endpoint.

---

## 2. Critical defects resolved

| Defect | Resolution |
|---|---|
| Offer ownership by business name | `Offer.businessId` + ID-first ownership checks with legacy fallback |
| Storefront used mock engine | Backend pool endpoint wired into the page |
| `quick_claim` rejected by tracking whitelist | Added `QUICK_CLAIM`/`REDIRECT`; email/phone validated and stored in `Activity.metadata` |
| CTA required email/phone for every action | Only `claim` requires contact; redeem/redirect do not |
| Offer edit button inert | Edit modal now loads the offer and `PATCH`es it |
| “Save Draft” did nothing | Saves an actual `draft` through create/update |
| Business status silently ignored | Create/edit now accepts `draft`/`submitted`; admin-only statuses are rejected with 403 |
| QR direct mutable URL | Deferred to Phase 4 (documented) |
| No customer/AM roles | Role constants added; auth/dashboard deferred as planned |

---

## 3. Data-quality report (P0-13)

Command:

```bash
pnpm --filter backend db:report-data-quality
```

Local result after seeding:

```text
MCOMLinks Phase 0 data-quality report
------------------------------------
Offers total:                    3
Offers without businessId:       0
Offers with unknown businessId:  0
Businesses without offers:       0

Duplicate business profile names:
  none

Orphan business names on unlinked offers:
  none
```

The command exits non-zero when an ownership issue is present, so it can be used
as a deploy gate.

Backfill command:

```bash
pnpm --filter backend db:backfill-offer-business
```

Local result: `linked: 0, ambiguous: 0, orphaned: 0` (the seed already writes
IDs).

---

## 4. Baseline snapshot (P0-20)

Command:

```bash
pnpm --filter backend db:phase0-baseline
```

Local seeded baseline:

```text
capturedAt: 2026-12-03T12:49:31.799Z
users: 6
businessProfiles: 3
agents: 1
offers: 3
activities: 2375
locations: 2
rotatorConfigs: 2
plans: 3
planVariants: 9
memberships: 0
seasons: 0

offersByStatus:
  approved: 3

activitiesByType:
  SCAN: 1542
  CLAIM: 522
  REDEMPTION: 311
```

Run the same command against staging/production before applying the migration
and store the output with the release notes.

---

## 5. Verification performed

| Check | Result |
|---|---|
| Backend unit tests | 4 suites / 16 tests passed |
| Backend build (`prisma generate && nest build`) | Passed |
| Frontend production build (`tsc -b && vite build`) | Passed |
| `GET /r/loc-peckham-01/pool` | 200, returns real offers + location |
| `GET /r/loc-peckham-01` | 200, returns next offer and advances pointer |
| `GET /r/unknown/pool` | 200, branded fallback |
| Suspended business | Excluded from pool; restored automatically when active |
| `QUICK_CLAIM` with email/phone | 200, lead persisted in `Activity.metadata` |
| `QUICK_CLAIM` with invalid email | 400 `Invalid email address` |
| Unknown tracking type | 400 `Unsupported engagement type` |
| Business creates draft | 201, `businessId` set, `status=draft` |
| Business edits draft | 200, headline updated |
| Business submits | 200, `status=submitted` |
| Business self-approves | 403 |
| Cross-business offer read | 404 |
| Storefront UI (Vite preview + browser) | Real backend offer rendered, 3-dot pool, Next moved to Fashion Hub, redeem CTA had no email/phone capture |
| Production build with `VITE_USE_MOCK=true` | Mock data strings absent from the bundle; `mock mode is disabled` guard present |
| `phase0-migration.sql` | Ran twice against PostgreSQL 18 with `ON_ERROR_STOP=1`; idempotent |
