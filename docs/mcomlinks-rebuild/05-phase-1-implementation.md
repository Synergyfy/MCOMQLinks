# Phase 1 — Core Foundation Implementation Record

- **Status:** In progress — foundation and business-only boundary shipped 2026-12-03; remaining items listed in section 9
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
| Backend tests | **8 suites / 36 tests passed** |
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
| Browser: business pages | Products, Promotions, Participation, Campaigns render with real data |
| Browser: admin pages | Businesses, Approvals and Campaign Requests render |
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

## 9. Remaining Phase 1 work

These are intentionally outstanding and are the next Phase 1 increments:

- `P1-03` CHS business-detail sync.
- `P1-14` MCOM Mall product/service references.
- `P1-15` Content preview before submission.
- `P1-18` Approval-version history for edits to live content (currently edits are
  blocked and must go through a change request).
- `P1-20` Admin pause action for approved promotions.
- `P1-28` Explicit item selection for High Street/group participation.
- `P1-37` Email notification hooks.
- `P1-44` Campaign request detail view.
- `P1-48` Mobile layout verification for all new screens.
- `P1-50` Rich admin business detail screen (data exists via API).
- `P1-57` Audit history UI.
- `P1-58` Explicit "not configured yet" states for later-phase admin screens.
- `P1-69` / `P1-73` / `P1-75` Expanded object-level authorization tests,
  security review and product sign-off.
- `P1-80` 247GBS backend-to-backend client, task/assignment sync and webhooks.
- `P1-81` Cleanup of legacy local `AGENT` / `ACCOUNT_MANAGER` user rows.

Items `P1-04`, `P1-05`, `P1-31`–`P1-35`, `P1-45`, `P1-55`, `P1-56`,
`P1-59`–`P1-68` and `P1-71` were removed/descoped under D10; see the roadmap
checklist for their final status.

## 10. Commands

```bash
# Backend
pnpm --filter backend build
pnpm --filter backend test -- --runInBand
pnpm --filter backend exec prisma db push
pnpm --filter backend run seed
psql "$DATABASE_URL" -f apps/backend/prisma/phase1-remove-agent-workspace.sql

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
