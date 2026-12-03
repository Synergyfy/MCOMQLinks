# Phase 1 — Core Foundation Implementation Record

- **Status:** In progress — foundation shipped 2026-12-03
- **Scope:** Phase 1 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Branch:** `feat/phase-1-core-foundation`
- **Phase 0 baseline:** [`03-phase-0-decisions.md`](./03-phase-0-decisions.md) · [`04-phase-0-audit-and-baseline.md`](./04-phase-0-audit-and-baseline.md)

This record covers the first Phase 1 delivery: identity/assignment scoping, the
catalog, the promotional content lifecycle, approvals, campaign requests, tasks,
notifications and audit logging, plus the business/admin/workspace UI surfaces
that use them.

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

- `ADMIN` → all businesses.
- `BUSINESS` → their own `BusinessProfile` only.
- `AGENT` / `ACCOUNT_MANAGER` → active `BusinessAssignment` rows only.
- `CONSULTANT` is normalized to `AGENT` in `RolesGuard` and the frontend guard.
- Client-supplied `businessId` is never trusted; it is checked against the
  authenticated user or assignment.

Every content, assignment and approval mutation writes an `AuditLog` row.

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

Workspace users can pass `businessId` to act on an assigned business.

### Admin (`/admin`)

- `GET/PATCH /businesses`, `GET /businesses/:id`
- `GET /products`, `PATCH /products/:id/status`
- `GET /services`, `PATCH /services/:id/status`
- `GET /promotions`, `POST /promotions/:id/decision`
- `GET /approvals`
- `GET /campaign-requests`, `POST /campaign-requests/:id/decision`
- `GET/POST /assignments`, `PATCH /assignments/:id`
- `GET /users`
- `GET/POST /tasks`, `PATCH /tasks/:id`, `POST /tasks/:id/review`
- `GET /audit-logs`

### Workspace (`/workspace`)

- `GET /businesses`, `GET /businesses/:id`
- `GET /performance`
- `GET /tasks`
- `POST /tasks/:id/accept`
- `POST /tasks/:id/submit`
- `POST /tasks/:id/review` (Admin or Account Manager only)

### Notifications (`/notifications`)

- `GET /`
- `PATCH /:id/read`
- `PATCH /read-all`

## 5. UI implemented

### Business dashboard

Navigation is now: Overview · Products & Services · Offers & Coupons ·
Participations · Campaigns · Performance · Plans & Billing · Agent Support ·
Settings.

- `pages/dashboard/ProductsServicesPage.tsx` — product/service CRUD.
- `pages/dashboard/PromotionsPage.tsx` — offer/coupon/promotion create, edit,
  submit, delete, status filters and reviewer reasons.
- `pages/dashboard/ParticipationPage.tsx` — High Street link, group placeholder,
  assigned AM/Agent, content readiness.
- `pages/dashboard/CampaignsPage.tsx` — campaign request creation, submission,
  cancellation and admin notes.
- The legacy `OffersPage.tsx` is no longer routed; the new `PromotionsPage`
  owns `/dashboard/offers`. Approved promotions project into `Offer` for the
  Phase 0 storefront.

### Admin dashboard

New navigation entries: Businesses · Approvals · Campaign Requests ·
Assignments · Tasks.

- `pages/admin/BusinessesPage.tsx` — search, status filter, suspend/reactivate.
- `pages/admin/ApprovalsPage.tsx` — promotion, product and service review queue
  with approve/reject/request-changes reasons.
- `pages/admin/CampaignRequestsPage.tsx` — review queue and decision history.
- `pages/admin/AssignmentsPage.tsx` — assign Account Manager/Agent, primary
  flag, deactivate/reactivate.
- `pages/admin/TasksPage.tsx` — create tasks and review submitted work.

### Agent / Account Manager workspace

- `pages/agent/WorkspaceHome.tsx` — assigned-business, task and review counts.
- `pages/agent/WorkspaceBusinessesPage.tsx` — assigned businesses only.
- `pages/agent/WorkspaceBusinessDetailPage.tsx` — profile, team, catalog,
  promotions, campaigns and tasks.
- `pages/agent/WorkspaceTasksPage.tsx` — task inbox, accept, submit, review.
- `AgentLayout.tsx` now uses the real session identity and workspace routes.

## 6. Seed fixtures

`prisma/seed.ts` now creates:

- `manager@mcomlinks.com` (`ACCOUNT_MANAGER`) and `agent@mcomlinks.com` (`AGENT`).
- Active memberships for demo businesses so the dashboard is usable.
- High Street links, primary AM/Agent assignments for every demo business.
- Products, services, approved/submitted/draft promotions, a submitted campaign
  request and open/submitted/completed tasks.
- Notifications for the admin, agent and business users.

## 7. Verification performed

| Check | Result |
|---|---|
| `pnpm --filter backend build` | Passed |
| `pnpm --filter mcom_link build` | Passed |
| Backend tests | **7 suites / 30 tests passed** |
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
| Browser: admin pages | Businesses, Approvals, Campaign Requests, Assignments, Tasks render |
| Browser: agent/AM pages | Workspace overview, businesses and tasks render; AM sees Review |

## 8. Backfill and rollout

1. Apply `prisma/phase1-migration.sql` (or `prisma db push` on a fresh database).
2. Deploy the backend. New columns are additive and the previous version keeps
   working.
3. Run `pnpm --filter backend db:backfill-assignments` to convert legacy
   `agentId` links into `BusinessAssignment` rows.
4. Seed or migrate catalog/content data. New writes set `businessId` on the
   projected `Offer`.
5. Rollback is safe for the schema (additive); disable the new admin/workspace
   navigation and keep the Phase 0 endpoints if a runtime rollback is needed.

## 9. Remaining Phase 1 work

These are intentionally outstanding and are the next Phase 1 increments:

- `P1-03` CHS business-detail sync.
- `P1-14` MCOM Mall product/service references.
- `P1-15` Content preview before submission.
- `P1-18` Approval-version history for edits to live content (currently edits are
  blocked and must go through a change request).
- `P1-20` Admin pause action for approved promotions.
- `P1-28` Explicit item selection for High Street/group participation.
- `P1-35` Support request → task conversion.
- `P1-37` Email notification hooks.
- `P1-44` Campaign request detail view.
- `P1-45` Dedicated assigned AM/Agent panel in the business dashboard.
- `P1-48` Mobile layout verification for all new screens.
- `P1-50` Rich admin business detail screen (data exists via API).
- `P1-57` Audit history UI.
- `P1-58` Explicit "not configured yet" states for later-phase admin screens.
- `P1-62` / `P1-63` Workspace UI for preparing products/services and
  offers/coupons on behalf of a business (API supports `businessId`).
- `P1-64` Workspace campaign-request assistance UI.
- `P1-68` Full performance summary per AM/Agent portfolio.
- `P1-69` / `P1-73` / `P1-75` Expanded object-level authorization tests,
  security review and product sign-off.

## 10. Commands

```bash
# Backend
pnpm --filter backend build
pnpm --filter backend test -- --runInBand
pnpm --filter backend exec prisma db push
pnpm --filter backend run seed
pnpm --filter backend run db:backfill-assignments

# Frontend
pnpm --filter mcom_link build
VITE_API_URL=http://127.0.0.1:6008 pnpm --filter mcom_link build
```

Demo users (password `password123`, admin email login only; others use SSO in
production):

- `admin@mcomlinks.com` — Admin
- `manager@mcomlinks.com` — Account Manager
- `agent@mcomlinks.com` — Agent
- `bella@mcomlinks.com`, `fashion@mcomlinks.com`, `tech@mcomlinks.com` — Business
