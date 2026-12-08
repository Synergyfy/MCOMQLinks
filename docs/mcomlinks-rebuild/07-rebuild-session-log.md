# Rebuild Session Log — Context, Decisions and Delivery

- **Date:** 2026-12-03
- **Branch:** `feat/phase-1-core-foundation`
- **Scope:** Phase 0, Phase 1 (complete), and the business-only authentication
  correction
- **Companion docs:**
  [01 product requirements](./01-product-storyline-and-functional-requirements.md) ·
  [02 roadmap and TODO](./02-rebuild-context-roadmap-and-todo.md) ·
  [03 Phase 0 decisions](./03-phase-0-decisions.md) ·
  [04 Phase 0 audit](./04-phase-0-audit-and-baseline.md) ·
  [05 Phase 1 implementation](./05-phase-1-implementation.md) ·
  [06 ecosystem boundaries](./06-ecosystem-boundaries.md)

This document records the full working context of the rebuild session so the
next engineer can understand **why** the code looks the way it does, not just
**what** changed.

---

## 1. Starting point

The supplied product document describes MCOMLinks / MCOMQLinks / Rotator as a
247GBS-owned promotional network with:

- businesses contributing products, services, offers and coupons
- a shared High Street rotator
- group rotators and dedicated business campaigns
- brand/partner promotions
- QR codes and attribution
- four dashboards: Business, Admin, Customer and Account Manager/Agent

The existing `mcom-links` codebase was a Turborepo with:

- NestJS 11 + Prisma 4 + PostgreSQL backend
- React 19 + Vite 7 PWA frontend
- CHS SSO for BUSINESS and AGENT, local email/password for ADMIN only
- a per-`Location` rotator with sequential/random/scarcity/split
- a storefront still using mock data
- offers linked to businesses by free-text `businessName`
- no customer, group, campaign, QR, task, approval, notification or audit models

The rebuild direction was locked as **evolve into a superset, migrate in place,
deliver phase by phase**, with all new documentation under
`docs/mcomlinks-rebuild/` (D1–D4).

---

## 2. Locked decisions

| ID | Decision |
|---|---|
| D1 | Evolve the current system into a superset; keep CHS auth, billing and exposure layers as entitlements |
| D2 | Evolve the schema in place; additive migrations, backfills and feature flags |
| D3 | Phase 1 is the Foundation; Phase 0 precedes it |
| D4 | Rebuild documentation lives in `docs/mcomlinks-rebuild/` |
| D5 | 247GBS controls all central rotators; businesses submit/request, never publish |
| D6 | Public browsing requires no registration; customer accounts are optional and later |
| D7 | High Street, Group and Business Campaign are distinct records, routes and tracking contexts |
| D8 | QR codes resolve through a controlled resolver |
| D9 | **Only `BUSINESS` may authenticate to MCOM Links via CHS; admins use the local admin login only** |
| D10 | **Agents, Account Managers and affiliates live in 247GBS Affiliates; business ↔ agent work is backend-to-backend, never a local MCOM Links dashboard** |

D9 and D10 were added after the first Phase 1 delivery. They correct an earlier
assumption in the product document that MCOM Links would host an Account
Manager/Agent dashboard.

---

## 3. Phase 0 — completed

Phase 0 removed blockers and made the existing system safe to evolve.

### Delivered

- `Offer.businessId` added, backfilled by name, and reads/writes switched to the
  ID with a legacy-name fallback.
- Backfill, data-quality and baseline scripts.
- Customer storefront wired to the real backend `/r/:locationId/pool` endpoint.
- `VITE_USE_MOCK` made impossible in production builds.
- Tracking whitelist fixed (`quick_claim`/`redirect` accepted).
- Email/phone capture only required for genuine lead capture.
- Offer edit and “Save Draft” fixed.
- Role/status constants, authorization helpers and feature flags added.
- Phase 0 mock audit, decisions, rollback plan and baseline tests.

### Evidence

- `03-phase-0-decisions.md`
- `04-phase-0-audit-and-baseline.md`
- Commit `173c8e8`

### Verification

- 4 backend suites / 16 tests passed at the time
- Backend and frontend production builds passed
- Storefront used real backend data
- Cross-business reads blocked

---

## 4. Phase 1 — foundation delivered

Phase 1 introduced the business/admin foundation on top of Phase 0.

### Schema

- `BusinessProduct`, `BusinessService`
- `PromotionalItem`, `PromotionalOffer`, `Coupon`
- `Approval`, `CampaignRequest`
- `Notification`, `AuditLog`
- `BusinessProfile` extended with CHS account ID, High Street link, borough,
  city, postcode and status

The original first delivery also added `BusinessAssignment`, `Task` and
`TaskSubmission`; these were later removed under D10.

### Business APIs

- `/businesses/me` profile
- products and services CRUD
- promotions CRUD with submit
- participation view
- campaign request create/update/submit/cancel

### Admin APIs

- business list/search/status/suspend
- catalog review
- promotion decisions
- campaign request decisions
- audit log read

### Workflow rules

- Content lifecycle: `draft → submitted → under_review → changes_required →
  approved → scheduled → active → paused → completed/expired/rejected`
- Campaign request lifecycle with the same review language
- Businesses may only set `draft`/`submitted`
- Approved live content cannot be silently edited; it must go through a change
  request
- Approved offers/coupons are projected into the legacy `Offer` table so the
  Phase 0 storefront keeps working until Phase 2

### UI

- Business navigation: Overview, Products & Services, Offers & Coupons,
  Participations, Campaigns, Performance, Plans & Billing, Settings
- New business pages for catalog, promotions, participation and campaign
  requests
- Admin pages for businesses, approvals and campaign requests

### Evidence

- `05-phase-1-implementation.md`
- Commit `d08443c`

---

## 5. The business-only correction (D9/D10)

### Problem discovered

The first Phase 1 delivery added a local Agent / Account Manager workspace. On
review, that was wrong for the ecosystem. The deeper issue was already present
in the CHS callback:

```ts
// before
if (centralRole === 'ADMIN') return 'ADMIN';
if (centralRole === 'AGENT') return 'AGENT';
if (centralRole === 'CONSULTANT') return 'AGENT';
return 'BUSINESS';   // ACCOUNT_MANAGER, PARTNER, CUSTOMER, affiliates
```

This meant:

- `CUSTOMER` became a business
- `ACCOUNT_MANAGER` became a business
- affiliate/partner identities became businesses
- `AGENT` and `CONSULTANT` got a local agent dashboard
- local admins could sign in through CHS

### Ecosystem investigation

We checked both connected repositories:

**`central-hub-solution` (CHS)**

- Identity and entitlement authority.
- Roles: `BUSINESS`, `CUSTOMER`, `ADMIN`, `AGENT`, `CONSULTANT`,
  `ACCOUNT_MANAGER`, `PARTNER`.
- Returns `role`, `profileType`, `isAffiliate`, role-specific profiles and
  `canAccess_<slug>` permissions.
- Only special-cases the 247GBS client to require affiliate roles. Other
  partner apps must enforce their own allowlist.

**`247gbsaffiliates`**

- Home of agents, Account Managers, consultants and admins.
- Its SSO callback rejects business/customer roles and accepts only
  `agent`, `account_manager`, `consultant`, `admin`.
- Owns business acquisition, AM assignment, service requests, projects, tasks,
  review, settlement and wallets.
- Uses CHS `mcomUserId` for identity mapping and CHS `AffiliateTask` /
  `AffiliateProject` for delegation.

### Correction implemented

- `ALLOWED_LINKS_ROLES = ['BUSINESS']` in the CHS service.
- Every other CHS role is rejected before any local user is created/updated:
  `AGENT`, `CONSULTANT`, `ACCOUNT_MANAGER`, `PARTNER`, `CUSTOMER`, `ADMIN`.
- Local admins are rejected from CHS and must use `/admin/login`.
- `CUSTOMER` has no dashboard yet, so customer login is blocked for now.
- Removed:
  - `/agent` routes, pages, `AgentLayout`
  - `/workspace` backend module
  - admin Assignments and Tasks screens
  - business “Agent Support” navigation/page
  - `BusinessAssignment`, `Task`, `TaskSubmission`, `AgentCommLog`
  - `BusinessProfile.agentId`, `managingBusinesses`
  - `PromotionalItem.preparedByAgentId`
  - Agent/Account Manager role constants and mock agent data
- Added migration: `apps/backend/prisma/phase1-remove-agent-workspace.sql`
- Added boundary doc: `06-ecosystem-boundaries.md`
- Added `.env.example` placeholders: `AFFILIATE_API_URL`,
  `AFFILIATE_INTERNAL_API_KEY`

### Current ecosystem model

| Role | Signs in to | MCOM Links access |
|---|---|---|
| `BUSINESS` | MCOM Links via CHS | Yes |
| `ADMIN` | MCOM Links local admin login | Yes, never via CHS |
| `AGENT` | 247GBS Affiliates via CHS | No |
| `CONSULTANT` | 247GBS Affiliates via CHS | No |
| `ACCOUNT_MANAGER` | 247GBS Affiliates via CHS | No |
| `PARTNER` / affiliate | 247GBS Affiliates via CHS | No |
| `CUSTOMER` | Future MCOM Links customer surface | No (blocked for now) |

**Affiliate dashboard:** MCOM Links never had one. Only Phase 3 documentation
refers to brand/affiliate campaigns.

### 247GBS integration status

**Not implemented yet.** MCOM Links is not currently talking to 247GBS.

What exists:

- documented boundary and data-ownership rules
- environment placeholders
- the decision that assignment, tasks, review and settlement stay in 247GBS

What is still required:

- a backend-to-backend client
- authenticated service calls / signed tokens
- task/assignment sync and webhooks
- read-only business visibility of assigned support
- identity mapping through CHS `mcomUserId`

---

## 6. Verification performed

### Phase 0

- Backend tests: 4 suites / 16 tests
- Backend and frontend builds passed
- Storefront used real backend data
- Tracking, draft/edit, ownership and cross-business checks passed

### Phase 1 foundation + completion

- Backend build passed
- Frontend build passed
- Tests: 9 suites / 49 tests passed
- `phase1-migration.sql`, `phase1-remove-agent-workspace.sql` and
  `phase1-completion.sql` ran twice successfully
- Seed + `prisma db push` passed on PostgreSQL 18
- API smoke: product create/update, promotion create/submit/approve, campaign
  request submit, cross-business 403, audit logs and notifications
- Browser checks: business pages, admin pages and agent/AM workspace at the time

### Business-only correction

- `phase1-remove-agent-workspace.sql` ran twice successfully
- Backend build passed
- Frontend build passed
- Tests: 8 suites / 36 tests passed, including CHS role-gate tests
- Runtime:
  - admin manual login: 200
  - business profile: 200
  - `/workspace/tasks`: 404
  - `/agent/stats`: 404
  - `/admin/assignments`: 404
  - `/admin/tasks`: 404
- Business API still creates products/promotions after the removal

---

## 7. Current repository state

- Branch: `feat/phase-1-core-foundation`
- Commits:
  - `173c8e8` — Phase 0 stabilization and baseline
  - `d08443c` — Phase 1 core foundation
  - `9fbc347` — business-only access and agent workspace removal
- Working tree: clean at the time of this log

### Key files

| Area | Path |
|---|---|
| CHS role gate | `apps/backend/src/mcom/central/central.service.ts` |
| Business scope | `apps/backend/src/common/business-scope.service.ts` |
| Domain status machines | `apps/backend/src/common/domain.constants.ts` |
| Business API | `apps/backend/src/business/` |
| Admin core API | `apps/backend/src/admin/core/` |
| Notifications | `apps/backend/src/notifications/` |
| Business dashboard pages | `apps/mcom_link/src/pages/dashboard/` |
| Admin pages | `apps/mcom_link/src/pages/admin/` |
| Phase 1 migration | `apps/backend/prisma/phase1-migration.sql` |
| Removal migration | `apps/backend/prisma/phase1-remove-agent-workspace.sql` |

---

## 7b. Phase 1 completion addendum (2026-12-03)

After the foundation delivery and the business-only correction, the remaining
Phase 1 items were implemented:

- CHS business-detail sync on SSO and via an explicit sync endpoint.
- MCOM Mall product/service references.
- Customer-facing content preview.
- Approval versioning with snapshots; editing live content starts a new version.
- Admin pause/resume with storefront withdrawal/restoration.
- Participation nomination for approved/active items.
- QR/links ownership placeholder.
- Feature-flagged email notification hook.
- Campaign request detail view.
- Rich admin business detail page.
- Audit history UI.
- Deferred-phase states on the admin dashboard.
- Responsive review of the new screens.
- Object-level authorization security review and expanded tests.
- Legacy local agent/AM user cleanup script.

Phase 1 is now marked complete in the roadmap. The only deferred item is the
live 247GBS backend-to-backend integration (`INT-01`), which no Phase 1 surface
depends on.

## 7c. Phase 2 implementation addendum (2026-12-03)

Phase 2 — High Street Rotator is implemented on
`feat/phase-2-high-street-rotator`.

Delivered:

- `HighStreet` evolution of `Location` (`@@map("Location")`), `Rotator` and
  `RotatorItem`.
- Idempotent `phase2-migration.sql` and `db:backfill-phase2`.
- Rotation engine with sequential stable pointer, weighted random, scarcity
  and split strategies.
- Row-lock based sequential/scarcity/split selection plus atomic random
  counters.
- Public `/h/:slug` storefront and legacy `/r/:locationId` compatibility.
- Admin `/admin/rotators` workspace, preview, activation guards, fallback test,
  QR download and lifecycle audit.
- Business participation inclusion/decision/performance.
- Phase 2 engine tests, migration/backfill verification, concurrency test and
  browser checks.

Evidence: [09-phase-2-implementation.md](./09-phase-2-implementation.md).

## 7d. Phase 3 implementation addendum (2026-12-03)

Phase 3 — Campaigns is implemented on `feat/phase-3-campaigns`.

Delivered:

- `Group`, `GroupMembership`, `Brand`, `Campaign`, `CampaignParticipant`,
  `CampaignTarget` and `CampaignRequestItem`.
- Brand-owned promotional content and campaign context on `Rotator`,
  `RotatorItem` and `Activity`.
- Generic rotator engine contexts for High Street, group, business campaign and
  brand campaign while preserving `/h` and `/r`.
- Admin Groups, Campaigns and Brands workspaces plus campaign-request
  conversion.
- Business group membership, nomination, live campaign and participation views.
- Public `/g`, `/c` and `/b` experiences with campaign attribution.
- Seed fixtures and acceptance evidence for all three arrangements.

Evidence: [13-phase-3-implementation.md](./13-phase-3-implementation.md) ·
[14-phase-3-acceptance-report.md](./14-phase-3-acceptance-report.md).

## 7e. Phase 4 implementation addendum (2026-12-03)

Phase 4 — QR Codes and Analytics is implemented.

Delivered:

- `QRCode`, versioned `DynamicLink`, `TrackingEvent`, `Lead` and `Conversion`.
- Stable `/q/:publicCode` resolver with scan recording, signed attribution and
  safe fallbacks.
- Local QR artwork generation and admin/business QR workspaces.
- Canonical tracking with `Activity` compatibility projection.
- Consenting lead capture, confirmed conversions and retention tooling.
- Admin and business analytics with filters, breakdowns, leads, conversions and
  CSV export.
- Storefront attribution, offer detail page and public QR routes.
- Seed and backfill fixtures for five QR contexts.

Evidence: [16-phase-4-implementation.md](./16-phase-4-implementation.md) ·
[17-phase-4-acceptance-report.md](./17-phase-4-acceptance-report.md).

P4-32 (product-owner sign-off on metric definitions) was approved 2026-12-03.

## 8. Remaining work

### Phase 1 remaining

None. Phase 1 is complete. See the roadmap checklist for the final status and
the completion addendum above.

### Ecosystem integration (INT-01)

- 247GBS backend-to-backend client and auth
- task/assignment sync and webhooks
- read-only support team visibility in the business dashboard
- live credentials and endpoint configuration

### Next phases

- Phase 2: High Street Rotator — complete
- Phase 3: Campaigns — complete, including product-owner sign-off
- Phase 4: QR codes and analytics — complete, including product-owner sign-off
- Phase 5: Customer and operational improvements — complete, including
  product-owner sign-off. Evidence:
  [`19-phase-5-implementation.md`](./19-phase-5-implementation.md) ·
  [`20-phase-5-acceptance-report.md`](./20-phase-5-acceptance-report.md).
- Phase 6: Launch readiness — code hardening complete 2026-12-03; external
  UAT, staging load test and penetration test sign-off pending. Evidence:
  [`22-phase-6-implementation.md`](./22-phase-6-implementation.md) ·
  [`23-phase-6-security-review.md`](./23-phase-6-security-review.md) ·
  [`24-phase-6-accessibility-report.md`](./24-phase-6-accessibility-report.md) ·
  [`25-phase-6-load-and-restore-report.md`](./25-phase-6-load-and-restore-report.md) ·
  [`26-phase-6-uat-plan.md`](./26-phase-6-uat-plan.md) ·
  [`27-phase-6-operations-runbook.md`](./27-phase-6-operations-runbook.md) ·
  [`28-phase-6-production-readiness-checklist.md`](./28-phase-6-production-readiness-checklist.md).

---

## 9. Operational notes

### Migration order

1. `prisma migrate deploy`
2. `baseline-schema-reconcile.sql`
3. `phase0-migration.sql`
4. `phase1-migration.sql`
5. `phase1-remove-agent-workspace.sql`
6. `phase1-completion.sql`
7. `phase2-migration.sql`
8. `phase3-migration.sql`
9. `phase4-migration.sql`
10. `phase5-migration.sql`
11. `phase6-migration.sql`
12. `db:backfill-phase2` (fresh legacy data)
13. `db:backfill-phase3` (validation/reporting)
14. `db:backfill-phase4` (QR contexts + legacy event import)
15. `db:backfill-phase5` (customer profiles + legacy support threads)
16. `pnpm --filter backend run seed`

Never use `prisma db push` as the migration or verification mechanism in this
repository. Use the read-only `prisma migrate diff` check instead.

### Commands

```bash
pnpm --filter backend build
pnpm --filter backend test -- --runInBand
pnpm --filter mcom_link build
pnpm --filter backend run seed
```

### Demo users

- `admin@mcomlinks.com` — admin (local login only)
- `bella@mcomlinks.com`, `fashion@mcomlinks.com`, `tech@mcomlinks.com` —
  businesses (CHS in production)
- `customer@mcomlinks.com`, `customer2@mcomlinks.com` — optional customers
  (local dev login only; customer CHS SSO in production)

Agents and Account Managers are not seeded in MCOM Links.
