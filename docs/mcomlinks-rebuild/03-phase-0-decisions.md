# Phase 0 — Decision Record, Contracts and Rollback

- **Status:** ✅ Complete — 2026-12-03
- **Date:** 2026-12-03
- **Owner:** 247GBS / MCOMLinks engineering
- **Scope:** Phase 0 of `02-rebuild-context-roadmap-and-todo.md` (P0-01 to P0-20)

Phase 0 does not add the new product surface. It removes blockers, records the
contracts that Phase 1 will build on, and makes the current system safe to
migrate incrementally.

---

## 1. Locked decisions (D1–D8)

| ID | Decision | Status |
|---|---|---|
| D1 | Evolve the current system into a superset; keep CHS auth, billing and exposure layers as entitlements | Locked |
| D2 | Evolve the schema in place; add columns/tables, backfill, use feature flags and preserve rollback | Locked |
| D3 | Phase 1 is the Foundation; Phase 0 (this document) precedes it | Locked |
| D4 | New documentation lives in `docs/mcomlinks-rebuild/`; `apps/mcom_link/doc/` remains legacy reference | Locked |
| D5 | 247GBS controls all central rotators; businesses submit/request, never publish | Locked |
| D6 | Public browsing requires no registration; customer accounts are optional and Phase 5 | Locked |
| D7 | High Street, Group and Business Campaign are distinct records, routes and tracking contexts | Locked |
| D8 | QR codes resolve through a controlled resolver; they never point at mutable content or unapproved URLs | Locked |
| D9 | Only `BUSINESS` may authenticate to MCOM Links via CHS; admins use the local admin login only | Locked |
| D10 | Agents, Account Managers and affiliates live in 247GBS Affiliates; business ↔ agent work is backend-to-backend, never a local MCOM Links dashboard | Locked |

---

## 2. Rotation strategy contract (P0-02)

Four strategies are confirmed. They are stored in `RotatorConfig.type` and
implemented in `StorefrontService`.

| Strategy | Selection | Fairness / memory | Configuration |
|---|---|---|---|
| `sequential` | Ordered list: `offerSequence` first, then remaining approved offers by premium/createdAt. Pointer advances 0→n−1 and wraps. | Deterministic reach for every item in the cycle; no item skipped. | `offerSequence` JSON array of offer IDs |
| `random` | Weighted random selection on every request (`weight` defaults to 1). | Probabilistic. The pointer is not used. | `weights` JSON object `{ offerId: weight }` |
| `scarcity` | Sequential order, but exhausted items are skipped (`claims >= limit`). Falls back when every item is exhausted. | Every eligible item is shown until its cap is reached. | `scarcityLimits` JSON object `{ offerId: number }`; `0`/unset = unlimited |
| `split` | `offerSequence` is expanded by weight (`weight` copies of each item), then cycles. | Deterministic proportional share. | `offerSequence` + `weights` |

Additional rules:

- Offers must be `approved`, currently inside `startDate`/`endDate`, and their
  business must not be billing-suspended or expired.
- A business with `featureFlags.priorityBoost` gets a 2× weight multiplier.
- `fallbackBehavior='link'` with `customLink` returns a redirect; otherwise the
  branded fallback offer is returned.
- The rotator pointer update is optimistic (`WHERE pointer = oldPointer`) so
  concurrent scans cannot corrupt rotation state.

---

## 3. Billing and entitlement mapping (P0-03)

The existing plan system remains the entitlement source. The new arrangements
consume it; they do not replace it.

| Arrangement | Entitlement rule (current / proposed) | Status |
|---|---|---|
| High Street participation | Included in an active business plan. Storefront hides any business whose subscription is not `active` or whose plan/membership has lapsed. | Implemented |
| Group participation | Base High Street participation plus group permission. Paid add-on and quota behaviour to be confirmed with product. | Proposed |
| Business Campaign | Paid add-on; requires an active plan and campaign quota. | Proposed |
| Brand / National Campaign | Requires `allowNationalNetwork` (or explicit CPM/fixed-slot agreement). | Current flag exists |

Enforcement points:

- `ActiveSubscriptionGuard` and `QuotaGuard` protect business writes.
- `StorefrontService` excludes suspended/lapsed businesses from every strategy.
- Admin billing suspension is recorded on `BusinessProfile.subscriptionStatus`.

---

## 4. CHS roles and scopes (P0-04, revised 2026-12-03)

MCOM Links is **business-only**. Agents, Account Managers, consultants and
affiliates operate in 247GBS Affiliates and never hold a local role here.

| Local role | Source | Notes |
|---|---|---|
| `ADMIN` | Local email/password | Only role allowed to use password login; never via CHS |
| `BUSINESS` | CHS SSO | The only CHS role admitted to MCOM Links |
| `CUSTOMER` | CHS SSO (reserved) | No customer dashboard yet; blocked until Phase 5 |

`ALLOWED_LINKS_ROLES = ['BUSINESS']` in
`src/mcom/central/central.service.ts` is the enforcement point. CHS
`AGENT`, `CONSULTANT`, `ACCOUNT_MANAGER`, `PARTNER`, `CUSTOMER` and `ADMIN`
are rejected before any local user is created or updated.

`normalizeRole()` in `src/common/domain.constants.ts` no longer maps
`CONSULTANT` to a local role. See
[`06-ecosystem-boundaries.md`](./06-ecosystem-boundaries.md) for the full
identity matrix and the planned 247GBS backend-to-backend contract.

---

## 5. Glossary (P0-05)

| Term | Definition |
|---|---|
| **MCOMLinks / MCOMQLinks** | The platform. Code uses `MCOMLinks`; marketing may use `MCOMQLinks`. |
| **High Street** | A physical location/area with a shared rotator (today's `Location`). |
| **Group** | A named collection of businesses with governance and a shared rotator. |
| **Rotator** | A configured sequence/weighting of approved promotional items shown to customers. |
| **Rotator Item** | One item's position, weight, dates and pause state inside a rotator. |
| **Campaign** | A requested/configured promotion with a start/end and reporting context. |
| **Business Campaign** | A campaign dedicated to one business. |
| **Brand / Partner Campaign** | A platform or third-party brand campaign with disclosure. |
| **Promotional Item** | The future umbrella for products, services, offers, coupons and banners. |
| **Offer** | A promotional item with a CTA (claim, redeem or redirect). |
| **Coupon** | An offer with a redemption code and instructions. |
| **QR Code** | A printable code that resolves through `/q/:code`. |
| **Dynamic Link** | A controlled destination record behind a QR code. |
| **Impression** | A rendered rotator item. |
| **View** | An item visible long enough to count as engagement. |
| **Lead** | A customer who submitted contact details for a claim. |
| **Conversion** | A confirmed redemption/sale attributed to an item. |

---

## 6. Open decisions (recorded, not guessed)

These require 247GBS/product sign-off. Proposed defaults are recorded so work is
not blocked, but they are **not** treated as locked.

| # | Decision | Proposed default | Status |
|---|---|---|---|
| 1 | Exact four strategies | `sequential`, `random`, `scarcity`, `split` as defined above | Proposed (implemented) |
| 2 | AM identity in CHS | **Locked (D10):** Account Managers live in 247GBS Affiliates; no local MCOM Links role | Locked |
| 3 | Customer identity | CHS consumer; no customer dashboard yet, so customer login is blocked until Phase 5 | Proposed |
| 4 | Billing applicability | High Street included; Group/Business Campaign paid add-ons | Proposed |
| 5 | Group administration | Admin-controlled in Phase 3; self-service later | Proposed |
| 6 | Brand/affiliate disclosure | Mandatory disclosure text field + admin approval | Proposed |
| 7 | Public domain | Keep current domain; legacy `/r/:id` remains supported | Proposed |
| 8 | Campaign overlap | One active rotator placement per item per context; explicit priority | Proposed |
| 9 | Multi-branch businesses | One business, many locations; branch-level reporting | Proposed |
| 10 | Approval SLA | 2 business days target; reason required on reject/change | Proposed |
| 11 | Data retention | Tracking 24 months, leads 24 months, audit 7 years | Proposed |
| 12 | QR artwork ownership | 247GBS generates; businesses may print approved artwork | Proposed |
| 13 | Customer notifications | In-app first, email second | Proposed |
| 14 | Localisation | UK-only, GBP-only at launch | Proposed |
| 15 | PWA vs native | Existing PWA is sufficient for Phase 1–5 | Proposed |

---

## 7. Target schema draft (P0-15)

This is the Phase 0 review slice; the full target model is in
`02-rebuild-context-roadmap-and-todo.md` section 6.

### Phase 0 additions (implemented)

| Model | Change | Reason |
|---|---|---|
| `Offer` | `businessId` (nullable → backfilled, FK to `BusinessProfile`) | Stable ownership instead of free-text names |
| `Offer` | `redemptionInstructions`, `googleMapsLocation`, `targetRadius` | Persist fields the business UI already collected |
| `Offer` | indexes on `businessId`, `status` | Ownership and rotator queries |
| `Activity` | `metadata` JSON text | Persist lead contact and event context |

### Phase 1 schema draft (not implemented yet)

- `Business`: canonical business record linked to CHS account.
- `Product`, `Service`: reusable catalog items.
- `PromotionalItem` + `OfferDetail` + `Coupon`: migrate `Offer` behind a
  dual-read/projection window.
- `Approval`, `Task`, `Notification`, `AuditLog`.
- `BusinessAssignment` (Account Manager / Agent), replacing `BusinessProfile.agentId`
  over time.
- `HighStreet`, `Group`, `GroupMembership`: Phase 2/3.
- `Rotator`, `RotatorItem`, `Campaign`, `CampaignParticipant`: Phase 2/3.
- `QRCode`, `DynamicLink`, `TrackingEvent`, `Lead`, `Conversion`: Phase 4/5.

### Migration order

1. Apply `prisma/phase0-migration.sql` (or `prisma db push`) to add nullable
   columns and indexes.
2. Deploy code that writes `businessId` on every new offer.
3. Run `pnpm --filter backend db:backfill-offer-business`.
4. Run `pnpm --filter backend db:report-data-quality` until it exits cleanly.
5. Keep the legacy-name fallback for one release, then make `businessId`
   required and drop the fallback in Phase 1.

---

## 8. API conventions (P0-16)

| Area | Convention |
|---|---|
| Base path | Existing controllers stay at root (`/dashboard/...`, `/r/...`, `/admin/...`); new public routes use `/h`, `/g`, `/c`, `/b`, `/q`. |
| Auth | `Authorization: Bearer <JWT>`; role + ownership checks in services. |
| Errors | Nest shape `{ statusCode, message, error }` plus optional machine `code` (e.g. `QUOTA_EXCEEDED`). |
| Pagination | Future list endpoints use `?page=1&limit=20`; response `{ items, total, page, limit }`. |
| Filtering | Explicit query parameters; never accept a raw Prisma filter. |
| Idempotency | Money/QR mutations accept `Idempotency-Key`; tracking events must be safe to retry. |
| Audit | Every admin/business mutation records actor, action, target, before/after once `AuditLog` exists (Phase 1). |
| Dates | ISO-8601 UTC on the wire; database timestamps in UTC. |

---

## 9. Feature flags and rollback (P0-19)

| Flag | Default | Behaviour when changed |
|---|---|---|
| `FEATURE_BUSINESS_ID_SCOPING` | `true` | `false` reverts offer reads/writes to legacy `businessName` scoping |
| `FEATURE_LEAD_CAPTURE` | `true` | `false` rejects `quick_claim` while leaving clicks/redeems working |
| `VITE_STOREFRONT_SOURCE` | `backend` | `single` uses the legacy `/r/:id` one-offer endpoint instead of `/r/:id/pool` |

`VITE_USE_MOCK` is now hard-disabled in production builds in
`src/api/constants.ts`; it only works when `import.meta.env.DEV` is true.

Rollback steps:

1. Set the relevant flag; no code deploy required for backend flags.
2. For storefront issues, set `VITE_STOREFRONT_SOURCE=single` and redeploy the
   frontend.
3. Database rollback: columns are nullable and additive, so old code keeps
   working. To fully remove them, run the inverse of
   `prisma/phase0-migration.sql` after confirming no consumer reads them.

---

## 10. Phase 0 completion map

| Task | Deliverable |
|---|---|
| P0-01 | This decision record |
| P0-02 | Section 2 rotation contract |
| P0-03 | Section 3 billing mapping |
| P0-04 | Section 4 role mapping |
| P0-05 | Section 5 glossary |
| P0-06 | `04-phase-0-audit-and-baseline.md` mock audit |
| P0-07 | Production mock guard in `src/api/constants.ts` |
| P0-08 | Backend `/r/:id/pool` + `StorefrontPage` backend wiring |
| P0-09 | Tracking whitelist and validation in `StorefrontService` |
| P0-10 | Conditional lead capture in `CTAButton` |
| P0-11 | Functional edit and Save Draft in `OffersPage` |
| P0-12 | `Offer.businessId`, backfill + ID-scoped ownership |
| P0-13 | `db:report-data-quality` script |
| P0-14 | `domain.constants.ts` + `access-control.ts` |
| P0-15 | Section 7 schema draft |
| P0-16 | Section 8 API conventions |
| P0-17 | Seed fixtures + `prisma/fixtures/phase0-future.json` |
| P0-18 | Jest specs for auth, offer ownership, rotator/fallback, tracking |
| P0-19 | Section 9 flags and rollback |
| P0-20 | `db:phase0-baseline` + recorded baseline |
