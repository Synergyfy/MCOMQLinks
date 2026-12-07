# MCOMLinks Rebuild — Context, Architecture, Phased Delivery & TODO

> **Document type:** Implementation context, current-state audit, target design, phased roadmap and delivery checklist
> **Companion documents:** [01-product-storyline-and-functional-requirements.md](./01-product-storyline-and-functional-requirements.md) · [03-phase-0-decisions.md](./03-phase-0-decisions.md) · [04-phase-0-audit-and-baseline.md](./04-phase-0-audit-and-baseline.md) · [05-phase-1-implementation.md](./05-phase-1-implementation.md) · [06-ecosystem-boundaries.md](./06-ecosystem-boundaries.md) · [07-rebuild-session-log.md](./07-rebuild-session-log.md)
> **Repository:** `mcom-links`
> **Platform owner:** 247GBS
> **Status:** Phases 0–3 complete, including product-owner sign-off — 2026-12-03. The 247GBS live integration is tracked as `INT-01` in the cross-cutting backlog.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Locked Decisions](#2-locked-decisions)
3. [Current-State Audit](#3-current-state-audit)
4. [Gap Analysis](#4-gap-analysis)
5. [Target Architecture Principles](#5-target-architecture-principles)
6. [Target Data Model](#6-target-data-model)
7. [Target Status Machines](#7-target-status-machines)
8. [Routing, QR Codes and Dynamic Links](#8-routing-qr-codes-and-dynamic-links)
9. [Tracking, Attribution and Analytics](#9-tracking-attribution-and-analytics)
10. [Roles and Permissions](#10-roles-and-permissions)
11. [Mapping the Current System to the Target System](#11-mapping-the-current-system-to-the-target-system)
12. [Phased Delivery Plan](#12-phased-delivery-plan)
13. [Detailed TODO Checklist](#13-detailed-todo-checklist)
14. [API Surface Plan](#14-api-surface-plan)
15. [Frontend Route and Navigation Plan](#15-frontend-route-and-navigation-plan)
16. [In-Place Data Migration Plan](#16-in-place-data-migration-plan)
17. [Acceptance Criteria Traceability](#17-acceptance-criteria-traceability)
18. [Risks and Mitigations](#18-risks-and-mitigations)
19. [Open Product Decisions](#19-open-product-decisions)
20. [Definition of Done and Quality Gates](#20-definition-of-done-and-quality-gates)
21. [Change Log](#21-change-log)

---

# 1. Executive Summary

MCOMLinks today is a working first-generation rotator platform. It has:

- A NestJS/Prisma backend with CHS SSO.
- A React/Vite frontend with marketing, storefront, business, agent and admin screens.
- A location-based rotator supporting `sequential`, `random`, `scarcity` and `split`.
- A single generic `Offer` entity.
- Subscription plans, memberships, quotas, feature flags and billing enforcement.
- Partial analytics based on scan/claim activity.
- Direct QR links pointing at `/r/:locationId`.

The rebuild expands the product from a single “offer on a location rotator” model into a four-dashboard promotional network:

- **Business dashboard** — products, services, offers, coupons, participation, campaign requests, QR/links, performance and support.
- **Admin dashboard** — network control, businesses, content approvals, High Street/Group/Business/Brand campaigns, QR and analytics.
- **Customer experience** — public offer discovery and optional customer accounts.
- **Account Manager / Agent workspace** — assigned businesses, operational tasks, submissions, reviews and support.

The agreed direction is to **evolve the current system into a superset**, not discard it:

- Keep CHS authentication and the MCOM billing/entitlement layer.
- Keep the existing National/Hyper-local/Nearby concepts as optional entitlement or packaging concepts.
- Add High Street, Group and Business Campaign arrangements as first-class domain objects.
- Add the missing product/service, approval, assignment, task, QR/dynamic-link and tracking entities.
- Migrate existing data in place.
- Deliver in phases, with the Phase 1 foundation first.

The most important structural correction is that **promotional content must be owned by a real `Business` record, not by a free-text `businessName`**. Everything else — permissions, campaigns, attribution, reporting and administration — depends on that relationship being reliable.

---

# 2. Locked Decisions

| # | Decision | Choice | Implication |
|---|---|---|---|
| D1 | Relationship to existing model | **Evolve into superset** | Keep CHS auth, billing and existing exposure layers as entitlement/packaging. Add the new arrangements and entities on top. |
| D2 | Database strategy | **Evolve schema in place** | Add tables/columns, backfill existing data, switch reads/writes behind feature flags, preserve rollback. |
| D3 | First implementation phase | **Foundation per the product document** | Phase 1 delivers schema, roles/permissions, business/admin submissions and approvals, and the assignment/task foundation. Groups, campaigns, QR and customer features are stubbed or deferred. |
| D4 | Documentation location | **`docs/mcomlinks-rebuild/`** | This document and the product narrative live here. Existing `apps/mcom_link/doc/` PRDs remain legacy references. |
| D5 | Network control | **247GBS controls all rotators** | Businesses can submit/request, never configure or publish central rotators. |
| D6 | Public browsing | **No mandatory registration** | Customers can browse rotator/campaign content without an account. Registration is optional and phase 5. |
| D7 | Destination separation | **High Street, Group and Business Campaign are distinct** | Separate domain records, separate public routes, separate tracking context. |
| D8 | Dynamic QR | **QR codes resolve through a controlled resolver** | QR codes must not point directly at mutable content or unapproved external URLs. |

---

# 3. Current-State Audit

## 3.1 Repository and runtime

| Area | Current state |
|---|---|
| Monorepo | Turborepo + pnpm workspaces |
| Apps | `apps/backend` (NestJS), `apps/mcom_link` (React/Vite) |
| Packages | `packages/common` (minimal), `packages/typescript-config` |
| Backend stack | NestJS 11, Prisma 4, PostgreSQL, Passport JWT, Swagger |
| Frontend stack | React 19, Vite 7, React Router 7, PWA plugin |
| Deployment | Backend has Vercel serverless handler; frontend has `vercel.json` |
| Tests | Very limited: one Nest app controller spec and an e2e placeholder |
| Data | Prisma seed creates plans, three offers, one demo location, fake activity |

Key files:

- `apps/backend/src/app.module.ts`
- `apps/backend/src/main.ts`
- `apps/backend/prisma/schema.prisma`
- `apps/mcom_link/src/main.tsx`
- `apps/mcom_link/src/App.tsx`
- `apps/mcom_link/vite.config.ts`

## 3.2 Authentication and roles

- `BUSINESS` and `AGENT` users authenticate via MCOM Central Hub OAuth.
- `ADMIN` can authenticate with email/password via `POST /auth/login`.
- Non-admin email/password login is explicitly rejected in `auth.service.ts`.
- `CONSULTANT` from CHS maps to local `AGENT`.
- Local roles are `ADMIN | AGENT | BUSINESS`. There is no `ACCOUNT_MANAGER`, no `CUSTOMER`, and no fine-grained permission model.
- Role checks are coarse class-level decorators via `@Roles(...)` and `RolesGuard`.
- Business scoping is done by matching `Offer.businessName` to the current user’s `BusinessProfile.name`.

Consequences:

- An Account Manager cannot be represented without changing role mapping.
- A customer cannot have an account without a new role/profile.
- Agent-created business accounts receive a password but cannot use it, because only admins may email/password login.
- Business scoping is fragile because names can change or collide.

## 3.3 Domain model

### Existing Prisma models

`User`, `Activity`, `Offer`, `SupportMessage`, `BusinessProfile`, `Location`, `RotatorConfig`, `SystemLog`, `GlobalConfig`, `SeasonalRule`, `Plan`, `PlanTierLevel`, `PlanVariant`, `PlanPrice`, `Membership`, `MembershipPayment`, `CmsSetting`, `PromoBanner`, `AdUnit`, `AgentCommLog`.

### Current relationships

- `User 1:1 BusinessProfile` for business owners.
- `BusinessProfile N:1 User` via `agentId` for agent assignment.
- `Offer` has **no foreign key** to `BusinessProfile`; ownership is `Offer.businessName` text.
- `Location 1:1 RotatorConfig`.
- `RotatorConfig` stores rotation type, offer sequence JSON, weights JSON, scarcity limits JSON and a pointer.
- `Activity` records interaction type and optional `offerId`, but no business/campaign/rotator/QR IDs.
- `Plan` / `PlanVariant` / `PlanPrice` / `Membership` model MCOM ecosystem billing.
- `AdUnit` is a separate homepage/sidebar ad model, not part of rotators.
- `AgentCommLog` captures agent contact notes per business.

### Missing models required by the new document

`Rotator` (generic), `RotatorItem`, `RotatorLocation`, `Group`, `GroupMembership`, `Campaign`, `CampaignParticipant`, `QRCode`, `DynamicLink`, `BusinessProduct`, `BusinessService`, `PromotionalOffer` (as a distinct entity), `Coupon`, `BusinessAssignment`, `Task`, `TrackingEvent`, `Lead`, `Conversion`, `Approval`, `Notification`, `AuditLog`, customer saved/followed/redemption models, and brand/partner models.

## 3.4 Rotator engine

Current backend: `apps/backend/src/storefront/storefront.service.ts`.

Behavior:

- `GET /r/:locationId` looks up a `Location` by ID or slug.
- If no location/config, returns a branded fallback.
- Loads `Offer` rows with `status = approved` and valid dates.
- Excludes offers whose business name is locked out by billing/subscription state.
- Applies plan `priorityBoost` as a 2x weight multiplier.
- Supports `random` weighted selection.
- Supports `split` by expanding an offer sequence using weights.
- Defaults to a sorted sequence and uses `config.pointer`.
- Supports `scarcity` using `claims` against configured limits.
- Records an `Activity` row of type `SCAN` and increments `Offer.scans`.
- Advances the pointer with an optimistic `updateMany` on the old pointer value.
- Returns the selected offer and location metadata.

Strengths:

- Pointer update is atomic against stale writes.
- Fallback exists.
- Billing lockout is enforced.
- Weighted random and scarcity exist.

Weaknesses:

- No concept of High Street/Group/Business Campaign rotator types.
- `Location` is overloaded as high street/mall/market.
- No `RotatorItem` table; sequence is JSON.
- No campaign or QR attribution.
- `split` is implemented by duplicating offers in an in-memory sequence.
- Scarcity uses `claims`, not a dedicated delivery counter.
- No preview endpoint, no draft/active rotator lifecycle.
- No pagination or item-level reporting.
- No support for multiple rotators at one location or multiple locations per rotator.

## 3.5 Customer-facing storefront

Current public frontend: `apps/mcom_link/src/pages/StorefrontPage.tsx`.

Important finding: the customer storefront does **not** call the backend rotator. It imports `getOfferPool` from `apps/mcom_link/src/mock/rotatorEngine.ts`, which filters `mockOffers` in the browser. The real `/r/:locationId` backend is only partially used by claim/redeem pages and tracking calls.

Other current behavior:

- `CTAButton` requires email and phone for every offer type, including redirect and redeem. This blocks frictionless public browsing and contradicts “no mandatory registration”.
- It sends `/r/:locationId/track/:offerId/quick_claim`, but the backend `ALLOWED_TRACK_TYPES` whitelist does not include `QUICK_CLAIM`/`quick_claim`, so the request would be rejected.
- `OfferCard` contains “ghost lead” presentation logic based on in-browser calculations.
- Claim, redeem and confirmation pages read offer data from `/r/offer/:offerId`.
- Public pages have no customer account, saved offers, coupon wallet or QR activity.
- The fallback path exists, but public browsing relies on mock data in development.

## 3.6 Dashboards that exist

| Dashboard | Routes | What exists | Gaps |
|---|---|---|---|
| Business | `/dashboard`, `/dashboard/offers`, `/dashboard/analytics`, `/dashboard/billing`, `/dashboard/settings`, `/dashboard/support` | Overview stats, single-type offer creation, list/status, analytics, billing, settings, support messages | No product/service split, no coupon model, no participation, no campaign requests, no QR/links, no AM/agent distinction, no rich lifecycle |
| Admin | `/admin`, `/admin/locations`, `/admin/offers`, `/admin/merchants`, `/admin/seasons`, `/admin/identity`, `/admin/health`, `/admin/ad-approval`, `/admin/plans`, `/admin/promo`, `/admin/home-cms` | Network stats, locations/rotators, offer approval, merchants, seasons, identity, health, ads, plans, CMS | No products/services, groups, business campaigns, brand campaigns, QR management, dynamic links, approvals queue, AM/agent assignment, tasks |
| Agent | `/agent`, `/agent/portfolio`, `/agent/onboard`, `/agent/performance`, `/agent/business/:id`, `/agent/business/:id/logs` | Portfolio, onboarding, performance, business detail, comm logs | No Account Manager role, no tasks, no submitted work/review, no product/offer preparation workflow, no campaign request assistance |
| Customer | None | Public storefront only | No account, saved offers, coupons, redemptions, followed businesses, groups, notifications |

## 3.7 Billing and plans

- Plans are stored locally and also managed through MCOM Central.
- Plan families currently seeded: `Hyper-local` (free), `Nearby Expansion`, `National Network`.
- Tier levels: `STANDARD` (90 days), `PRO` (180 days), `PRO_PLUS` (calendar year).
- `Membership` is 1:1 with `User`; payments are tracked separately.
- `ActiveSubscriptionGuard`, `FeatureFlagGuard` and `QuotaGuard` gate features and quotas.
- Storefront visibility applies “No Payment = No Visibility”.
- Webhooks from MCOM Central activate/cancel/expire packages.

The new product document does not mention billing or subscription tiers. Under D1, billing remains as an entitlement and eligibility layer, but it must not be the primary product model. The new arrangement model is:

- High Street participation.
- Group participation.
- Individual business campaign.

Billing may determine whether a business is eligible for one or more of these, but it must not leak into the domain model as the only visibility rule.

## 3.8 Tracking and analytics

Current tracking:

- Backend `Activity` rows with `type`, `description`, optional `offerId`, visitor ID, device and interest score.
- `Offer.scans` and `Offer.claims` counters.
- Storefront tracking endpoint whitelist: `SCAN`, `CLAIM`, `REDEMPTION`, `VIEW`, `CLICK`, `DIRECTIONS`, `CALL_CLICK`, `ENGAGEMENT`, `SAVE`.
- Frontend has a local mock tracker using `localStorage`; it is not the production analytics path.
- Analytics endpoints count `Activity` rows and produce scan/claim totals and a 7-day timeline.
- Agent analytics aggregate by business name.
- Admin stats aggregate global scan/claim/location/offer counts.
- `getEngagement` returns hardcoded “interest score”, “average view time” and “repeat scanner rate” placeholders.

Missing:

- Impressions.
- Offer views as a distinct event.
- Unique visitors.
- QR scans and QR attribution.
- Rotator/campaign attribution.
- Leads with consent and status.
- Confirmed conversions/sales.
- Export-friendly reporting.
- Event-level destination and metadata.
- Privacy/consent state.

## 3.9 QR codes

Current behavior in `apps/mcom_link/src/pages/admin/LocationManager.tsx`:

- QR image URL = `https://api.qrserver.com/v1/create-qr-code/?...&data=<origin>/r/<locationId>`.
- Download is a generated PNG.
- No QR record, no slug, no destination resolver, no scan statistics, no audit trail.
- The QR directly embeds the rotator URL, so changing routing requires changing the QR.
- The UI calls it a “Production QR Asset”, but there is no persistence or management.

This directly conflicts with the dynamic QR requirement.

## 3.10 Mock data and partially wired screens

- `VITE_USE_MOCK=true` routes API calls through `apps/mcom_link/src/api/mockHandler.ts`.
- Many admin and agent screens call real endpoints, but mock mode can intercept them.
- `StorefrontPage` always uses mock data.
- `mockHandler` returns fixed data for several routes and silently returns `{}` for unmatched routes.
- Mock data diverges from the database and from the new product model.
- The admin dashboard includes a “heatmap” placeholder.
- Agent dashboard copy says “3 Actions Required” regardless of actual data.
- Business dashboard includes a hardcoded membership upgrade message.
- “Save Draft” on the business offer modal only closes the modal; it does not save a draft.
- The edit button on the business offers table has no action.
- Admin offer edit sends only a subset of fields.
- Admin billing toggle uses `offer.billingStatus`, but billing lives on `BusinessProfile`, not `Offer`.

## 3.11 Documentation and tests

- Existing PRDs under `apps/mcom_link/doc/` describe a previous model:
  - Admin platform.
  - Business owner dashboard.
  - Agents/account managers.
  - Monetization/billing.
  - Rotator engine.
  - Front-facing rotator.
- Root `GEMINI.md`, `ROTATOR_UPDATE_PHASE2.md` and `ROTATOR_WEIGHT_EXPLAINED.md` describe the older sequential/weighted layer model.
- These are useful history but are not the canonical rebuild specification.
- There is no comprehensive automated test suite for ownership, approvals, rotator selection, QR resolution or analytics attribution.

## 3.12 Critical defects to address in Phase 0

| Defect | Evidence | Impact |
|---|---|---|
| Offer ownership by business name | `Offer.businessName` string, no `businessId` | Renames/collisions break ownership, permissions and reporting |
| Storefront uses mock engine | `StorefrontPage.tsx` imports `mock/rotatorEngine` | Production customers do not use real rotator data |
| `quick_claim` not whitelisted | `CTAButton.tsx` sends it; `storefront.service.ts` rejects unknown types | Lead capture silently fails |
| CTA requires email/phone for all actions | `CTAButton.tsx` validation | Blocks no-registration browsing and simple redirects |
| Agent-generated password cannot log in | `auth.service.ts` admin-only password login | Onboarded business credentials are unusable |
| QR is a direct mutable URL | `LocationManager.tsx` | No dynamic routing, no scan attribution, no audit |
| Offer edit button is inert | `OffersPage.tsx` | Businesses cannot edit offers in the UI |
| “Save Draft” does not save | `OffersPage.tsx` modal footer | Misleading UX and lost work |
| Hardcoded analytics values | `offers.service.ts` engagement | Misleading business performance |
| No customer role/dashboard | Routes/schema | Cannot satisfy Part 4 of the product document |
| No AM role | Role map | Cannot satisfy Account Manager responsibilities |
| No QR/task/approval/audit models | Schema | Cannot satisfy core admin/agent requirements |

---

# 4. Gap Analysis

Classification: **Exists** = usable today; **Partial** = some implementation but not compliant; **Missing** = no meaningful implementation; **Conflict** = current design contradicts the target.

| Domain | Target requirement | Current state | Classification | Required work |
|---|---|---|---|---|
| Business identity | Recognise CHS business details | SSO exists; profile upsert exists | Partial | Add CHS account ID, location hierarchy and sync; stop duplicating data |
| Business dashboard | Products, services, offers, coupons, participation, campaigns, QR, performance, support | Offer-only dashboard | Partial | Restructure navigation and domain modules |
| Products/services | Reusable catalog and MCOM Mall selection | None | Missing | Add catalog models, APIs and UI |
| Offers/coupons | Distinct offer types and coupon fields | One generic `Offer` entity | Conflict | Add offer detail and coupon models; migrate |
| Approval workflow | Draft → submitted → under review → changes → approved → scheduled → active → paused → expired/rejected/completed | Five statuses, offer-only | Partial | Add `Approval`, full statuses and transition rules |
| High Street rotator | Shared rotator for a high street | `Location` + `RotatorConfig` | Partial | Introduce High Street and generic Rotator/Item models |
| Group rotator | Group-owned shared campaign | None | Missing | Add Group, GroupMembership, group campaign/rotator |
| Business campaign | Request and admin-configured dedicated campaign | None | Missing | Add campaign request and campaign models |
| Brand/partner campaigns | National/brand advertiser placements | `AdUnit` only, separate from rotators | Missing | Add Brand and brand campaign model, integrate with rotators |
| Rotator items | Per-item order, weight, priority, pause, dates | JSON sequence on one config | Conflict | Add `RotatorItem` table and admin UI |
| Rotation strategies | Confirm exact four strategies | Four implemented: sequential/random/scarcity/split | Partial | Confirm product definition, formalize strategy contract and tests |
| Dynamic QR | QR records, resolver, destination changes, audit | Direct QR image to `/r/:id` | Missing | Add QRCode, DynamicLink and `/q/:code` resolver |
| Customer storefront | Browse real rotator/campaign content | Mock engine | Conflict | Wire backend, add campaign-aware routes |
| Customer accounts | Optional CHS consumer accounts, saved offers, coupons, redemptions, follows | None | Missing | Add customer role/profile and Phase 5 features |
| Account Manager | Relationship owner distinct from Agent | Only `AGENT` | Missing | Add role, assignment model and permissions |
| Agent tasks | Create/accept/work/submit/review/complete with audit | None | Missing | Add Task, Approval/audit and workspace UI |
| Business assignment | Admin assigns AM/Agent | Single `agentId` | Partial | Add BusinessAssignment with primary role and history |
| Tracking | Impression, view, click, scan, lead, conversion with attribution | Scan/claim activity only | Partial | Add TrackingEvent/Lead/Conversion and attribution |
| Analytics | Filter by date/city/borough/high street/business/group/rotator/campaign/brand/QR/AM | Basic aggregates | Partial | Add reporting service, dimensions and exports |
| Notifications | In-app and optional email for approvals, tasks, expiries | None | Missing | Add Notification model and dispatch service |
| Audit | Who changed what, when, before/after | `SystemLog` only | Partial | Add AuditLog and instrument mutations |
| Permissions | Role + ownership + assignment scoping | Coarse roles; name-based ownership | Conflict | Centralize authorization and use IDs |
| Billing | Preserve MCOM plans/entitlements under superset | Fully implemented | Exists | Decouple from domain, map entitlement to new arrangements |
| Documentation | Canonical rebuild docs | Legacy PRDs plus this set | Partial | Keep legacy as history; use this folder as source of truth |
| Tests | Ownership, approvals, rotator, QR, tracking | Minimal | Missing | Add unit/integration/e2e suites |
| Mobile/PWA | Mobile-first, installable | PWA configured; UI responsive | Partial | Validate all new dashboards and public pages |

---

# 5. Target Architecture Principles

1. **247GBS is the control plane.** Businesses submit and request; Admin approves, configures and activates.
2. **Separate the concepts.** Rotator, Campaign, RotatorItem, QRCode, DynamicLink, TrackingEvent and Offer are distinct.
3. **Everything belongs to an ID.** Business ownership, campaign participation and analytics use foreign keys, never names.
4. **One record, many contexts.** An approved promotional item can be eligible for a High Street rotator, a group campaign and a business campaign without being duplicated.
5. **Destinations are controlled.** Public entry points resolve through 247GBS-owned routing; no open redirects.
6. **Tracking is first-class.** Every public interaction carries its business/campaign/rotator/QR context where available.
7. **Approval is a workflow, not a boolean.** Content, campaigns and tasks have explicit states and audit.
8. **Entitlements gate eligibility, not the domain model.** Billing can decide whether a business may participate, but the rotator/campaign model remains independent.
9. **Backwards compatibility.** Existing `/r/:locationId` links and business data continue to work during migration.
10. **Mobile-first and low-friction.** Customers browse without forced registration; dashboards remain simple and non-technical.
11. **Auditability and privacy.** Destinations, approvals and administrative actions are auditable; customer tracking respects consent.
12. **Phased delivery.** Each phase ends with demonstrable business value and a clean migration boundary.

---

# 6. Target Data Model

The target model below is the domain target. Because the schema will be evolved in place, some Prisma model names may temporarily remain (`BusinessProfile`, `Location`, `Offer`) while the domain layer exposes the new concepts. Renames should use `@@map` or compatibility views to avoid a risky big-bang migration.

## 6.1 Identity and access

| Entity | Purpose | Key relationships |
|---|---|---|
| `User` | Login identity for Admin, Business, Agent, Account Manager, Customer | 1:1 profile by role; memberships; assignments |
| `BusinessProfile` (domain: `Business`) | Business account and CHS-linked identity | 1:N products, services, offers, campaigns, assignments |
| `CustomerProfile` | Optional consumer account linked to CHS consumer identity | 1:N saved offers, coupons, redemptions, follows |
| `StaffProfile` (optional) | Role-specific metadata for Agent/AM | 1:1 User |
| `BusinessAssignment` | Primary AM and task-based agent assignment | Business ↔ User, role, primary flag, history |
| `Role`/`Permission` (code-level or table) | Fine-grained permission catalogue | Used by guards and UI |
| `Membership` | Existing MCOM entitlement | 1:1 User; determines eligibility/quotas |
| `MembershipPayment` | Existing payment record | 1:N Membership |

Recommendation: keep `User.role` for coarse routing, but add permission checks based on assignment and ownership. Do not encode business ownership in JWT claims alone; resolve it server-side.

## 6.2 Location and group hierarchy

| Entity | Purpose | Key relationships |
|---|---|---|
| `HighStreet` (evolved from `Location`) | A named high street with city, borough, postcode, status | 1:N businesses; 1:N rotators; campaigns |
| `BusinessLocation` | A business branch/address, if multi-branch | Business ↔ HighStreet |
| `Group` | A collection of businesses with a shared promotion | 1:N memberships; 1:N rotators/campaigns |
| `GroupMembership` | Business membership in a group | Group ↔ Business, role/status |
| `GroupAdministrator` (or membership role) | Authorised group coordinator, subject to 247GBS | User/Group |

`HighStreet` may be implemented by evolving `Location` first, then renaming with `@@map("Location")` once code is ready. Keep `Location.id` as `highStreetId` during migration for compatibility.

## 6.3 Catalog and promotional content

| Entity | Purpose | Key relationships |
|---|---|---|
| `BusinessProduct` | A product that can be promoted | Business 1:N; optional MCOM Mall reference |
| `BusinessService` | A service that can be promoted | Business 1:N |
| `PromotionalItem` | The canonical item displayed in a rotator/campaign | Business; optional product/service/offer/coupon; approval; rotator items; campaign participants |
| `PromotionalOffer` | Offer-specific details: pricing, terms, redemption instructions | 1:1 or N:1 with `PromotionalItem`; optional `Coupon` |
| `Coupon` | Coupon code, limits, validity, redemption rules | 1:1/N:1 with offer/item |
| `SeasonalRule` | Existing seasonal date window | Optional tag on items/campaigns |

Recommended `PromotionalItem` fields:

- `id`
- `businessId`
- `itemType` (`PRODUCT`, `SERVICE`, `OFFER`, `COUPON`, `ANNOUNCEMENT`)
- `title`, `shortDescription`, `imageUrl`, `mediaType`
- `destinationType` (`INTERNAL`, `EXTERNAL`, `PHONE`, `EMAIL`, `BOOKING`)
- `destinationUrl`, `ctaLabel`, `ctaType`
- `category`
- `status`
- `startDate`, `endDate`
- `createdById`, `preparedByAgentId`, `approvedById`, `approvedAt`
- `archivedAt`
- `metadata` JSON
- timestamps

The `Offer` table can be migrated into `PromotionalItem` plus `PromotionalOffer`. During transition, keep `Offer` readable and dual-write or project it into the new tables.

## 6.4 Rotators and campaigns

| Entity | Purpose | Key relationships |
|---|---|---|
| `Rotator` | Display configuration for a promotional context | HighStreet/Group/Business/Brand; 1:N items; QR/dynamic links |
| `RotatorItem` | A specific approved item in a rotator | Rotator ↔ PromotionalItem; order/weight/priority/status |
| `RotatorLocation` | Optional mapping for rotators spanning multiple locations | Rotator ↔ HighStreet |
| `Campaign` | Organised promotional activity with objective, audience, dates and status | Optional business/group/brand; participants; QR/links; tracking |
| `CampaignParticipant` | Business/item participation in a campaign | Campaign ↔ Business/PromotionalItem |
| `Brand` | National/partner/affiliate advertiser | 1:N brand campaigns; optional locations |
| `CampaignRequest` (or `Campaign` with type request) | Business request awaiting admin review | Business; reviewer; approval |

`Rotator` fields should include:

- `id`, `key`/`slug`, `name`
- `rotatorType` (`HIGH_STREET`, `GROUP`, `BUSINESS_CAMPAIGN`, `BRAND`, `SPECIAL`)
- `highStreetId?`, `groupId?`, `businessId?`, `brandId?`, `campaignId?`
- `status` (`DRAFT`, `CONFIGURED`, `SCHEDULED`, `ACTIVE`, `PAUSED`, `CLOSED`)
- `strategy` (`SEQUENTIAL`, `RANDOM`, `SCARCITY`, `SPLIT` — to be confirmed)
- `configuration` JSON (weights, limits, fallback, display rules)
- `startDate`, `endDate`
- `createdById`, `activatedById`, `activatedAt`, timestamps

`RotatorItem` fields:

- `id`, `rotatorId`, `promotionalItemId`, `businessId`
- `position`, `weight`, `priority`
- `status` (`ELIGIBLE`, `INCLUDED`, `PAUSED`, `REMOVED`)
- `startDate`, `endDate`, `pausedAt`, `pauseReason`
- `createdById`, timestamps

## 6.5 QR codes and dynamic links

| Entity | Purpose | Key relationships |
|---|---|---|
| `QRCode` | Managed physical/digital code | 1:1 or N:1 `DynamicLink`; destination context |
| `DynamicLink` | Controlled resolver record | Target rotator/campaign/offer; audit/versioning |
| `LinkDestinationHistory` or `AuditLog` | Destination changes over time | DynamicLink |

`QRCode` fields:

- `id`, `publicCode` (unguessable slug), `label`
- `destinationType` (`HIGH_STREET`, `GROUP`, `BUSINESS_CAMPAIGN`, `OFFER`, `BRAND_CAMPAIGN`)
- `rotatorId?`, `campaignId?`, `offerId?`, `businessId?`
- `status` (`DRAFT`, `ACTIVE`, `PAUSED`, `RETIRED`)
- `artworkUrl?`, `createdById`, `createdAt`, `lastScanAt?`
- `metadata` JSON

`DynamicLink` fields:

- `id`, `qrCodeId?`, `slug`, `targetType`, `targetId`
- `status` (`ACTIVE`, `PAUSED`, `RETIRED`)
- `fallbackUrl?`, `allowedHosts` JSON
- `version`, `createdById`, `updatedById`, timestamps

## 6.6 Tracking, leads and conversions

| Entity | Purpose | Key relationships |
|---|---|---|
| `TrackingEvent` | Immutable interaction record | Optional business/campaign/rotator/item/QR/link/offer/customer |
| `Lead` | Captured customer enquiry/claim | Business, offer, campaign, tracking event |
| `Conversion` | Confirmed sale/booking/redemption | Business, offer, campaign, lead, external reference |
| `Redemption` | Customer coupon redemption | Customer, coupon, business, campaign |
| `SavedOffer` | Customer saved item | Customer ↔ PromotionalItem |
| `FollowedBusiness` | Customer follows business | Customer ↔ Business |
| `CustomerGroup` | Customer follows/joins group | Customer ↔ Group |

`TrackingEvent` fields:

- `id`
- `eventType` (`QR_SCAN`, `IMPRESSION`, `OFFER_VIEW`, `CLICK`, `LEAD`, `REDEMPTION`, `CONVERSION`, `SAVE`, `DIRECTIONS`, `CALL_CLICK`, `ENGAGEMENT`)
- `sessionId` (required for public events)
- `customerId?`
- `businessId?`
- `campaignId?`
- `rotatorId?`
- `rotatorItemId?`
- `qrCodeId?`
- `dynamicLinkId?`
- `offerId?` / `promotionalItemId?`
- `destinationUrl?`
- `device?`, `userAgentHash?`, `ipHash?`
- `consentState?`
- `metadata` JSON
- `occurredAt`, `createdAt`

Use append-only inserts. Do not mutate historical tracking rows.

## 6.7 Workflow, notifications and audit

| Entity | Purpose |
|---|---|
| `Approval` | Approval decision for content, campaign, task or destination |
| `Task` | Operational work assigned to Agent/AM |
| `TaskSubmission` | Work submitted for review with notes/assets |
| `Notification` | In-app notification for users |
| `AuditLog` | Before/after record for sensitive mutations |
| `SupportMessage` | Existing business support messaging; extend to conversation model if needed |
| `AgentCommLog` | Existing relationship notes; keep for CRM history |

`Approval` should record `entityType`, `entityId`, `status`, `requestedById`, `reviewerId`, `decisionNotes`, `changesRequested`, `decidedAt`.

`Task` should record `createdById`, `assignedToId`, `businessId?`, `campaignId?`, `type`, `priority`, `status`, `dueAt`, `acceptedAt`, `submittedAt`, `reviewedById`, `reviewNotes`, `completedAt`.

## 6.8 Entitlements

Keep existing:

- `Plan`
- `PlanTierLevel`
- `PlanVariant`
- `PlanPrice`
- `Membership`
- `MembershipPayment`

Add an entitlement resolver that answers:

- Can this business participate in a High Street rotator?
- Can it join a group campaign?
- Can it request a business campaign?
- Can it use nearby/cross-high-street placement?
- Can it access national/brand placement?
- What quotas apply (active items, campaigns, locations, images)?

The resolver should combine business status, membership status, plan feature flags, quotas and Admin overrides. This keeps billing out of the rotator algorithm itself.

---

# 7. Target Status Machines

## 7.1 Promotional content / offer

```text
DRAFT
  -> SUBMITTED
  -> UNDER_REVIEW
  -> CHANGES_REQUIRED -> SUBMITTED
  -> APPROVED
  -> SCHEDULED
  -> ACTIVE
  -> PAUSED -> ACTIVE
  -> EXPIRED
  -> COMPLETED
  -> REJECTED
```

Rules:

- Only the owning business (or assigned agent/AM with permission) may edit a draft or changes-required item.
- Editing approved live content that changes offer, price, destination or terms must create a new review/approval version.
- Admin may pause or remove content at any time.
- Expiry is automatic at `endDate`.
- Rejection requires a reason visible to the business.

## 7.2 Rotator

```text
DRAFT -> CONFIGURED -> SCHEDULED -> ACTIVE -> PAUSED -> ACTIVE -> CLOSED
```

Rules:

- Only Admin may create, configure, activate, pause or close a rotator.
- Activation requires at least one eligible item.
- Preview must be possible before activation.
- Closing preserves history and analytics.

## 7.3 Campaign

```text
DRAFT -> REQUESTED -> UNDER_REVIEW -> CHANGES_REQUIRED -> REQUESTED
      -> APPROVED -> SCHEDULED -> ACTIVE -> PAUSED -> ACTIVE
      -> COMPLETED
      -> REJECTED / CANCELLED
```

Rules:

- Business submits a request; Admin reviews and configures.
- Group and brand campaigns follow the same control model.
- Campaigns have their own destination/QR/tracking identity.
- A campaign cannot silently become a High Street rotator or vice versa.

## 7.4 Task

```text
CREATED -> ASSIGNED -> ACCEPTED -> IN_PROGRESS -> SUBMITTED
        -> CHANGES_REQUESTED -> IN_PROGRESS
        -> APPROVED -> COMPLETED
        -> CANCELLED
```

Rules:

- Task creation by Admin, AM or business support request.
- Agent accepts assigned work.
- Submission records who submitted and when.
- Review by AM/Admin; approval or changes.
- Full audit trail is required.

## 7.5 QR code / dynamic link

```text
QR: DRAFT -> ACTIVE -> PAUSED -> ACTIVE -> RETIRED
LINK: DRAFT -> ACTIVE -> PAUSED -> ACTIVE -> RETIRED
```

Rules:

- QR public code never changes.
- Destination changes create an audit record/version.
- Retired codes resolve to a controlled fallback, not an error.
- Only Admin may change destinations.

---

# 8. Routing, QR Codes and Dynamic Links

## 8.1 Canonical public routes

| Route | Purpose | Notes |
|---|---|---|
| `/r/:locationId` | Legacy high street rotator entry | Keep working; resolve to the matching High Street rotator |
| `/h/:highStreetSlug` | Canonical High Street Rotator | New primary route |
| `/g/:groupSlug` | Group Campaign/Rotator | Must not fall back to High Street |
| `/c/:campaignSlug` | Individual Business Campaign | Must retain business campaign identity |
| `/b/:brandSlug` | Brand/Partner Campaign | Admin-controlled |
| `/q/:publicCode` | Dynamic QR resolver | Records scan, resolves destination, redirects/renders |
| `/offer/:offerId` | Offer/item detail | May be internal or redirect to approved external destination |
| `/business/:slug` | Optional public business profile | Only if product approves it |

## 8.2 Resolver flow

For `/q/:publicCode`:

1. Validate the code exists and is active.
2. Record a `QR_SCAN` tracking event **before** resolution, with QR code ID, session ID, device metadata and consent state.
3. Resolve `DynamicLink` to its assigned target.
4. Validate target type and that the target is active/eligible.
5. Validate external destination against an allowlist/approved destination record.
6. Redirect or render the correct experience.
7. If the target is invalid, resolve to a 247GBS-controlled fallback page. Never expose an open redirect or raw error.

## 8.3 Security requirements

- QR public codes must be unguessable (crypto-random), not sequential IDs.
- Dynamic links must not accept arbitrary client-supplied destination URLs.
- Destination changes must be audited with actor, before/after and timestamp.
- External redirects must use an allowlist or approved destination record.
- Rate-limit resolver endpoints and tracking ingestion.
- Do not leak customer PII in URLs.
- Respect consent; do not set non-essential cookies before consent where required.
- Keep legacy `/r/:locationId` resolution deterministic and traceable.

---

# 9. Tracking, Attribution and Analytics

## 9.1 Event definitions

| Event | When it fires | Required context |
|---|---|---|
| `QR_SCAN` | A QR resolver is hit | QR code, link, session, timestamp |
| `IMPRESSION` | A promotional item is actually rendered/visible in a rotator/campaign | Business, item, rotator/campaign, session |
| `OFFER_VIEW` | A customer opens an item detail | Item, business, rotator/campaign |
| `CLICK` | Customer activates a CTA | Item, business, destination, rotator/campaign |
| `LEAD` | Customer submits a lead/claim form with consent | Business, item, campaign, contact data, consent |
| `REDEMPTION` | A coupon/offer is redeemed | Coupon, business, customer/session |
| `CONVERSION` | A confirmed sale/booking is recorded by an approved mechanism | Business, campaign, value, external reference |
| `SAVE` | Customer saves an offer | Customer, item |
| `DIRECTIONS` / `CALL_CLICK` | Customer taps location/phone | Business, item |

## 9.2 Metric definitions

- **Impressions:** count of `IMPRESSION` events. Not unique.
- **Unique visitors:** distinct `sessionId` (or `customerId` where known) over the period. Never present impressions as unique people.
- **Offer views:** count of `OFFER_VIEW` events. May be lower than impressions.
- **Clicks:** count of `CLICK` events.
- **QR scans:** count of `QR_SCAN` events.
- **Leads:** count of `LEAD` events/records with consent.
- **Confirmed sales:** count/sum of `CONVERSION` records that are confirmed by an approved mechanism.
- **Conversion rate:** define denominator explicitly (for example clicks → leads, or leads → confirmed sales). Do not mix denominators.
- **Attribution:** retain business, campaign, rotator, item and QR IDs on every event. External sales are only “attributed” when a tracking/confirmation mechanism exists.

## 9.3 Reporting dimensions

Admin and business reporting should support filters by:

- Date range.
- City.
- Borough.
- High Street.
- Business.
- Group.
- Rotator.
- Campaign.
- Brand.
- QR code.
- Agent/Account Manager.

Reports should support CSV export where required by the product document.

---

# 10. Roles and Permissions

## 10.1 Roles

> **Revision 2026-12-03 (D9/D10):** `AGENT`, `ACCOUNT_MANAGER` and affiliate
> roles are not MCOM Links users. They sign in to 247GBS Affiliates. The matrix
> below describes the ecosystem capability model, not local MCOM Links screens.
> MCOM Links only admits `BUSINESS` via CHS and `ADMIN` via local login.

| Role | Purpose |
|---|---|
| `ADMIN` | 247GBS control plane: all businesses, content, rotators, campaigns, QR, approvals, assignments, analytics, settings |
| `BUSINESS` | Own business content, participation, campaign requests, own QR/links and analytics, support |
| `ACCOUNT_MANAGER` | Assigned portfolio relationship, coordination, task assignment/monitoring, review where authorised |
| `AGENT` | Assigned operational work: uploads, offer preparation, task completion |
| `CUSTOMER` | Optional consumer account: saved offers, coupons, redemptions, follows, notifications |

`CONSULTANT` from CHS can map to `ACCOUNT_MANAGER` or `AGENT` depending on the CHS permission set. This must be confirmed with CHS (see Open Decisions).

## 10.2 Permission principles

- Admin always passes.
- Business access is scoped by `businessId`.
- Agent/AM access is scoped by `BusinessAssignment` and task assignment.
- Customer access is scoped by `customerId`.
- Never trust a client-supplied `businessId`; derive it from the authenticated user/assignment.
- Admin-only: rotator configuration, campaign activation, QR destination changes, global analytics, plan configuration, business suspension.
- AM/Agent cannot publish content or activate campaigns unless an explicit Admin-granted permission exists.
- All sensitive mutations write an `AuditLog`.

## 10.3 Extended permission matrix

| Capability | Business | Agent | Account Manager | Customer | Admin |
|---|---|---|---|---|---|
| View business profile | Own | Assigned | Assigned | No | All |
| Manage products/services | Own | Assigned/assist | Assigned/coordinate | No | All |
| Manage offers/coupons | Own | Assigned/assist | Assigned/coordinate | No | All |
| Submit for approval | Own | Assigned/assist | Assigned/coordinate | No | All |
| Approve content | No | No | Only if authorised | No | Yes |
| Request High Street participation | Own | Assist | Coordinate | No | Configure |
| Create/activate High Street rotator | No | No | No | No | Yes |
| Create/join group campaign | Request/participate | Assist | Coordinate | View/follow | Yes |
| Request business campaign | Own | Assist | Coordinate | No | Yes |
| Approve/activate campaigns | No | No | Only if authorised | No | Yes |
| Configure rotators | No | No | No | No | Yes |
| Generate/manage QR codes | View assigned | View assigned | View assigned | View own activity | Yes |
| Change QR destination | No | No | No | No | Yes |
| View business analytics | Own | Assigned | Assigned | Own activity | All |
| View network analytics | No | No | Limited if authorised | No | Yes |
| Assign businesses/tasks | No | No | Only if authorised | No | Yes |
| Review task work | No | No | Only if authorised | No | Yes |
| Manage all businesses | No | No | No | No | Yes |
| Manage own customer profile | No | No | No | Yes | Yes |

---

# 11. Mapping the Current System to the Target System

| Current | Target | Migration approach |
|---|---|---|
| `User.role = BUSINESS/AGENT/ADMIN` | Add `ACCOUNT_MANAGER`, `CUSTOMER` | Extend role constants; update CHS mapping; add profiles and guards |
| `BusinessProfile` | `Business` domain | Keep table/model initially; add CHS account ID, location IDs, status, primary AM |
| `BusinessProfile.agentId` | `BusinessAssignment` | Backfill an assignment per existing agent; support primary AM and multiple agents |
| `Location` | `HighStreet` | Preserve `Location.id` as `highStreetId`; add borough, status, hierarchy |
| `RotatorConfig` | `Rotator` + `RotatorItem` | Create one rotator per location config; convert `offerSequence` to items; map weights/limits |
| `Offer` | `PromotionalItem` + `PromotionalOffer` / `Coupon` | Add `businessId`, backfill by name, map fields; keep legacy compatibility |
| `Offer.businessName` | `PromotionalItem.businessId` | Backfill case-insensitively; quarantine unmatched rows; never rely on name after cutover |
| `Offer.ctaType` | `destinationType`/`ctaType` | Map claim/redeem/redirect to internal/external/lead flows |
| `Offer.status` | Full content status machine | Map draft/approved/rejected/expired; add submitted/under review/changes/scheduled/active/paused/completed |
| `Activity` | `TrackingEvent` | Import historical rows with null campaign/QR context; keep legacy table for history |
| `Offer.scans/claims` | Derived counters or aggregates | Keep counters temporarily; prefer event-derived reporting |
| `AdUnit` | `Brand` + brand campaign/rotator items | Migrate approved ads into brand campaign candidates; homepage ad slot can remain separate |
| `PromoBanner` | Global announcement/notification | Keep as global UI content; not a rotator item |
| `SeasonalRule` | Seasonal tag/window on items/campaigns | Keep and reference from new records |
| Direct QR URL `/r/:id` | `QRCode` + `DynamicLink` + `/q/:code` | Create QR records for known locations; keep `/r/:id` as legacy redirect |
| `AgentCommLog` | Communication history | Keep; link to business/assignment; extend if needed |
| `SupportMessage` | Business support conversation | Keep; add conversation/notification model in Phase 5 |
| `SystemLog` | `AuditLog` + operational logs | Keep system logs; add audit for domain mutations |
| `Plan`/`Membership` | Entitlements | Keep; add entitlement resolver; do not delete |

---

# 12. Phased Delivery Plan

The source document defines Phase 1–5. This plan adds **Phase 0** (decisions and stabilization) and **Phase 6** (launch readiness). Each phase must end with a demonstrable outcome and a migration boundary.

## Phase 0 — Stabilize, Decide and Prepare (✅ complete)

**Status:** ✅ Complete — 2026-12-03
**Evidence:** [03-phase-0-decisions.md](./03-phase-0-decisions.md) · [04-phase-0-audit-and-baseline.md](./04-phase-0-audit-and-baseline.md)

**Goal:** Remove known blockers, lock contracts and make the current system a safe base for incremental delivery.

**Scope:**

- Confirm the exact four rotation strategies and their configuration contract.
- Confirm CHS role/scopes for Account Manager and Customer.
- Confirm how billing/entitlements map to the three arrangements.
- Fix critical defects: business ownership, mock storefront, tracking whitelist, CTA validation, draft/edit behavior.
- Add `businessId` to promotional content with a backfill.
- Introduce role/status constants and authorization helpers.
- Define the target schema and API conventions.
- Establish baseline tests and seed fixtures.
- Create feature flags and a rollback plan.

**Exit criteria:**

- The current storefront uses real backend data, or the mock path is explicitly dev-only and impossible in production.
- Every existing offer can be traced to a real business ID.
- No critical tracking/auth/ownership defect remains.
- Decisions D1–D8 and open decisions are recorded.
- Target schema and phase 1 API contracts are reviewed.

## Phase 1 — Core Foundation (source Phase 1) (✅ complete)

**Status:** ✅ Complete — 2026-12-03. See
[05-phase-1-implementation.md](./05-phase-1-implementation.md),
[06-ecosystem-boundaries.md](./06-ecosystem-boundaries.md),
[07-rebuild-session-log.md](./07-rebuild-session-log.md) and
[08-phase-1-security-review.md](./08-phase-1-security-review.md).

> **Revision 2026-12-03 — business-only boundary (D9/D10):** The Agent /
> Account Manager workspace, local assignments and local tasks were removed.
> Those roles live in 247GBS Affiliates; business ↔ agent work is a
> backend-to-backend integration. Completed checklist items that referenced the
> removed surfaces are historical, not current requirements. See
> [06-ecosystem-boundaries.md](./06-ecosystem-boundaries.md).

**Goal:** Deliver a coherent business/admin foundation with products, services, offers, approvals and campaign requests. Agent and Account Manager work is owned by 247GBS Affiliates and integrated later through a backend-to-backend contract.

**Scope:**

- Business identity and CHS sync (business-only SSO).
- Business dashboard restructure.
- Products and services.
- Offers and coupons.
- Content approval workflow.
- High Street/group participation views (read/request, not configuration).
- Campaign request submission (stored for admin queue).
- Admin business/content/approval/campaign-request screens.
- Notifications for approvals and campaign decisions.
- Audit logging for key mutations.
- Business ↔ 247GBS integration boundary (backend-to-backend, later
  deliverable).

**Deliberately stubbed or deferred:**

- Group creation and group rotator configuration.
- Business campaign configuration/activation.
- Brand campaigns.
- Dynamic QR resolver and QR management.
- Full analytics attribution.
- Customer accounts.
- Agent / Account Manager dashboards and local assignment/task management
  (owned by 247GBS Affiliates under D10).

**Exit criteria:**

- A business can submit a product/service and an offer/coupon, preview it and track its status.
- Admin can approve, reject or request changes with a reason.
- Only businesses can authenticate through Central Hub; admins use the local
  admin login.
- No local Agent, Account Manager or affiliate dashboard exists.
- All business access is scoped by ID and role.

## Phase 2 — High Street Rotator (✅ complete — 2026-12-03)

**Goal:** Deliver the core shared High Street promotional experience end-to-end with real content.

**Evidence:** [09-phase-2-implementation.md](./09-phase-2-implementation.md)

**Scope:**

- High Street model and admin management.
- Rotator and RotatorItem models.
- Eligible business/content calculation.
- Rotation strategy implementation and configuration.
- Preview, activate, pause and close.
- Customer-facing High Street storefront using the real backend.
- Mobile browsing, item navigation and CTA behavior.
- Fallback and expired/suspended handling.
- Business participation and performance view.
- Migration from `Location`/`RotatorConfig`.
- Dynamic QR can initially use the legacy `/r/:id` route; full resolver is Phase 4.

**Exit criteria:**

- Admin can create a High Street rotator from real businesses, add approved items, preview and activate it.
- A customer scanning a High Street code sees real approved content from the correct high street.
- Business suspension, item pause, dates and fallback behave correctly.
- The rotator works on mobile.
- The core High Street rotator is demonstrated with real participating business content.

## Phase 3 — Campaigns (✅ complete — 2026-12-03)

**Evidence:** [12-phase-3-implementation-plan.md](./12-phase-3-implementation-plan.md) · [13-phase-3-implementation.md](./13-phase-3-implementation.md) · [14-phase-3-acceptance-report.md](./14-phase-3-acceptance-report.md)

**Goal:** Deliver Group Rotators, Individual Business Campaigns and Brand/Partner campaigns as distinct experiences.

**Scope:**

- Group CRUD and membership.
- Group campaign/rotator configuration.
- Business campaign request → admin review → configuration → activation.
- Brand and partner campaign model and admin management.
- Campaign participants and scheduling.
- Separate public routes `/g`, `/c`, `/b`.
- Business campaign view and admin campaign management.
- Campaign-specific QR/link assignment (using the Phase 4 resolver when available; temporary controlled routes before that).

**Exit criteria:**

- Group campaigns contain only approved group participants.
- Business campaigns remain separate from the High Street rotator.
- Brand campaigns can target approved locations/rotators.
- Admin can preview, schedule, activate, pause and close each campaign independently.

## Phase 4 — QR Codes and Analytics (source Phase 4)

**Status:** ✅ Complete 2026-12-03, including product-owner sign-off. See [`16-phase-4-implementation.md`](./16-phase-4-implementation.md) and [`17-phase-4-acceptance-report.md`](./17-phase-4-acceptance-report.md).

**Goal:** Make QR routing controlled and measurable, and provide trustworthy attribution.

**Scope:**

- QRCode and DynamicLink models and admin management.
- QR generation, artwork download, destination assignment, activation/pause/retire.
- `/q/:code` resolver with scan recording and safe fallback.
- Destination change audit.
- TrackingEvent ingestion and attribution.
- Impressions, offer views, clicks, QR scans, leads and confirmed conversions.
- Business and admin reporting with required filters.
- CSV export where required.
- Remove direct QR URLs from production use; keep legacy redirects.

**Exit criteria:**

- High Street, group, business and brand QR codes resolve to the correct experience.
- A destination change is audited and does not break the physical QR.
- Business and admin reports show impressions, views, clicks, scans, leads and confirmed sales with clear definitions.
- No open redirect is possible.

## Phase 5 — Customer and Operational Improvements (source Phase 5)

**Status:** ✅ Complete 2026-12-03, including product-owner sign-off. See
[`19-phase-5-implementation.md`](./19-phase-5-implementation.md) and
[`20-phase-5-acceptance-report.md`](./20-phase-5-acceptance-report.md).

**Goal:** Add optional customer accounts and complete operational support.

**Scope:**

- Customer identity via CHS consumer account where available.
- Optional customer dashboard.
- Saved offers, coupons, redemptions, followed businesses, groups, QR activity, notifications.
- Coupon management and redemption integration.
- Business ↔ 247GBS support desk (AM/Agent identities remain in 247GBS
  Affiliates under D10).
- Advanced campaign analytics.
- Privacy/consent UX.

**Exit criteria:**

- Public browsing remains available without registration.
- Registered customers can save/revisit offers and view coupons/redemptions.
- Redemption activity is recorded where supported.
- Business support, operational alerts and business audit views are visible.
- Consent and privacy behavior is documented and tested.
- AM/Agent performance reporting remains an `INT-01` deliverable, not a local
  MCOM Links surface.

## Phase 6 — Launch Readiness and Hardening

**Status:** 🚧 Code hardening complete 2026-12-03; external UAT, staging load
test and penetration test sign-off pending. See
[`22-phase-6-implementation.md`](./22-phase-6-implementation.md),
[`23-phase-6-security-review.md`](./23-phase-6-security-review.md),
[`26-phase-6-uat-plan.md`](./26-phase-6-uat-plan.md),
[`27-phase-6-operations-runbook.md`](./27-phase-6-operations-runbook.md) and
[`28-phase-6-production-readiness-checklist.md`](./28-phase-6-production-readiness-checklist.md).

**Goal:** Prepare for production operation and scale.

**Scope:**

- Performance and load testing.
- Security review and penetration test.
- Accessibility audit.
- Observability: structured logs, metrics, alerts, tracing.
- Backups, restore test and retention policy.
- Rate limiting, abuse prevention and QR farming protection.
- UAT with 247GBS and real businesses.
- Runbooks, support procedures and rollout plan.
- Data migration validation and rollback rehearsal.

**Exit criteria:**

- Production readiness checklist signed off.
- Rollback and restore tested.
- Monitoring and alerting live.
- UAT acceptance criteria met.
- Support and operational runbooks published.

---

# 13. Detailed TODO Checklist

IDs are stable references for issues, PRs and phase tracking. Check items only when the acceptance evidence exists.

## Phase 0 — Stabilize, Decide and Prepare (✅ complete — 2026-12-03)

- [x] **P0-01** Create a decision record covering D1–D8 and the open decisions in Section 19.
- [x] **P0-02** Confirm the exact four rotation strategies, their names, configuration fields and fairness rules.
- [x] **P0-03** Confirm how billing/entitlements map to High Street, Group and Business Campaign participation.
- [x] **P0-04** Confirm CHS roles/scopes for `ACCOUNT_MANAGER` and `CUSTOMER`, including how `CONSULTANT` maps.
- [x] **P0-05** Define the product glossary and canonical naming (`MCOMLinks`, `MCOMQLinks`, `Rotator`, `Campaign`, `High Street`, `Group`, `QRCode`, `DynamicLink`, `PromotionalItem`).
- [x] **P0-06** Audit every production path for mock-data usage and document each one.
- [x] **P0-07** Make `VITE_USE_MOCK` impossible to enable accidentally in production builds, or isolate it behind an explicit dev-only flag.
- [x] **P0-08** Wire the customer storefront to the real backend rotator for the legacy `/r/:locationId` flow.
- [x] **P0-09** Fix the tracking contract and whitelist so every event the frontend sends is accepted and validated.
- [x] **P0-10** Remove mandatory email/phone capture from redirect/redeem flows; require it only where a lead is genuinely needed.
- [x] **P0-11** Fix “Save Draft” and offer edit behavior, or remove the controls until implemented.
- [x] **P0-12** Add `businessId` to `Offer` (nullable first), backfill by name, and switch reads/writes to the ID.
- [x] **P0-13** Add a data-quality report for orphan `businessName` values and duplicate names.
- [x] **P0-14** Introduce role constants, status constants and a central authorization helper.
- [x] **P0-15** Define target schema draft and review it against Section 6.
- [x] **P0-16** Define API conventions: base path, auth, pagination, filtering, error shape, idempotency and audit.
- [x] **P0-17** Create seed fixtures for Peckham High Street, a group, a business campaign, a brand campaign and a customer.
- [x] **P0-18** Add baseline automated tests for auth, ownership scoping, rotator selection and fallback.
- [x] **P0-19** Create feature flags for new reads/writes and a documented rollback path.
- [x] **P0-20** Record current production data counts and key reporting baselines before migration.

## Phase 1 — Core Foundation (✅ complete — 2026-12-03)

Phase 1 is complete for the business/admin foundation. The Agent / Account
Manager workspace and local assignment/task model were removed under D9/D10;
those roles belong to 247GBS Affiliates. Items marked ❌ are removed and are
**not** current requirements.

The live 247GBS integration is tracked as `INT-01` in the cross-cutting backlog,
not as a Phase 1 dependency, because no remaining Phase 1 surface requires it.

Evidence: [05-phase-1-implementation.md](./05-phase-1-implementation.md) ·
[06-ecosystem-boundaries.md](./06-ecosystem-boundaries.md) ·
[07-rebuild-session-log.md](./07-rebuild-session-log.md) ·
[08-phase-1-security-review.md](./08-phase-1-security-review.md)

### Identity, roles and business records

- [x] **P1-01** Local role constants and guard support for `BUSINESS` and `ADMIN`; `CUSTOMER` reserved. Revised by D9: agents and Account Managers are not local roles.
- [x] **P1-02** Extend `BusinessProfile` with CHS account ID, High Street/location references, borough, city, postcode and status fields.
- [x] **P1-03** Sync the canonical CHS business detail during SSO and via `POST /businesses/me/sync-from-central`.
- ❌ **P1-04** ~~Add `BusinessAssignment`.~~ Removed by D10 — 247GBS owns assignment.
- ❌ **P1-05** ~~Backfill `agentId` into `BusinessAssignment`.~~ Removed by D10; `agentId` was dropped.
- [x] **P1-06** Authorization service resolves business scope from the authenticated user.
- [x] **P1-07** Business scope enforced on every business-content endpoint; client-supplied `businessId` is ignored.
- [x] **P1-08** Audit log covers approvals, campaign requests, content changes, pauses and participation nominations.

### Catalog and content

- [x] **P1-09** `BusinessProduct` model and CRUD.
- [x] **P1-10** `BusinessService` model and CRUD.
- [x] **P1-11** `PromotionalItem` with type, destination, CTA, dates and approval fields.
- [x] **P1-12** `PromotionalOffer` with pricing, terms, redemption instructions and validity.
- [x] **P1-13** `Coupon` with code, limits, validity and redemption rules.
- [x] **P1-14** Optional MCOM Mall product/service references (`mcomProductId`, `mcomServiceId`, `mcomMallUrl`) and UI fields.
- [x] **P1-15** Customer-facing content preview before submission.
- [x] **P1-16** Draft save, submit, edit and resubmit flows.
- [x] **P1-17** Full content status machine and transition guards.
- [x] **P1-18** Editing approved live content starts a new approval version; every submission stores a version number and snapshot, and live storefront content stays visible until approval.

### Approval and campaign requests

- [x] **P1-19** `Approval` model with version, snapshot and decision history.
- [x] **P1-20** Admin approve, reject, request changes, pause and resume actions.
- [x] **P1-21** Rejection/change reasons shown to the business.
- [x] **P1-22** `CampaignRequest` submission from the business dashboard.
- [x] **P1-23** Admin campaign request queue with objective, audience, location, dates and content review.
- [x] **P1-24** Campaign request statuses and notifications.
- [x] **P1-25** “Request My Own Campaign” entry point and form.

### Participation and visibility

- [x] **P1-26** Business High Street link and participation status.
- [x] **P1-27** Group participation status placeholder until Phase 3.
- [x] **P1-28** Business can nominate approved/active items for High Street or group consideration, and withdraw the nomination.
- [x] **P1-29** Status list covers submitted, under review, approved, paused, completed and rejected; `included` is explicitly deferred to Phase 2 rotator items.
- [x] **P1-30** Read-only QR/links placeholder with 247GBS ownership messaging.

### Tasks, support and notifications

- ❌ **P1-31** ~~Add `Task` model.~~ Removed by D10 — 247GBS owns tasks.
- ❌ **P1-32** ~~Add task creation by Admin or AM.~~ Removed by D10.
- ❌ **P1-33** ~~Add task acceptance, work submission and review.~~ Removed by D10.
- ❌ **P1-34** ~~Add task audit trail and reviewer notes.~~ Removed by D10.
- ❌ **P1-35** ~~Add business support request → task conversion.~~ Descoped to the 247GBS backend-to-backend flow.
- [x] **P1-36** `Notification` model and in-app notifications for approvals, campaign decisions, pauses and content changes.
- [x] **P1-37** Feature-flagged email notification hook (`FEATURE_EMAIL_NOTIFICATIONS` + `EMAIL_WEBHOOK_URL`).

### Business dashboard UI

- [x] **P1-38** Business navigation restructured; Agent Support removed under D10.
- [x] **P1-39** Product list/create/edit with card preview and MCOM Mall reference fields.
- [x] **P1-40** Service list/create/edit with card preview and MCOM Mall reference fields.
- [x] **P1-41** Offer/coupon/promotion list/create/edit with lifecycle fields.
- [x] **P1-42** Promotion status list with lifecycle states, version badges, pause reasons and reviewer reasons.
- [x] **P1-43** Participation view with High Street, group placeholder, nomination list and content readiness.
- [x] **P1-44** Campaign request list, creation and full detail modal.
- ❌ **P1-45** ~~Support and assigned-AM/agent panel.~~ Removed by D10; support is a 247GBS integration.
- [x] **P1-46** Real API data replaces hardcoded dashboard metrics.
- [x] **P1-47** Empty, loading and error states on the new Phase 1 screens.
- [x] **P1-48** Responsive review of the new screens: auto-collapsing grids, scrollable tables and mobile modal behaviour.

### Admin dashboard UI

- [x] **P1-49** Navigation: Businesses, Approvals, Campaign Requests, Audit History. Agents/AMs and Tasks removed under D10.
- [x] **P1-50** Business list, search, status management and rich business detail page with catalog, promotions and campaign requests.
- [x] **P1-51** Product/service review queue.
- [x] **P1-52** Promotion review queue with preview data.
- [x] **P1-53** Approve/reject/request-changes actions with reasons.
- [x] **P1-54** Campaign request queue and review screen.
- ❌ **P1-55** ~~AM/Agent assignment UI.~~ Removed by D10.
- ❌ **P1-56** ~~Task creation, assignment, review and completion UI.~~ Removed by D10.
- [x] **P1-57** Audit history screen with entity and business filters.
- [x] **P1-58** Explicit deferred-phase states on the admin dashboard for rotators, groups/campaigns, QR and customer accounts.

### Agent / Account Manager UI

- ❌ **P1-59** ~~Role-aware Agent/AM workspace.~~ Removed by D10.
- ❌ **P1-60** ~~Assigned businesses list.~~ Removed by D10.
- ❌ **P1-61** ~~Workspace business detail.~~ Removed by D10.
- ❌ **P1-62** ~~Product/service preparation flow.~~ Removed by D10; becomes a B2B flow.
- ❌ **P1-63** ~~Offer/coupon preparation flow.~~ Removed by D10; becomes a B2B flow.
- ❌ **P1-64** ~~Campaign request assistance flow.~~ Removed by D10; becomes a B2B flow.
- ❌ **P1-65** ~~Task inbox.~~ Removed by D10.
- ❌ **P1-66** ~~Submitted/completed work.~~ Removed by D10.
- ❌ **P1-67** ~~Agent permission-aware publishing.~~ Removed by D10; agents have no local identity.
- ❌ **P1-68** ~~AM/Agent portfolio performance.~~ Removed by D10; 247GBS owns it.

### Ecosystem boundary

- [x] **P1-76** Business-only Central Hub SSO (`ALLOWED_LINKS_ROLES = ['BUSINESS']`); all other roles rejected.
- [x] **P1-77** Admin local email/password login only; local admins rejected from CHS.
- [x] **P1-78** Agent / Account Manager workspace, local assignments, local tasks and related UI/models removed.
- [x] **P1-79** 247GBS backend-to-backend boundary documented; affiliate API configuration placeholders added.
- [x] **P1-81** Legacy local `AGENT` / `ACCOUNT_MANAGER` cleanup script (`db:cleanup-legacy-agent-users`).

### Phase 1 verification

- [x] **P1-69** API tests cover business ownership boundaries, cross-business rejection and role-gate behavior (9 suites / 49 tests).
- [x] **P1-70** Approval workflow tests for valid and invalid transitions.
- ❌ **P1-71** ~~Task lifecycle tests.~~ Removed with the task model under D10.
- [x] **P1-72** Seed/demo data and documented end-to-end walkthrough.
- [x] **P1-73** Object-level authorization security review completed and recorded in [08-phase-1-security-review.md](./08-phase-1-security-review.md).
- [x] **P1-74** No client can set status, approval, ownership or billing fields directly.
- [x] **P1-75** Phase 1 exit criteria reviewed; product owner requested completion on 2026-12-03.
- [x] **P1-82** Unit tests prove CHS `BUSINESS` is allowed and every other role is rejected.

## Phase 2 — High Street Rotator (✅ complete — 2026-12-03)

Evidence: [09-phase-2-implementation.md](./09-phase-2-implementation.md)

### Domain and migration

- [x] **P2-01** Add `HighStreet` domain model (evolved from `Location`) with city, borough, postcode, status and hierarchy. Implemented as `HighStreet` with `@@map("Location")`.
- [x] **P2-02** Add `Rotator` and `RotatorItem` models.
- [x] **P2-03** Migrate each existing `Location` + `RotatorConfig` into a High Street rotator.
- [x] **P2-04** Convert `offerSequence` into `RotatorItem` rows with order and weights.
- [x] **P2-05** Preserve legacy `/r/:locationId` resolution during and after migration.
- [x] **P2-06** Add indexes for eligibility queries, items and reporting.

### Admin configuration

- [x] **P2-07** Build High Street list and create/edit screens.
- [x] **P2-08** Auto-identify eligible businesses from location records.
- [x] **P2-09** Show submitted/approved content per business and do not represent unapproved content as active.
- [x] **P2-10** Build rotator item selection, add, remove, reorder, weight, priority and pause.
- [x] **P2-11** Build rotator/item validity windows. Campaign restrictions move to Phase 3 with the campaign model.
- [x] **P2-12** Build rotator preview using the real selection engine.
- [x] **P2-13** Build activate, pause and close actions with audit.
- [x] **P2-14** Add zero-eligible-item warnings and activation guards.
- [x] **P2-15** Add fallback configuration and test action.
- [x] **P2-16** Add item-level and rotator-level status visibility.

### Rotation engine

- [x] **P2-17** Formalize the strategy interface for the confirmed four rotation strategies.
- [x] **P2-18** Implement sequential rotation with stable pointer semantics.
- [x] **P2-19** Implement random rotation with optional weights.
- [x] **P2-20** Implement scarcity rotation with a dedicated delivery/claim counter.
- [x] **P2-21** Implement split rotation without duplicating item rows.
- [x] **P2-22** Enforce eligibility: approved, active dates, active business, entitlement, not paused, not exhausted.
- [x] **P2-23** Ensure atomic pointer/selection under concurrency.
- [x] **P2-24** Record impressions at display time and scans at entry.
- [x] **P2-25** Implement a never-blank fallback with no raw errors.
- [x] **P2-26** Add engine unit tests for fairness, weights, limits, expiry and fallback.
- [x] **P2-27** Add concurrency/load tests for pointer advancement. Verified with 40 concurrent requests at 10-way parallelism.

### Business participation

- [x] **P2-28** Show the business’s High Street rotator, status and included items.
- [x] **P2-29** Allow the business to select approved items for inclusion consideration.
- [x] **P2-30** Show inclusion status and admin decision.
- [x] **P2-31** Show High Street performance for the business.

### Customer storefront

- [x] **P2-32** Replace the mock storefront data source with the real rotator API.
- [x] **P2-33** Build the fixed mobile-first High Street template.
- [x] **P2-34** Support swipe/scroll/navigation between promotional items.
- [x] **P2-35** Implement CTA behavior for redirect, claim, redeem and contact without unnecessary friction.
- [x] **P2-36** Implement loading, empty, fallback and expired states.
- [x] **P2-37** Ensure no 404/error page is exposed to customers.
- [ ] **P2-38** Validate performance on low-end mobile and slow networks. Deferred to Phase 6 hardening; the mobile-first template and bundle were reviewed.
- [x] **P2-39** Add QR codes for high streets using the current controlled link mechanism (full dynamic QR in Phase 4).

### Phase 2 verification

- [x] **P2-40** Demonstrate the Peckham-style scenario with real businesses and approved content.
- [x] **P2-41** Verify business suspension removes content from new displays.
- [x] **P2-42** Verify paused/expired items are skipped correctly.
- [x] **P2-43** Verify fallback when every item is ineligible.
- [x] **P2-44** Verify no cross-high-street leakage.
- [x] **P2-45** Obtain product owner sign-off on rotator behavior and mobile UX. Signed off 2026-12-03; evidence in [11-phase-2-acceptance-report.md](./11-phase-2-acceptance-report.md).

## Phase 3 — Campaigns (✅ complete — 2026-12-03)

Evidence: [13-phase-3-implementation.md](./13-phase-3-implementation.md) · [14-phase-3-acceptance-report.md](./14-phase-3-acceptance-report.md)

### Groups

- [x] **P3-01** Add `Group` and `GroupMembership` models.
- [x] **P3-02** Add Admin group management and business membership management.
- [x] **P3-03** Add optional group administrator role/coordination, subject to Admin control.
- [x] **P3-04** Build group rotator/campaign configuration.
- [x] **P3-05** Ensure group participants are limited to approved group members and approved content.
- [x] **P3-06** Build group public experience at `/g/:groupSlug`.
- [x] **P3-07** Ensure group experience cannot fall back to the High Street rotator.
- [x] **P3-08** Add group performance reporting.

### Business campaigns

- [x] **P3-09** Add `Campaign` and `CampaignParticipant` models with campaign type.
- [x] **P3-10** Implement business campaign request review workflow.
- [x] **P3-11** Build admin campaign configuration, content assignment, scheduling and activation.
- [x] **P3-12** Build business campaign detail and performance view.
- [x] **P3-13** Build public business campaign at `/c/:campaignSlug`.
- [x] **P3-14** Ensure business campaigns have their own destination, QR/link and tracking identity.
- [x] **P3-15** Ensure business campaigns do not alter shared High Street configuration.
- [x] **P3-16** Add campaign status transitions, pause and completion.

### Brand and partner campaigns

- [x] **P3-17** Add `Brand` model and partner/affiliate metadata.
- [x] **P3-18** Add brand campaign creation, targeting, dates, destination and attribution.
- [x] **P3-19** Allow brand content to be included in eligible rotators under Admin control.
- [x] **P3-20** Add required affiliate/sponsor disclosure fields.
- [x] **P3-21** Build public brand campaign at `/b/:brandSlug` where applicable.
- [x] **P3-22** Add brand campaign performance reporting.

### Phase 3 verification

- [x] **P3-23** Verify High Street, Group and Business Campaign destinations are distinct.
- [x] **P3-24** Verify a group campaign contains only its participants.
- [x] **P3-25** Verify a business campaign cannot take over the High Street rotator.
- [x] **P3-26** Verify campaign scheduling and expiry.
- [x] **P3-27** Verify Admin preview before activation.
- [x] **P3-28** Obtain product owner sign-off on the three scenarios. Signed off 2026-12-03; evidence in [14-phase-3-acceptance-report.md](./14-phase-3-acceptance-report.md).

## Phase 4 — QR Codes and Analytics

### QR and dynamic links

- [x] **P4-01** Add `QRCode`, `DynamicLink` and destination-history/audit models.
- [x] **P4-02** Add Admin QR list, create, label, assign destination and artwork download.
- [x] **P4-03** Add activate, pause, retire and test-destination actions.
- [x] **P4-04** Implement `/q/:publicCode` resolver with scan recording.
- [x] **P4-05** Implement safe fallback for paused/retired/invalid codes.
- [x] **P4-06** Enforce destination allowlisting and prevent open redirects.
- [x] **P4-07** Audit every destination change with actor and before/after.
- [x] **P4-08** Add scan and click statistics per QR code.
- [x] **P4-09** Migrate existing location QR links to managed QR records.
- [x] **P4-10** Keep `/r/:locationId` as a deterministic legacy redirect.

### Event tracking

- [x] **P4-11** Add `TrackingEvent` model and ingestion endpoint(s).
- [x] **P4-12** Record `QR_SCAN`, `IMPRESSION`, `OFFER_VIEW`, `CLICK`, `LEAD`, `REDEMPTION` and `CONVERSION`.
- [x] **P4-13** Add session ID handling and optional customer ID.
- [x] **P4-14** Add consent state and privacy-safe metadata.
- [x] **P4-15** Add event validation and rate limiting.
- [x] **P4-16** Add `Lead` model and capture flow where required.
- [x] **P4-17** Add `Conversion` model and integration/confirmation mechanism.
- [x] **P4-18** Migrate historical `Activity` rows where practical and preserve legacy reporting.

### Reporting

- [x] **P4-19** Build business performance dashboard with impressions, views, clicks, leads and confirmed sales.
- [x] **P4-20** Build admin network analytics with all required filters.
- [x] **P4-21** Add breakdowns by item, rotator, campaign and QR code.
- [x] **P4-22** Add date-range and city/borough/high-street/group/brand filters.
- [x] **P4-23** Add CSV export.
- [x] **P4-24** Add clear metric definitions in the UI and docs.
- [x] **P4-25** Add tests for attribution and denominator correctness.
- [x] **P4-26** Verify no impressions are presented as unique customers.
- [x] **P4-27** Verify external sales are only shown as attributed when a confirmation mechanism exists.

### Phase 4 verification

- [x] **P4-28** Scan a High Street QR, a group QR, a business campaign QR and a brand QR; verify each resolves correctly.
- [x] **P4-29** Change a destination and verify the physical QR still works and the change is audited.
- [x] **P4-30** Verify scan and click attribution in reports.
- [x] **P4-31** Verify open-redirect and invalid-code security tests.
- [x] **P4-32** Obtain product owner sign-off on analytics definitions. Signed off 2026-12-03; evidence in [17-phase-4-acceptance-report.md](./17-phase-4-acceptance-report.md).

## Phase 5 — Customer and Operational Improvements

### Customer accounts

- [x] **P5-01** Confirm customer identity source and CHS consumer registration flow. Implemented with a distinct CHS consumer intent and feature flag.
- [x] **P5-02** Add `CUSTOMER` role and `CustomerProfile`.
- [x] **P5-03** Add optional registration without blocking public browsing.
- [x] **P5-04** Build customer dashboard: Overview, Discover Offers, Saved Offers, QR Activity, Coupons, Redemptions, Followed Businesses, Groups, Notifications, Account.
- [x] **P5-05** Add saved offers.
- [x] **P5-06** Add coupon wallet and conditions.
- [x] **P5-07** Add redemption records where supported, with limits and idempotency.
- [x] **P5-08** Add followed businesses.
- [x] **P5-09** Add customer group discovery/following.
- [x] **P5-10** Add customer QR activity with privacy controls.
- [x] **P5-11** Add customer notifications.

### Operations and support

- [x] **P5-12** Add business ↔ 247GBS support threads, admin replies, statuses and notifications. **Revised by D10/D14: no AM/Agent messaging.**
- [ ] **P5-13** Add AM performance reporting across portfolio. **Deferred to `INT-01`; requires reversing D10.**
- [ ] **P5-14** Add Agent performance reporting. **Deferred to `INT-01`; requires reversing D10.**
- [x] **P5-15** Add advanced campaign analytics: funnel, saves/follows, coupon redemptions and returning customers.
- [x] **P5-16** Add expiry and renewal reminders for content, campaigns and subscriptions.
- [x] **P5-17** Add operational alerts for zero-content rotators, overdue approvals and support queues. **Revised: no local tasks exist.**
- [x] **P5-18** Add business audit views. **Revised: task audit is out of scope because tasks were removed by D10.**
- [x] **P5-19** Add privacy policy/consent UX and data export/delete workflows.
- [x] **P5-20** Verify customer data access is scoped and auditable.

### Phase 5 verification

- [x] **P5-21** Browse offers without registering.
- [x] **P5-22** Register and save/revisit an offer.
- [x] **P5-23** View coupons and redemptions.
- [x] **P5-24** Follow a business and a group.
- [x] **P5-25** Verify the support desk, notifications, business audit and operations views.
- [x] **P5-26** Verify consent and privacy behavior.
- [x] **P5-27** Obtain product owner sign-off. Signed off 2026-12-03; evidence in [`20-phase-5-acceptance-report.md`](./20-phase-5-acceptance-report.md).

## Phase 6 — Launch Readiness and Hardening

- [x] **P6-01** Run load tests for storefront, resolver and tracking ingestion. Local baseline captured; staging load test remains an external gate.
- [x] **P6-02** Run security review and penetration test. Internal review and fixes complete; external penetration test remains an external gate.
- [x] **P6-03** Complete accessibility audit for public and dashboard screens. Lighthouse 100 on storefront, customer and admin surfaces; manual AT pass is in UAT.
- [x] **P6-04** Add structured logging, metrics and alerting. Request IDs, JSON logs, `/metrics`, health probes and alert rules added. Full distributed tracing remains a Phase 6 follow-up decision.
- [x] **P6-05** Add uptime and error-rate dashboards. Grafana dashboard JSON added; deployment is external.
- [x] **P6-06** Add rate limiting and abuse/farming protection. Global and per-endpoint limits plus QR scan dedupe.
- [x] **P6-07** Test backup and restore. Verified dump and restore into a disposable Postgres 17 container.
- [x] **P6-08** Define and test data retention and deletion. Retention script expanded and dry-run verified.
- [ ] **P6-09** Complete UAT with 247GBS and real businesses. UAT plan ready; execution pending.
- [x] **P6-10** Publish runbooks, support procedures and incident response.
- [x] **P6-11** Rehearse migration rollback. Restore rehearsal complete; app rollback and feature-flag matrix documented.
- [ ] **P6-12** Confirm production checklist and go-live approval. Checklist complete; sign-off pending.

## Cross-Cutting Backlog

### 247GBS Affiliates integration

- [ ] **INT-01** Implement the 247GBS backend-to-backend client, authenticated service calls, task/assignment sync and webhooks. This is intentionally outside Phase 1; no Phase 1 surface depends on it.


### Security

- [ ] **X-01** Enforce object-level authorization on every endpoint.
- [ ] **X-02** Validate and sanitize all inputs and file uploads.
- [ ] **X-03** Protect SSO state and callbacks against CSRF/replay.
- [ ] **X-04** Store secrets securely and rotate credentials.
- [ ] **X-05** Prevent open redirects and QR destination tampering.
- [ ] **X-06** Add audit logging for sensitive mutations.
- [ ] **X-07** Add rate limits on authentication, tracking and resolver endpoints.

### Data and migration

- [ ] **X-08** Enforce `businessId` everywhere; remove name-based ownership.
- [ ] **X-09** Add migration validation counts and invariants.
- [ ] **X-10** Add soft delete/archive for content and campaigns.
- [ ] **X-11** Add indexes for reporting and eligibility queries.
- [ ] **X-12** Define data retention and GDPR/UK privacy behavior.
- [ ] **X-13** Add seed/demo data for every arrangement and role.

### Frontend quality

- [ ] **X-14** Remove production mock paths and dead placeholder controls.
- [ ] **X-15** Add consistent loading, empty and error states.
- [ ] **X-16** Add accessible labels, keyboard navigation and focus states.
- [ ] **X-17** Validate mobile layouts for every dashboard.
- [ ] **X-18** Ensure PWA/offline behavior does not cache sensitive data.
- [ ] **X-19** Add a shared design-system approach for new screens.

### Testing and observability

- [ ] **X-20** Add unit tests for domain rules and status transitions.
- [ ] **X-21** Add integration tests for APIs and database constraints.
- [ ] **X-22** Add end-to-end tests for the four dashboards and public scenarios.
- [ ] **X-23** Add contract tests for CHS/MCOM integrations.
- [ ] **X-24** Add analytics attribution tests.
- [ ] **X-25** Add structured logs and error reporting.
- [ ] **X-26** Add performance budgets for public pages.

### Documentation

- [ ] **X-27** Document the target schema and entity relationships.
- [ ] **X-28** Document API contracts and error semantics.
- [ ] **X-29** Document QR/destination operations and audit.
- [ ] **X-30** Document analytics definitions.
- [ ] **X-31** Document role/permission behavior.
- [ ] **X-32** Document migration and rollback runbooks.

---

# 14. API Surface Plan

The exact paths may change during implementation, but the domain boundaries should remain stable.

## 14.1 Business APIs

| Area | Suggested endpoints |
|---|---|
| Business profile | `GET /businesses/me`, `PATCH /businesses/me` |
| Products | `GET/POST /businesses/me/products`, `GET/PATCH/DELETE /businesses/me/products/:id` |
| Services | `GET/POST /businesses/me/services`, `GET/PATCH/DELETE /businesses/me/services/:id` |
| Offers | `GET/POST /businesses/me/offers`, `GET/PATCH/DELETE /businesses/me/offers/:id` |
| Coupons | `GET/POST /businesses/me/coupons`, `GET/PATCH /businesses/me/coupons/:id` |
| Submit/approval | `POST /businesses/me/promotions/:id/submit`, `POST /businesses/me/promotions/:id/resubmit` |
| Participation | `GET /businesses/me/participation`, `POST /businesses/me/participation/:id/request` |
| Campaign requests | `GET/POST /businesses/me/campaign-requests`, `GET /businesses/me/campaign-requests/:id` |
| QR/links | `GET /businesses/me/qr-codes`, `GET /businesses/me/links` |
| Analytics | `GET /businesses/me/analytics` with filters |
| Support | `GET/POST /businesses/me/support/messages` |

## 14.2 Admin APIs

| Area | Suggested endpoints |
|---|---|
| Businesses | `GET /admin/businesses`, `GET/PATCH /admin/businesses/:id`, suspend/reactivate |
| Products/services | Review and manage under `/admin/catalog/...` |
| Offers/coupons | Review and manage under `/admin/promotions/...` |
| Approvals | `GET /admin/approvals`, `POST /admin/approvals/:id/decision` |
| High Streets | `GET/POST /admin/high-streets`, `GET/PATCH /admin/high-streets/:id` |
| Rotators | `GET/POST /admin/rotators`, `PATCH /admin/rotators/:id`, `POST /admin/rotators/:id/preview`, `POST /admin/rotators/:id/activate`, `POST /admin/rotators/:id/pause`, `POST /admin/rotators/:id/close` |
| Rotator items | `GET/POST /admin/rotators/:id/items`, `PATCH/DELETE /admin/rotators/:id/items/:itemId`, reorder |
| Groups | `GET/POST /admin/groups`, memberships, campaigns |
| Business campaigns | `GET/POST /admin/business-campaigns`, review, configure, activate |
| Brand campaigns | `GET/POST /admin/brand-campaigns`, review, configure, activate |
| Campaign requests | `GET /admin/campaign-requests`, decision endpoints |
| QR codes | `GET/POST /admin/qr-codes`, `PATCH /admin/qr-codes/:id`, artwork, test |
| Dynamic links | `GET/POST /admin/dynamic-links`, destination changes |
| Assignments | `GET/POST /admin/business-assignments`, reassign |
| Tasks | `GET/POST /admin/tasks`, review/approve |
| Analytics | `GET /admin/analytics` with filters and export |
| Audit | `GET /admin/audit-logs` |

## 14.3 Agent / Account Manager APIs

| Area | Suggested endpoints |
|---|---|
| Assignments | `GET /workspace/businesses`, `GET /workspace/businesses/:id` |
| Preparation | Product/service/offer/coupon create/update on behalf of assigned business |
| Campaign requests | `GET/POST /workspace/businesses/:id/campaign-requests` |
| Tasks | `GET /workspace/tasks`, `POST /workspace/tasks/:id/accept`, `POST /workspace/tasks/:id/submit` |
| Reviews | `GET /workspace/submissions`, `POST /workspace/submissions/:id/review` |
| Performance | `GET /workspace/performance` |
| Messaging | `GET/POST /workspace/messages` |

## 14.4 Public APIs

| Area | Suggested endpoints |
|---|---|
| Legacy rotator | `GET /r/:locationId` |
| High Street | `GET /h/:slug`, `GET /h/:slug/items` |
| Group | `GET /g/:slug`, `GET /g/:slug/items` |
| Business campaign | `GET /c/:slug` |
| Brand campaign | `GET /b/:slug` |
| QR resolver | `GET /q/:publicCode` |
| Offer detail | `GET /offers/:id` or `/promotions/:id` |
| Track | `POST /tracking/events` (or internal per-context endpoint) |
| Claim/redeem | Existing claim/redeem flows, updated for new models |

## 14.5 Customer APIs

| Area | Suggested endpoints |
|---|---|
| Profile | `GET/PATCH /customer/me` |
| Saved offers | `GET/POST/DELETE /customer/saved-offers` |
| Coupons | `GET /customer/coupons` |
| Redemptions | `GET /customer/redemptions` |
| Follows | `GET/POST/DELETE /customer/followed-businesses` |
| Groups | `GET /customer/groups` |
| Activity | `GET /customer/qr-activity` |
| Notifications | `GET/PATCH /customer/notifications` |

---

# 15. Frontend Route and Navigation Plan

## 15.1 Public routes

| Route | Screen |
|---|---|
| `/` | Marketing site |
| `/pricing`, `/pricing/promo` | Pricing |
| `/login`, `/admin/login` | Auth |
| `/auth/mcom/callback` | SSO callback |
| `/h/:slug` | High Street rotator |
| `/g/:slug` | Group campaign |
| `/c/:slug` | Business campaign |
| `/b/:slug` | Brand campaign |
| `/q/:code` | Dynamic QR resolver |
| `/offer/:id` | Offer detail / redirect |
| `/claim/:offerId`, `/redeem/:offerId`, `/confirmed/:offerId` | Claim/redeem/confirmation |
| `/r/:locationId` | Legacy high street alias |

## 15.2 Business dashboard routes

| Route | Screen |
|---|---|
| `/dashboard` | Overview |
| `/dashboard/products` | Products |
| `/dashboard/services` | Services |
| `/dashboard/offers` | Offers & Coupons |
| `/dashboard/participation` | Rotator Participation |
| `/dashboard/campaigns` | My Campaigns / Requests |
| `/dashboard/qr` | QR Codes & Links |
| `/dashboard/performance` | Performance & Analytics |
| `/dashboard/support` | Account Manager / Agent & Support |
| `/dashboard/settings` | Business settings |
| `/dashboard/billing` | Existing plans/billing |

## 15.3 Admin routes

| Route | Screen |
|---|---|
| `/admin` | Overview |
| `/admin/businesses` | Businesses |
| `/admin/catalog` | Products & Services |
| `/admin/promotions` | Offers & Coupons |
| `/admin/high-streets` | High Street management |
| `/admin/rotators` | All rotators |
| `/admin/rotators/:id` | Rotator configuration |
| `/admin/groups` | Groups and group rotators |
| `/admin/business-campaigns` | Business campaigns |
| `/admin/brand-campaigns` | Brand/partner campaigns |
| `/admin/campaign-requests` | Campaign requests |
| `/admin/approvals` | Content and campaign approvals |
| `/admin/qr-codes` | QR Code & Dynamic Link Management |
| `/admin/agents` | Agents and Account Managers |
| `/admin/tasks` | Tasks & assignments |
| `/admin/analytics` | Network analytics |
| `/admin/settings` | Global settings, identity, plans, seasons, CMS |

## 15.4 Agent / Account Manager routes

Keep `/agent` for compatibility, but make navigation role-aware and add the missing sections.

| Route | Screen |
|---|---|
| `/agent` | Overview |
| `/agent/businesses` | Assigned businesses |
| `/agent/businesses/:id` | Business detail |
| `/agent/tasks` | Task inbox |
| `/agent/submissions` | Submitted work |
| `/agent/performance` | Portfolio performance |
| `/agent/messages` | Messages and support |
| `/agent/campaign-requests` | Campaign request assistance |

## 15.5 Customer routes

| Route | Screen |
|---|---|
| `/customer` | Overview |
| `/customer/discover` | Discover offers |
| `/customer/saved` | Saved offers |
| `/customer/coupons` | Coupons |
| `/customer/redemptions` | Redemptions |
| `/customer/following` | Followed businesses |
| `/customer/groups` | Groups |
| `/customer/activity` | QR activity |
| `/customer/notifications` | Notifications |
| `/customer/account` | Account |

---

# 16. In-Place Data Migration Plan

## 16.1 Principles

- Never do a big-bang schema switch.
- Add new structures as nullable/parallel, backfill, validate, then switch reads.
- Preserve existing IDs where possible for backward compatibility.
- Keep features behind flags during transition.
- Every migration has a validation query and a rollback path.
- Do not delete legacy data until the new path has been stable for an agreed period.

## 16.2 Migration sequence

### Step 1 — Inventory and baseline

- Count `User`, `BusinessProfile`, `Offer`, `Location`, `RotatorConfig`, `Activity`, `Membership`.
- Record duplicate `BusinessProfile.name` values.
- Record offers with no matching business profile.
- Record locations with no rotator config or no approved offers.
- Record existing QR links and their destinations.
- Capture reporting baselines.

### Step 2 — Add business identity

- Add nullable `businessId` to `Offer`.
- Backfill by normalized/case-insensitive business name.
- For duplicates, choose the canonical business by owner/email and flag the rest.
- For unmatched offers, create a quarantine report; do not silently attach to the wrong business.
- Add a temporary compatibility check that logs when name and ID disagree.

### Step 3 — Add High Street and rotator structures

- Create `HighStreet` records from `Location`.
- Keep a mapping table `legacyLocationId -> highStreetId`.
- Create `Rotator` records from `RotatorConfig`.
- Create `RotatorItem` records from `offerSequence`.
- Preserve `pointer` or map it to the new strategy state.
- Validate item count and order.

### Step 4 — Add promotional content structures

- Create `PromotionalItem` rows from `Offer`.
- Create `PromotionalOffer`/`Coupon` detail rows based on CTA type and fields.
- Map `status` to the new status machine.
- Keep legacy `Offer` reads available.
- Dual-write new submissions to both structures during transition if needed.

### Step 5 — Add assignments and roles

- Create `BusinessAssignment` from `BusinessProfile.agentId`.
- Map `CONSULTANT` to the agreed role.
- Add `ACCOUNT_MANAGER` and `CUSTOMER` role support.
- Validate that every assigned business has exactly one primary AM where required.

### Step 6 — Add tracking migration

- Create `TrackingEvent` from historical `Activity` where possible.
- Preserve `createdAt`, event type, offer ID and visitor/session where available.
- Campaign/QR/rotator context will be null for historical rows.
- Keep `Activity` for historical reporting until the new reports are validated.

### Step 7 — Add QR records

- Create `QRCode` records for known locations.
- Create `DynamicLink` records targeting the corresponding High Street rotator.
- Keep `/r/:locationId` as a legacy redirect.
- Audit and retire direct external QR image URLs gradually.

### Step 8 — Switch reads

- Enable new read paths behind feature flags.
- Compare old vs new counts and selections.
- Switch business/admin screens domain by domain.
- Switch public routes domain by domain.

### Step 9 — Stop legacy writes

- Stop writing to legacy JSON sequences and name-based offer ownership.
- Keep legacy columns/tables read-only.
- Archive after the agreed stability period.

### Step 10 — Cleanup

- Remove dead code and mock paths.
- Rename domain models/columns where safe.
- Update documentation and seeds.
- Archive legacy PRDs as historical references.

## 16.3 Rollback

- Keep feature flags for each switched read/write path.
- Preserve legacy tables and columns until Phase 6.
- Back up before each migration batch.
- Validate row counts and key invariants after each step.
- Document the exact rollback command/procedure per migration.

---

# 17. Acceptance Criteria Traceability

This table maps the source document’s acceptance criteria to the delivery phase and verification method.

## Business dashboard

| Source criterion | Phase | Verification |
|---|---|---|
| Business can enter through CHS authentication | 1 | SSO login test |
| Existing business details are retrieved | 1 | Profile sync and UI review |
| Business can submit products and services | 1 | CRUD and submission E2E |
| Business can create promotional offers | 1 | Offer/coupon form and API test |
| Business can preview content | 1 | Preview snapshot and UI test |
| Business can submit content for approval | 1 | Status transition test |
| Business can view High Street participation | 1/2 | Participation UI and API test |
| Business can request an individual campaign | 1/3 | Campaign request E2E |
| Business can view group participation where applicable | 1/3 | Group membership test |
| Business can view assigned QR codes and links | 1/4 | Read-only then managed QR test |
| Business can view performance | 2/4 | Analytics API and UI test |
| Business can communicate with assigned support person | 1/5 | Support message test |

## Admin dashboard

| Source criterion | Phase | Verification |
|---|---|---|
| Admin can manage participating businesses | 1 | Business CRUD/suspend test |
| Admin can approve/reject content | 1 | Approval workflow tests |
| Admin can create High Street Rotators | 2 | Rotator CRUD and activation test |
| Admin can configure eligible business content | 2 | Item selection and eligibility test |
| Admin can create Group Rotators | 3 | Group campaign E2E |
| Admin can manage individual business campaigns | 3 | Campaign request/activation E2E |
| Admin can manage brand/partner promotions | 3 | Brand campaign E2E |
| Admin can control rotation settings | 2 | Strategy/config tests |
| Admin can generate and manage QR codes | 4 | QR CRUD and resolver test |
| Admin can manage dynamic destinations | 4 | Destination change + audit test |
| Admin can assign Account Managers and Agents | 1 | Assignment UI/API test |
| Admin can review tasks | 1 | Task review lifecycle test |
| Admin can view network analytics | 4 | Filter/export tests |

## Customer dashboard

| Source criterion | Phase | Verification |
|---|---|---|
| Customer can access public content without mandatory registration | 2 | Anonymous storefront test |
| High Street QR opens the correct rotator | 2/4 | QR routing test |
| Group QR opens the correct group campaign | 3/4 | QR routing test |
| Business QR opens the correct business campaign | 3/4 | QR routing test |
| Customer can browse promotional content | 2 | Storefront E2E |
| Customer can open offer destinations | 2 | CTA destination test |
| Customer can register via consumer account flow | 5 | CHS consumer SSO test |
| Registered customers can save and revisit offers | 5 | Saved offer E2E |
| Redemption activity is recorded where supported | 5 | Redemption test |

## Account Manager / Agent dashboard

| Source criterion | Phase | Verification |
|---|---|---|
| Admin can assign businesses | 1 | Assignment test |
| Admin can create tasks | 1 | Task creation test |
| Agents can accept tasks | 1 | Task accept test |
| Agents can prepare products/services and offers | 1 | Preparation E2E |
| Agents can submit completed work | 1 | Submission test |
| Account Managers can monitor assigned businesses | 1 | Portfolio view test |
| Work can be reviewed and returned for changes | 1 | Review lifecycle test |
| Completed tasks are recorded | 1 | Audit/completion test |
| Business and task activity is auditable | 1 | Audit log test |
| Agents cannot change central rotator configuration without permission | 1 | Negative authorization test |

## System-wide

| Source criterion | Phase | Verification |
|---|---|---|
| All four dashboards use the same underlying records | 1–5 | Shared model/integration tests |
| Rotators are controlled by 247GBS | 2–4 | Permission tests |
| Businesses cannot interfere with other promotions | 1–3 | Object-level authorization tests |
| Group campaigns remain distinct from High Street | 3–4 | Routing and data isolation tests |
| Individual campaigns remain distinct from shared rotators | 3–4 | Routing and data isolation tests |
| QR codes resolve to correct destinations | 4 | Resolver E2E matrix |
| Tracking retains campaign/business attribution | 4 | Attribution tests |
| Expired promotions are handled correctly | 2–4 | Date/status tests |
| Mobile experience works | 2–5 | Responsive device tests |
| Admin can preview and test before activation | 2–4 | Preview/test tests |

---

# 18. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Name-based ownership breaks during migration | Wrong content, permissions and reports | Add `businessId`, backfill, quarantine unmatched rows, remove name dependency |
| Billing coupling hides content unexpectedly | Business confusion and support load | Entitlement resolver, clear UI messaging, configurable grace/eligibility rules |
| Scope creep across four dashboards | Delayed delivery | Phase gates, explicit out-of-scope lists, deliver High Street first |
| Mock data remains in production paths | Incorrect customer experience | Phase 0 audit, dev-only guard, E2E against real API |
| Rotator concurrency/fairness bugs | Unfair exposure and disputes | Atomic updates, strategy tests, load tests |
| QR open redirect / destination tampering | Security and brand risk | Resolver allowlist, signed/internal destination records, audit, rate limits |
| Campaign overlap/confusion | Wrong offer shown, lost trust | Distinct models/routes, eligibility rules, admin preview |
| CHS role gaps for AM/Customer | Cannot implement roles | Confirm scopes early; fallback local role provisioning with Admin approval |
| Analytics definitions are ambiguous | Misleading commercial reporting | Publish definitions, separate impressions/unique visitors/clicks/sales, tests |
| Privacy/consent non-compliance | Legal and reputational risk | Consent state, minimal data, retention policy, DPA review |
| Data migration errors | Lost content/history | Backups, validation queries, dual-write, rollback flags |
| No test coverage | Regressions and rework | Phase 0 baseline, unit/integration/E2E per phase |
| Performance of storefront/QR resolution | Poor customer experience | Caching, indexes, load tests, performance budgets |
| Admin overload | Operational failure | Approval queues, tasks, notifications, bulk actions later |
| Brand/affiliate disclosure missed | Compliance risk | Required fields, review checklist, display disclosure |

---

# 19. Open Product Decisions

These require 247GBS/product confirmation. They are intentionally not guessed in this document.

1. **Exact four rotation strategies.** Current implementation has sequential/random/scarcity/split. Confirm names, definitions, fairness behavior and configuration fields.
2. **Account Manager identity in CHS.** **Answered by D10:** Account Managers live in 247GBS Affiliates. MCOMLinks has no local AM role. Any business ↔ AM link is a 247GBS backend-to-backend concern.
3. **Customer identity.** CHS consumer identity is the intended source. No customer dashboard exists yet, so customer login is blocked until Phase 5.
4. **Billing applicability.** Which arrangements require an active plan? Is High Street participation included in a base plan? Are group and business campaigns paid add-ons?
5. **Group administration.** Can groups self-manage members/content, or is every group action Admin-controlled? What is the group administrator’s exact authority?
6. **Brand and affiliate disclosure.** What disclosure text/fields are mandatory? Who approves affiliate destinations?
7. **Public URL/domain strategy.** Which domain hosts public rotators and QR resolvers? Are legacy `/r/:id` links permanent?
8. **Campaign overlap rules.** Can one item appear in a High Street rotator and a group campaign simultaneously? What priority applies?
9. **Multi-branch businesses.** Can one business belong to multiple High Streets/groups? How is branch-level reporting handled?
10. **Content approval SLA and moderation policy.** What is the target review time and rejection/change policy?
11. **Data retention.** How long are tracking events, leads and audit logs retained? What is the deletion/export policy?
12. **QR artwork ownership.** Does 247GBS generate all artwork, or can businesses download and print codes?
13. **Customer notifications.** Email, SMS, push, in-app, or a combination?
14. **Localization/currency.** Is the initial rollout UK-only and GBP-only?
15. **Native app vs PWA.** Is the existing PWA sufficient for customers and agents?

---

# 20. Definition of Done and Quality Gates

A phase is not complete until all applicable gates pass.

## Functional

- [ ] All phase acceptance criteria are demonstrated.
- [ ] Admin preview/test exists for anything that can go live.
- [ ] Business and customer flows work on mobile.
- [ ] Permissions are enforced server-side.
- [ ] Error, empty and fallback states are handled.

## Data

- [ ] Migration scripts are repeatable and idempotent.
- [ ] Backfills validated with counts and invariants.
- [ ] No orphan or ambiguous ownership remains unresolved.
- [ ] Rollback is documented and tested.

## Quality

- [ ] Unit tests for domain rules.
- [ ] Integration tests for APIs and database constraints.
- [ ] End-to-end tests for the phase’s primary scenarios.
- [ ] No production mock data path.
- [ ] Lint/typecheck/build pass.

## Security and privacy

- [ ] Object-level authorization tested.
- [ ] No open redirects or unsafe QR destinations.
- [ ] Secrets and tokens handled correctly.
- [ ] Tracking respects consent and minimizes PII.
- [ ] Audit logs cover sensitive mutations.

## Operations

- [ ] Structured logs and error reporting.
- [ ] Relevant metrics and alerts.
- [ ] Runbook updated.
- [ ] Feature flags and rollout plan documented.

## Documentation

- [ ] API contracts updated.
- [ ] Schema/relationship docs updated.
- [ ] Analytics definitions updated.
- [ ] Phase notes and decisions recorded.

---

# 21. Change Log

| Date | Change | Author |
|---|---|---|
| 2026-12-03 | Initial rebuild context, current-state audit, target model, phased roadmap and TODO created. | Implementation planning |
| 2026-12-03 | Phase 0 completed: business ownership, real storefront, tracking/auth fixes, baseline tests, decisions and audit records. | Implementation |
| 2026-12-03 | Phase 1 foundation delivered: catalog, promotions, approvals, campaign requests, notifications, audit, business/admin UI. | Implementation |
| 2026-12-03 | D9/D10 locked: business-only CHS login; admin manual login; agents/AMs/affiliates moved to 247GBS Affiliates. | Product + implementation |
| 2026-12-03 | Agent/AM workspace, local assignments and local tasks removed; correction migration and ecosystem-boundary doc added. | Implementation |
| 2026-12-03 | Phase 1 completed: CHS sync, MCOM refs, preview, approval versions, pause/resume, participation nomination, audit UI, admin detail and security review. | Implementation |
