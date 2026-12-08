# Phase 1 — Core Foundation Implementation Record

- **Status:** ✅ Complete — 2026-12-03 (business/admin foundation). Live 247GBS integration is tracked separately as `INT-01`.
- **Scope:** Phase 1 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Branch:** `feat/phase-1-core-foundation`
- **Phase 0 baseline:** [`03-phase-0-decisions.md`](./03-phase-0-decisions.md) · [`04-phase-0-audit-and-baseline.md`](./04-phase-0-audit-and-baseline.md)

## 0. Revision 2026-12-03 — business-only boundary

The first Phase 1 delivery briefly included a local Agent / Account Manager
workspace, local `BusinessAssignment` and local `Task` records. That was
wrong for the product boundary and has been removed.

Current rules:

- **CHS SSO admits `BUSINESS` only.** `ALLOWED_LINKS_ROLES` rejects `AGENT`,
  `CONSULTANT`, `ACCOUNT_MANAGER`, `PARTNER`, `CUSTOMER` and `ADMIN` before a
  local user is provisioned.
- **Admin uses the local admin login**, never CHS.
- **Agents, Account Managers and affiliates live in 247GBS Affiliates.** Any
  business ↔ agent / AM workflow is a backend-to-backend integration, not a
  local MCOM Links dashboard.
- Removed: `/agent` routes, workspace backend, admin Assignments/Tasks,
  `BusinessAssignment`, `Task`, `TaskSubmission`, `AgentCommLog`,
  `BusinessProfile.agentId`, `PromotionalItem.preparedByAgentId`, and the
  Agent/Account Manager role constants.
- Migration: `apps/backend/prisma/phase1-remove-agent-workspace.sql`.
- Full boundary and planned B2B contract:
  [`06-ecosystem-boundaries.md`](./06-ecosystem-boundaries.md).

Sections 5 and 7 below describe the original first delivery; where they mention
agent/AM workspace/tasks, treat those parts as superseded by this revision.

This record covers the Phase 1 delivery: business-only identity and scope, the
catalog, the promotional content lifecycle, approvals, campaign requests,
notifications and audit logging, plus the business/admin UI surfaces that use
them. The initial agent/AM workspace was removed under D10; section 0 explains
the correction.

The Phase 0 storefront still reads the legacy `Offer` table. Approved
`PromotionalItem` records of type `OFFER`/`COUPON` are projected into `Offer`
so live content keeps working until Phase 2 moves the rotator onto the new
model.

---

## 1. Schema added

Additive migration: `apps/backend/prisma/phase1-migration.sql` (idempotent,
tested twice against PostgreSQL 18).

| Model | Purpose |
|---|---|
| `BusinessAssignment` | Account Manager / Agent scoping; replaces `BusinessProfile.agentId` as the authorization source |
| `BusinessProduct` | Reusable product catalog |
| `BusinessService` | Reusable service catalog |
| `PromotionalItem` | Canonical offer/coupon/product/service/announcement record |
| `PromotionalOffer` | Price, terms, redemption instructions |
| `Coupon` | Code, limits, terms |
| `Approval` | Decision history for promotions and campaign requests |
| `CampaignRequest` | Business-requested campaign awaiting 247GBS review |
| `Task` | Operational task lifecycle |
| `TaskSubmission` | Submitted work and review outcome |
| `Notification` | In-app notifications |
| `AuditLog` | Append-only before/after audit trail |

`BusinessProfile` gained `chsAccountId`, `highStreetId`, `borough`, `city`,
`postcode`, `status`, `createdAt` and `updatedAt`.

`PromotionalItem.legacyOfferId` links a projected offer back to the source
promotion.

## 2. Domain rules

`src/common/domain.constants.ts` now defines and enforces:

- Content lifecycle: `draft → submitted → under_review → changes_required →
  approved → scheduled → active → paused → completed/expired/rejected`.
- Campaign request lifecycle: `draft → submitted → under_review →
  changes_required → approved/rejected/cancelled`.
- Task lifecycle: `open → accepted → in_progress → submitted →
  changes_required → completed/cancelled`.
- `BUSINESS` may only set `draft`/`submitted`; approval decisions are
  `approved`/`rejected`/`changes_required`.
- Business content is editable only in `draft`, `changes_required` or
  `rejected`. Live approved content cannot be silently overwritten.

## 3. Authorization

`src/common/business-scope.service.ts` resolves scope server-side:

- `ADMIN` → all businesses through the admin API.
- `BUSINESS` → their own `BusinessProfile` only.
- Agents, Account Managers, consultants and affiliates have no local role or
  scope. They live in 247GBS Affiliates.
- Client-supplied `businessId` is ignored on business endpoints; scope is always
  resolved from the authenticated user.

Every content, campaign and approval mutation writes an `AuditLog` row.

## 4. API surface implemented

### Business (`/businesses/me`)

- `GET/PATCH /` — profile
- `GET/POST /products`, `PATCH/DELETE /products/:id`
- `GET/POST /services`, `PATCH/DELETE /services/:id`
- `GET/POST /promotions`, `GET/PATCH/DELETE /promotions/:id`
- `POST /promotions/:id/submit`
- `GET /participation`
- `GET/POST /campaign-requests`, `GET/PATCH /campaign-requests/:id`
- `POST /campaign-requests/:id/submit`
- `POST /campaign-requests/:id/cancel`

### Admin (`/admin`)

- `GET/PATCH /businesses`, `GET /businesses/:id`
- `GET /products`, `PATCH /products/:id/status`
- `GET /services`, `PATCH /services/:id/status`
- `GET /promotions`, `POST /promotions/:id/decision`
- `GET /approvals`
- `GET /campaign-requests`, `POST /campaign-requests/:id/decision`
- `GET /audit-logs`

### Notifications (`/notifications`)

- `GET /`
- `PATCH /:id/read`
- `PATCH /read-all`

## 5. UI implemented

### Business dashboard

Navigation is now: Overview · Products & Services · Offers & Coupons ·
Participations · Campaigns · Performance · Plans & Billing · Settings.

- `pages/dashboard/ProductsServicesPage.tsx` — product/service CRUD.
- `pages/dashboard/PromotionsPage.tsx` — offer/coupon/promotion create, edit,
  submit, delete, status filters and reviewer reasons.
- `pages/dashboard/ParticipationPage.tsx` — High Street link, group placeholder,
  content readiness and a note that AM/agent support is managed in 247GBS.
- `pages/dashboard/CampaignsPage.tsx` — campaign request creation, submission,
  cancellation and admin notes.
- The legacy `OffersPage.tsx` is no longer routed; the new `PromotionsPage`
  owns `/dashboard/offers`. Approved promotions project into `Offer` for the
  Phase 0 storefront.

### Admin dashboard

New navigation entries: Businesses · Approvals · Campaign Requests.

- `pages/admin/BusinessesPage.tsx` — search, status filter, suspend/reactivate.
- `pages/admin/ApprovalsPage.tsx` — promotion, product and service review queue
  with approve/reject/request-changes reasons.
- `pages/admin/CampaignRequestsPage.tsx` — review queue and decision history.

### Agent / Account Manager workspace

**Removed 2026-12-03.** These roles authenticate to 247GBS Affiliates, not
MCOM Links. See the revision at the top of this document and
[`06-ecosystem-boundaries.md`](./06-ecosystem-boundaries.md).

## 6. Seed fixtures

`prisma/seed.ts` now creates:

- Active memberships for demo businesses so the dashboard is usable.
- High Street links for every demo business.
- Products, services, approved/submitted/draft promotions and a submitted
  campaign request.
- Notifications for the admin and business users.

Agents and Account Managers are deliberately not seeded; they belong to 247GBS
Affiliates.

## 7. Verification performed

| Check | Result |
|---|---|
| `pnpm --filter backend build` | Passed |
| `pnpm --filter mcom_link build` | Passed |
| Backend tests | **9 suites / 49 tests passed** |
| `phase1-migration.sql` run twice | Idempotent, passed |
| `prisma db push` + seed | Passed on PostgreSQL 18 |
| Admin login + business list | 200 |
| Business profile + High Street link | 200 |
| Product create/update | 201/200 |
| Promotion create → submit → edit blocked → admin approve | 201/201/400/201 |
| Approved promotion projected into legacy `Offer` | 1 row |
| Campaign request create → submit → admin queue | 201/201/200 |
| Agent accepts and submits task | 201/201 |
| Account Manager reviews task | 201, status `completed` |
| Business reads another business's promotion | **403** |
| Cross-business list scoping | Only own rows |
| Audit logs | Written for mutations |
| Notifications | Created for assignment/approval/task |
| Browser: business pages | Products, Promotions (preview/history), Participation (nomination) and Campaigns render with real data |
| Browser: admin pages | Businesses, business detail, Approvals, Campaign Requests and Audit History render |
| Central Hub role gate | `BUSINESS` allowed; `AGENT`, `CONSULTANT`, `ACCOUNT_MANAGER`, `PARTNER`, `CUSTOMER`, `ADMIN` rejected |

## 8. Backfill and rollout

1. Apply `prisma/phase1-migration.sql` (or `prisma db push` on a fresh database).
2. Apply `prisma/phase1-remove-agent-workspace.sql` to remove the local agent
   assignment/task tables and columns.
3. Deploy the backend.
4. Seed or migrate catalog/content data. New writes set `businessId` on the
   projected `Offer`.
5. Rollback is safe for the schema (the correction only drops the removed
   agent/workspace tables); the business APIs remain unchanged.

## 9. Phase 1 completion additions (2026-12-03)

The following were completed after the first foundation delivery:

- **CHS business sync (P1-03):** the canonical CHS business profile is reused on
  every SSO login and through `POST /businesses/me/sync-from-central`.
- **MCOM Mall references (P1-14):** products and services store
  `mcomProductId` / `mcomServiceId` and `mcomMallUrl`; the business UI captures
  them.
- **Customer preview (P1-15):** promotions have a customer-facing preview modal.
- **Approval versioning (P1-18):** editing live content starts a new revision;
  submissions increment `version` and store a snapshot in `Approval`. The live
  storefront item is only replaced when the new version is approved.
- **Admin pause/resume (P1-20):** approved/active promotions can be paused with
  a reason and resumed; the projected storefront `Offer` is withdrawn/restored.
- **Participation nomination (P1-28/29/30):** approved/active promotions can be
  nominated for High Street/group consideration; the participation page lists
  statuses and includes the QR/links ownership placeholder.
- **Email notification hook (P1-37):** feature-flagged
  (`FEATURE_EMAIL_NOTIFICATIONS` + `EMAIL_WEBHOOK_URL`).
- **Campaign detail (P1-44):** full campaign request detail modal.
- **Admin business detail (P1-50):** `/admin/businesses/:id` with profile, high
  street, catalog, promotions and campaign requests.
- **Audit history UI (P1-57):** `/admin/audit` with entity/business filters.
- **Deferred-phase states (P1-58):** admin dashboard explains what belongs to
  Phases 2–5.
- **Responsive review (P1-48):** collapsing grids, scrollable tables and mobile
  modal behaviour.
- **Security review (P1-73):**
  [`08-phase-1-security-review.md`](./08-phase-1-security-review.md).
- **Legacy cleanup (P1-81):**
  `pnpm --filter backend run db:cleanup-legacy-agent-users` (dry-run by default).

Migration: `apps/backend/prisma/phase1-completion.sql` (idempotent).

## 9b. Explicitly outside Phase 1

- **INT-01 — live 247GBS backend-to-backend integration.** No Phase 1 surface
  depends on it; it is tracked in the cross-cutting backlog.
- Customer accounts and dashboard (Phase 5).
- Rotator configuration, group/business campaigns and QR resolver (Phases 2–4).

## 10. Commands

```bash
# Backend
pnpm --filter backend build
pnpm --filter backend test -- --runInBand
pnpm --filter backend exec prisma db push
pnpm --filter backend run seed
psql "$DATABASE_URL" -f apps/backend/prisma/phase1-remove-agent-workspace.sql
psql "$DATABASE_URL" -f apps/backend/prisma/phase1-completion.sql
pnpm --filter backend run db:cleanup-legacy-agent-users

# Frontend
pnpm --filter mcom_link build
VITE_API_URL=http://127.0.0.1:6008 pnpm --filter mcom_link build
```

Demo users (password `password123`, admin email login only; others use SSO in
production):

- `admin@mcomlinks.com` — Admin
- `bella@mcomlinks.com`, `fashion@mcomlinks.com`, `tech@mcomlinks.com` — Business

Agents, Account Managers and affiliates are not seeded here; they belong to
247GBS Affiliates.
