# Phase 3 — Campaigns Implementation Record

- **Status:** ✅ Complete — 2026-12-03
- **Branch:** `feat/phase-3-campaigns`
- **Scope:** Phase 3 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Plan:** [`12-phase-3-implementation-plan.md`](./12-phase-3-implementation-plan.md)
- **Acceptance:** [`14-phase-3-acceptance-report.md`](./14-phase-3-acceptance-report.md)

This record covers Group Rotators, Individual Business Campaigns and
Brand/Partner Campaigns. The Phase 2 High Street rotator remains intact and
continues to share the same delivery engine.

---

## 1. What was delivered

- `Group` and `GroupMembership` with Admin-controlled membership.
- `Campaign` and `CampaignParticipant` with `GROUP`, `BUSINESS` and `BRAND`
  campaign types.
- `Brand` with partner metadata and disclosure.
- `CampaignTarget` for brand location/rotator targeting.
- Campaign request content selection through `CampaignRequestItem`.
- Brand-owned promotional content via nullable `PromotionalItem.businessId` and
  `brandId`.
- Generic rotator engine context for High Street, group, business and brand
  campaigns, sharing the Phase 2 strategy, concurrency, cache and fallback code.
- Public `/g/:slug`, `/c/:slug` and `/b/:brandSlug` experiences.
- Admin Groups, Campaigns and Brands workspaces.
- Business group membership, campaign list, content nomination and campaign
  performance API.
- Campaign/group/brand attribution on `Activity`.
- Seed fixtures for a group campaign, business campaign and brand campaign.

---

## 2. Schema

Additive, idempotent migration:
`apps/backend/prisma/phase3-migration.sql`.

| Model / change | Purpose |
|---|---|
| `Group` | Named business collective with optional High Street and status |
| `GroupMembership` | Business membership, role and lifecycle |
| `Brand` | Brand/partner owner with disclosure and status |
| `Campaign` | Delivery campaign with type, owner, dates, objective and lifecycle |
| `CampaignParticipant` | Approved/nominated content inside a campaign |
| `CampaignTarget` | Brand campaign targeting by High Street or rotator |
| `CampaignRequestItem` | Content selected on a business campaign request |
| `PromotionalItem` | `businessId` nullable, `brandId` added; exactly one owner |
| `Rotator` | `groupId`, `businessId`, `brandId`, `campaignId` added |
| `RotatorItem` | `businessId` nullable, `brandId` and `campaignId` added |
| `CampaignRequest` | Campaign conversion link, desired outcome, destination and contact fields |
| `Activity` | `groupId`, `campaignId`, `brandId` and campaign indexes |

Database `CHECK` constraints enforce:

- campaign type ↔ owner consistency;
- exactly one owner on promotional items, rotator items and participants;
- rotator type ↔ context consistency.

Key indexes include campaign lookup by type/status/owner, participant lookup,
brand targeting, campaign rotator items and Activity campaign reporting.

---

## 3. Engine

The Phase 2 engine was generalised rather than copied:

- `RotatorDefinition` now carries a generic `context` plus optional
  `group`, `campaign`, `brand` and `business` summaries.
- `RotatorService` has loaders for High Street, group, business campaign and
  brand campaign definitions.
- `getDefinitionByRotatorId()` dispatches by `rotatorType`, so Admin preview and
  fallback test work for every campaign.
- Eligibility policy now covers:
  - the context lifecycle (High Street, group, campaign, brand);
  - content dates/status;
  - business subscription/membership;
  - active group membership;
  - campaign ownership;
  - brand campaign targeting for shared High Street placement.
- Admin preview ignores draft/configured status but still checks content,
  ownership, dates and membership. This supports preview-before-activation.
- `/h` keeps its existing response contract. `/g`, `/c` and `/b` return a
  generic context plus the corresponding group/campaign/brand object.
- Tracking writes `campaignId`, `groupId` and `brandId` on `Activity`.
- Legacy `/r/:contextId/track/:itemId/:type` resolves High Street, group,
  business campaign or brand campaign context safely.

---

## 4. API surface

### Admin

| Area | Routes |
|---|---|
| Groups | `GET/POST /admin/groups`, `GET/PATCH /admin/groups/:id`, archive, members, eligible content, campaign creation |
| Campaigns | `GET/POST /admin/campaigns`, detail/update, eligible content, participants, targets, placements, preview, fallback, lifecycle, performance |
| Brands | `GET/POST /admin/brands`, detail/update, archive, brand items |
| Request conversion | `POST /admin/campaign-requests/:id/configure` |

### Business

| Route | Purpose |
|---|---|
| `GET /businesses/me/groups` | Membership, group campaigns, participants and inclusion |
| `POST /businesses/me/groups/:groupId/nominations` | Nominate approved content |
| `DELETE /businesses/me/groups/:groupId/nominations/:participantId` | Withdraw a nomination |
| `GET /businesses/me/campaigns` | Business campaigns and group participations |
| `GET /businesses/me/campaigns/:id` | Campaign detail and performance |
| Campaign request CRUD | Extended with selected content and desired outcome |

### Public

| Route | Purpose |
|---|---|
| `GET /g/:slug`, `/g/:slug/next`, `/g/:slug/items` | Group campaign |
| `POST /g/:slug/track/:itemId/:type` | Group engagement |
| `GET /c/:slug`, `/c/:slug/next`, `/c/:slug/items` | Business campaign |
| `POST /c/:slug/track/:itemId/:type` | Business campaign engagement |
| `GET /b/:brandSlug`, `/b/:brandSlug/next`, `/b/:brandSlug/items` | Brand campaign |
| `POST /b/:brandSlug/track/:itemId/:type` | Brand engagement |
| `/h`, `/r` | Unchanged High Street and legacy routes |

---

## 5. UI

- **Admin:** `/admin/groups`, `/admin/campaigns` and `/admin/brands` added to
  navigation.
  - Groups: create, members, membership pause/activate, eligible content,
    create campaign, public link.
  - Campaigns: list/filter, create, eligible content, add participants,
    preview, activate/pause/resume/complete, brand target and shared-rotator
    placement controls.
  - Brands: create, brand content, brand campaigns, disclosure, public link.
  - Campaign Requests: content/outcome display and “Configure campaign” action.
- **Business:** `/dashboard/campaigns` shows requests, live business campaigns,
  group campaigns, selected content and group nomination. Participation shows
  real group memberships.
- **Customer:** `/g`, `/c` and `/b` use the shared server-driven storefront
  with context-aware header, CTA, tracking, swipe/next/previous and fallback.
  Brand/partner disclosure is displayed on the offer card.
- Missing campaign images use the controlled fallback image.

---

## 6. Seed

`prisma/seed.ts` now creates:

- **Peckham Independents** group with Bella’s Boutique, Fashion Hub and Tech
  World as active members.
- **Peckham Independents Spring Collective** active group campaign with two
  included member items.
- **Bella’s Spring Weekend** active business campaign converted from an
  approved request.
- **247GBS** active brand with approved brand content and the **247GBS Shop
  Local** brand campaign.
- A Peckham High Street target for the brand campaign.

The High Street baseline remains at two items; brand placement into a shared
rotator is exercised through the Admin placement API/UI.

---

## 7. Verification performed

- Backend TypeScript build: passed.
- Frontend TypeScript/build: passed.
- Tests: **9 suites / 55 tests passed**.
- `phase3-migration.sql` ran twice successfully.
- `prisma migrate diff` returned **“This is an empty migration.”**
- Seed completed with all Phase 3 fixtures.
- Public API smoke:
  - `/h`, `/g`, `/c` and `/b` return distinct contexts and items.
  - Group campaign contains only active member content.
  - Business campaign does not alter High Street items.
  - Brand placement adds brand content to a targeted High Street rotator.
  - Preview works before activation.
  - Future campaign is scheduled and hidden until its start date.
  - Expired campaign resolves to fallback.
  - Campaign performance aggregates Activity by `campaignId`.
- Business API smoke:
  - group membership and campaign participation returned;
  - approved content nomination created a `business_nomination`;
  - Admin inclusion changed it to `included`.
- Browser checks:
  - Admin Groups, Campaigns and Brands render without console errors.
  - `/g`, `/c`, `/b` and `/h` render without console errors.
  - Brand image fallback works.
  - Business dashboard shows live campaigns and group nomination controls.

---

## 8. Known follow-ups

- Full `TrackingEvent`, QRCode/DynamicLink resolver and report filtering remain
  Phase 4.
- Campaign analytics is Activity-based in Phase 3. Phase 4 replaces the legacy
  reporting layer with the richer attribution model.
- The generic rotator workspace is driven through the campaign pages and
  existing `/admin/rotators` item APIs; further UI extraction of the Phase 2
  rotator item table is a cleanup opportunity, not a functional gap.
- Multi-instance cache invalidation remains a Phase 6 concern.
- Product-owner sign-off for the three campaign scenarios (`P3-28`) was
  approved on 2026-12-03. See
  [14-phase-3-acceptance-report.md](./14-phase-3-acceptance-report.md).
