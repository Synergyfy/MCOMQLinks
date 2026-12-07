# Phase 3 — Campaigns Implementation Plan

- **Status:** ✅ Complete — 2026-12-03
- **Date:** 2026-12-03
- **Scope:** Phase 3 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Phase 2 evidence:** [`09-phase-2-implementation.md`](./09-phase-2-implementation.md) · [`11-phase-2-acceptance-report.md`](./11-phase-2-acceptance-report.md)
- **Product requirements:** [`01-product-storyline-and-functional-requirements.md`](./01-product-storyline-and-functional-requirements.md)
- **Decisions:** [`03-phase-0-decisions.md`](./03-phase-0-decisions.md)

---

## 1. Goal

Deliver Group Rotators, Individual Business Campaigns and Brand/Partner
Campaigns as three distinct, independently controlled promotional experiences,
without changing the existing High Street rotator behaviour.

Phase 3 must prove:

- A group campaign contains only approved content from active group members.
- A business campaign is owned by one business and never modifies the shared
  High Street rotator.
- A brand campaign can target approved locations/rotators and can optionally
  place brand content into an eligible rotator under Admin control.
- Each campaign has its own public route, rotator, dates, lifecycle and tracking
  identity.
- Admin can preview, schedule, activate, pause, resume and complete each
  campaign independently.

---

## 2. Current-state audit

### 2.1 What already exists

| Area | Current implementation |
|---|---|
| High Street rotator | `HighStreet`, `Rotator`, `RotatorItem`, four strategies, preview, lifecycle, public `/h`, legacy `/r` |
| Content | `PromotionalItem`, `PromotionalOffer`, `Coupon`, approval workflow |
| Campaign requests | `CampaignRequest`, business create/edit/submit/cancel, admin review queue |
| Business participation | High Street status, nominations, inclusion and High Street performance |
| Tracking | `Activity` with High Street, rotator, item and offer context |
| Admin UI | `/admin/rotators`, `/admin/campaign-requests` |
| Business UI | `/dashboard/participation`, `/dashboard/campaigns` (requests only) |

### 2.2 What is missing or coupled to High Street

| Gap | Evidence |
|---|---|
| No `Group`, `GroupMembership` or group campaign | Schema has no Group model; `CampaignRequest` is the only campaign-shaped record |
| No `Campaign` / `CampaignParticipant` | Requests are never converted into a configured campaign |
| No `Brand` or brand-owned content | `PromotionalItem.businessId` is required; no brand entity exists |
| Rotator engine is High Street-only | `RotatorService.getDefinition()` queries `HighStreet` and only selects `HIGH_STREET` rotators |
| Admin preview is High Street-only | `getDefinitionByRotatorId()` resolves through `Rotator.highStreetId`; group/business/brand rotators have no high street |
| Public storefront is High Street-shaped | `/h` DTO, `StorefrontPage`, `api/storefront.ts` are typed around `highStreet` |
| Business participation has a placeholder | `BusinessService.getParticipation()` returns `groups: []` |
| Campaign request is not connected to delivery | Admin approval updates the request only; no campaign/rotator is created |
| No campaign tracking context | `Activity` has rotator context but no `campaignId`, `groupId` or `brandId` |
| No admin pages for campaigns | Admin navigation has campaign requests and High Street rotators only |
| Seed has no group/brand fixtures | `prisma/fixtures/phase0-future.json` defines them but `seed.ts` does not create them |

### 2.3 Constraints we must preserve

- `/h/:slug` and `/r/:locationId` responses and behaviour must not regress.
- High Street acceptance baseline remains valid: Peckham active with two items,
  Demo Mall draft with zero.
- Business-only SSO and admin-only local login remain unchanged.
- Agents, Account Managers and affiliates remain outside MCOM Links (D9/D10).
- Migration remains additive, hand-written SQL, idempotent, validated with
  `prisma migrate diff`, never `prisma db push`.
- No mandatory customer registration.
- QR resolver and full `TrackingEvent` remain Phase 4; Phase 3 uses controlled
  public campaign routes.

---

## 3. Recommended Phase 3 decisions

These are proposed defaults. They should be confirmed before implementation.

| # | Decision | Recommended default |
|---|---|---|
| P3-D1 | Campaign model | One unified `Campaign` record with `campaignType = GROUP \| BUSINESS \| BRAND`; a `Group` or `Brand` owns the relevant campaign type |
| P3-D2 | Rotator ownership | Exactly one delivery `Rotator` per campaign (`Rotator.campaignId` unique); High Street rotators keep `highStreetId` only |
| P3-D3 | Brand content ownership | `PromotionalItem.businessId` becomes nullable and `brandId` is added; exactly one owner is required |
| P3-D4 | Group governance | Admin creates and manages groups and memberships in Phase 3; businesses can view membership and nominate content; no local group-admin login. A `coordinator` membership flag is reserved for the future |
| P3-D5 | Active campaign cardinality | At most one active/scheduled group campaign per group and one active brand campaign per brand, so `/g/:slug` and `/b/:brandSlug` are deterministic |
| P3-D6 | Brand targeting | A brand campaign has its own `/b` rotator by default; Admin may additionally place approved brand items into selected High Street/group rotators through campaign targets |
| P3-D7 | Business campaign ownership | A business campaign can only contain content owned by that business; it cannot alter High Street rotator configuration |
| P3-D8 | Entitlements | Group and business participation still requires an active business subscription; business-campaign activation respects `maxActiveCampaigns`; brand campaigns are Admin-owned and do not depend on business billing |
| P3-D9 | Request lifecycle vs delivery lifecycle | `CampaignRequest` keeps the review workflow; an approved request is converted into a separate `Campaign` in `draft` by an explicit Admin action |
| P3-D10 | QR scope | Phase 3 exposes controlled `/g`, `/c`, `/b` links and existing QR artwork generation; `QRCode`/`DynamicLink` persistence and `/q/:code` remain Phase 4 |
| P3-D11 | Group coordinator | No new local auth role. A business can be flagged as coordinator in `GroupMembership.role`, but Phase 3 permissions remain Admin-only |
| P3-D12 | Public API compatibility | Keep `/h` response shape unchanged; new routes return context-specific wrappers mapped from the same generic engine |

If any of these conflict with the product owner’s intent, resolve it before
starting the schema slice.

---

## 4. Target domain model

### 4.1 New models

| Model | Purpose | Key fields |
|---|---|---|
| `Group` | Named collection of businesses with a shared campaign | `id`, `slug`, `name`, `description`, `highStreetId?`, `status`, `createdById`, timestamps |
| `GroupMembership` | Business membership and governance state | `groupId`, `businessId`, `role`, `status`, `joinedAt`, `approvedById`, `removedAt` |
| `Brand` | National/partner/affiliate advertiser | `id`, `slug`, `name`, `description`, `logoUrl`, `websiteUrl`, `partnerType`, `disclosure`, `status`, timestamps |
| `Campaign` | Configured group/business/brand promotion | `id`, `slug`, `name`, `campaignType`, `groupId?`, `businessId?`, `brandId?`, `status`, `objective`, `audience`, `desiredOutcome`, `budget`, `startDate`, `endDate`, `sourceRequestId?`, lifecycle timestamps |
| `CampaignParticipant` | Content approved for a campaign | `campaignId`, `businessId?`, `brandId?`, `promotionalItemId`, `status`, `source`, `decidedById`, `decidedAt`, `notes` |
| `CampaignTarget` | Location/rotator targeting, mainly for brands | `campaignId`, `highStreetId?`, `rotatorId?`, `status` |
| `CampaignRequestItem` | Content selected in a business campaign request | `requestId`, `promotionalItemId`, `businessId` |

### 4.2 Existing model changes

| Model | Change |
|---|---|
| `PromotionalItem` | `businessId` nullable; add `brandId?`; require exactly one owner |
| `Rotator` | Add `groupId?`, `businessId?`, `brandId?`, `campaignId? @unique`; keep `highStreetId?` |
| `RotatorItem` | `businessId` nullable; add `brandId?`, `campaignId?`; require a business or brand owner; add campaign/brand indexes |
| `CampaignRequest` | Add `campaignId? @unique`, `desiredOutcome?`, `destinationUrl?`, `contactDetails?`, `convertedAt?` |
| `Activity` | Add `campaignId?`, `groupId?`, `brandId?` plus campaign/brand indexes |

### 4.3 Invariants

- `Campaign.campaignType = GROUP` requires `groupId`, and forbids `businessId`/`brandId`.
- `Campaign.campaignType = BUSINESS` requires `businessId`, and forbids `groupId`/`brandId`.
- `Campaign.campaignType = BRAND` requires `brandId`, and forbids `groupId`/`businessId`.
- `Rotator.rotatorType = GROUP` requires `groupId`; `BUSINESS_CAMPAIGN` requires
  `businessId` + `campaignId`; `BRAND` requires `brandId` + `campaignId`.
- A High Street rotator must not carry `groupId`, `businessId`, `brandId` or
  `campaignId`.
- `PromotionalItem` and `RotatorItem` must have exactly one owner:
  `businessId` or `brandId`.
- Only approved/active/scheduled content can become a campaign participant.
- A group participant must be an active member of that group at the time it is
  added, and must remain an active member to be eligible at delivery time.
- A business campaign participant must belong to the campaign’s business.
- A brand campaign participant must belong to the campaign’s brand, unless an
  Admin explicitly approves partner content with a disclosure.

Use database `CHECK` constraints for ownership/campaign-type invariants in
`phase3-migration.sql`; Prisma does not model checks, so also enforce them in
services.

---

## 5. Rotator engine refactor

The Phase 2 engine is strong but High Street-specific. Reuse it rather than
forking it.

### 5.1 Generic definition

Replace the High Street-only `RotatorDefinition.highStreet` assumption with a
generic context:

```ts
type RotatorContextType =
  | 'HIGH_STREET'
  | 'GROUP'
  | 'BUSINESS_CAMPAIGN'
  | 'BRAND';

interface RotatorContext {
  type: RotatorContextType;
  id: string;
  slug: string;
  name: string;
  campaignName: string;
  status: string;
  // Context-specific fields
  highStreet?: RotatorHighStreetSummary;
  group?: RotatorGroupSummary;
  campaign?: RotatorCampaignSummary;
  business?: RotatorBusinessSummary;
  brand?: RotatorBrandSummary;
}
```

Keep the existing `RotatorDefinition` fields (`rotator`, `items`, fallback) and
replace `highStreet` with `context` internally. Preserve the current public
`/h` DTO in the controller layer.

### 5.2 Definition loaders

Add focused loaders:

- `getHighStreetDefinition(idOrSlug)` — current behaviour.
- `getGroupDefinition(idOrSlug)` — `Group` by id/slug → active `GROUP`
  campaign → `Rotator` → items.
- `getBusinessCampaignDefinition(idOrSlug)` — `Campaign` by id/slug with
  `campaignType = BUSINESS` → rotator → items.
- `getBrandDefinition(idOrSlug)` — `Brand` by id/slug → active/scheduled
  `BRAND` campaign → rotator → items.
- `getDefinitionByRotatorId(rotatorId)` — load rotator and dispatch by
  `rotatorType`; this makes preview and fallback-test work for every campaign.

Cache keys must be namespaced by context type, e.g. `hs:...`, `group:...`,
`campaign:...`, `brand:...`, plus `rotator:id:...`. `invalidateAll()` remains
the mutation hook; group membership, campaign, brand, participant, target and
rotator item changes must call it.

### 5.3 Eligibility rules

Use a small policy layer, not inline branch sprawl:

| Check | High Street | Group | Business campaign | Brand |
|---|---|---|---|---|
| Context public | High Street active | Group active | Campaign active/scheduled and in dates | Brand active and campaign active/scheduled and in dates |
| Rotator public | Existing status/date rules | Same | Same | Same |
| Item included/dates | Existing | Existing | Existing | Existing |
| Content approved/active | Existing | Existing | Existing | Existing |
| Business subscription | Existing | Existing | Existing | Not applicable to brand-owned items |
| Membership | N/A | Active `GroupMembership` required | N/A | N/A |
| Campaign ownership | N/A | Participant belongs to group | Item belongs to campaign business | Item belongs to brand or approved partner |
| Brand target | N/A | N/A | N/A | Campaign target must include the rotator/high street when placed in a shared rotator |

For brand items placed into a High Street rotator, the High Street public status
still applies, and the brand campaign must be active and targeted at that
rotator. This is the only path that mixes campaign content into a shared
High Street rotator.

### 5.4 Public responses

- `/h/:slug` keeps its current shape: `highStreet`, `rotator`, `item`,
  `totalEligible`, `fallback`.
- `/g/:slug` returns `group`, `campaign`, `rotator`, `item`,
  `totalEligible`, `fallback`.
- `/c/:slug` returns `campaign`, `business`, `rotator`, `item`,
  `totalEligible`, `fallback`.
- `/b/:brandSlug` returns `brand`, `campaign`, `rotator`, `item`,
  `totalEligible`, `fallback`.

All four routes use the same `getNext`, `preview`, `getExperience` and tracking
logic. The only difference is the definition loader and response mapper.

### 5.5 Tracking

`trackAction` must write `campaignId`, `groupId` and `brandId` where present, in
addition to the existing rotator/item/business context. Campaign performance is
then derived from `Activity` by `campaignId`; no `TrackingEvent` model is
introduced until Phase 4.

### 5.6 Concurrency, cache and N+1

- Reuse the Phase 2 row lock and atomic counter behaviour unchanged.
- The generic definition includes group membership IDs and campaign target IDs
  in one fixed set of queries; do not query per item.
- Keep the 5-second per-process cache. Multi-instance invalidation remains a
  Phase 6 concern.
- No MQ is required. Campaign activation/expiry is evaluated from dates and
  status at read time; notifications remain synchronous through the existing
  service.

---

## 6. Backend API surface

### 6.1 Admin — Groups

| Method | Route | Purpose |
|---|---|---|
| `GET/POST` | `/admin/groups` | List/create groups |
| `GET/PATCH` | `/admin/groups/:id` | Detail/update |
| `POST` | `/admin/groups/:id/archive` | Archive with audit |
| `GET/POST` | `/admin/groups/:id/members` | List/add memberships |
| `PATCH/DELETE` | `/admin/groups/:id/members/:membershipId` | Activate/pause/remove membership |
| `GET` | `/admin/groups/:id/eligible-content` | Active members and approved content |
| `POST` | `/admin/groups/:id/campaign` | Create group campaign + rotator |

### 6.2 Admin — Campaigns

| Method | Route | Purpose |
|---|---|---|
| `GET/POST` | `/admin/campaigns` | List/create campaigns, filter by type/status/owner |
| `GET/PATCH` | `/admin/campaigns/:id` | Detail/update |
| `GET` | `/admin/campaigns/:id/eligible-content` | Eligible content for this campaign |
| `POST` | `/admin/campaigns/:id/participants` | Add/approve participants (single or bulk) |
| `PATCH/DELETE` | `/admin/campaigns/:id/participants/:participantId` | Approve/pause/remove participant |
| `GET/POST` | `/admin/campaigns/:id/targets` | Brand targets (locations/rotators) |
| `DELETE` | `/admin/campaigns/:id/targets/:targetId` | Remove target |
| `POST` | `/admin/campaigns/:id/activate` | Activate campaign + rotator |
| `POST` | `/admin/campaigns/:id/pause` | Pause campaign + rotator |
| `POST` | `/admin/campaigns/:id/resume` | Resume campaign + rotator |
| `POST` | `/admin/campaigns/:id/complete` | Complete and close delivery |
| `POST` | `/admin/campaigns/:id/preview` | Preview using the generic rotator engine |
| `POST` | `/admin/campaigns/:id/fallback-test` | Test fallback |

Existing generic rotator endpoints (`/admin/rotators/:id/items`, reorder,
preview, fallback, lifecycle) remain the item-level API and should work for all
rotator types after the engine refactor.

### 6.3 Admin — Brands and request conversion

| Method | Route | Purpose |
|---|---|---|
| `GET/POST` | `/admin/brands` | List/create brands |
| `GET/PATCH` | `/admin/brands/:id` | Detail/update |
| `POST` | `/admin/brands/:id/archive` | Archive |
| `GET/POST` | `/admin/brands/:id/items` | Brand-owned promotional content |
| `PATCH/DELETE` | `/admin/brands/:id/items/:itemId` | Edit/archive brand content |
| `POST` | `/admin/campaign-requests/:id/configure` | Convert approved request into a draft business campaign |

The existing `POST /admin/campaign-requests/:id/decision` remains the review
action. `configure` is only allowed for an approved request with no existing
campaign.

### 6.4 Business

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/businesses/me/groups` | Memberships, group campaigns and inclusion status |
| `GET` | `/businesses/me/campaigns` | Business campaigns + group participations |
| `GET` | `/businesses/me/campaigns/:id` | Campaign detail and performance |
| `POST` | `/businesses/me/groups/:groupId/nominations` | Nominate an approved item for a group campaign |
| `DELETE` | `/businesses/me/groups/:groupId/nominations/:participantId` | Withdraw a group nomination |
| `GET/POST` | `/businesses/me/campaign-requests` | Existing request queue, extended with content selection |
| `PATCH` | `/businesses/me/campaign-requests/:id` | Existing draft/change-required editing |

### 6.5 Public

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/g/:slug`, `/g/:slug/next`, `/g/:slug/items` | Group campaign experience |
| `POST` | `/g/:slug/track/:itemId/:type` | Group engagement tracking |
| `GET` | `/c/:slug`, `/c/:slug/next`, `/c/:slug/items` | Business campaign experience |
| `POST` | `/c/:slug/track/:itemId/:type` | Business campaign tracking |
| `GET` | `/b/:brandSlug`, `/b/:brandSlug/next`, `/b/:brandSlug/items` | Brand campaign experience |
| `POST` | `/b/:brandSlug/track/:itemId/:type` | Brand tracking |
| `GET` | `/h/:slug`, `/r/:locationId` | Existing High Street routes, unchanged |

Route limits and URL validation follow the Phase 2 tracking contract. QR artwork
continues to be generated from these controlled URLs until Phase 4.

---

## 7. Frontend plan

### 7.1 Public storefront

Refactor the existing storefront into a shared rotator experience:

- Keep `StorefrontPage` as the `/h` and `/r` entry point.
- Add `/g/:slug`, `/c/:slug`, `/b/:brandSlug` routes.
- Normalise the four API responses into one UI model.
- Make `StorefrontHeader` accept a generic context label:
  - High Street: High Street name.
  - Group: group name.
  - Business campaign: campaign name + business name.
  - Brand: brand name + campaign name + disclosure.
- Keep existing swipe/previous/next, impression recording, fallback and CTA
  behaviour.
- Add campaign disclosure where present for brand/partner campaigns.
- Keep claim/redeem working through the existing item/offer identifiers.
- Ensure no route ever falls back to an unrelated High Street experience.

### 7.2 Admin

- Add **Groups** to admin navigation.
  - Group list/create/edit/archive.
  - Membership management with active/inactive/removed states.
  - Eligible content browser.
  - Create group campaign and open its rotator workspace.
- Add **Campaigns** to admin navigation.
  - Filter by type/status/owner.
  - Detail page with content, participants, targets, dates and lifecycle.
  - Brand management and brand content editor.
  - Request-to-campaign configuration flow.
- Extend **Campaign Requests**:
  - Show requested content and desired outcome.
  - After approval, show “Configure campaign”.
  - Link to the created campaign and rotator.
- Make the rotator workspace generic.
  - Add `/admin/rotators/:id` detail/workspace or extract reusable rotator
    item/settings/preview components from `RotatorManager`.
  - Do not copy the 1,485-line High Street screen into three new pages.
- Add campaign links and QR artwork download using the controlled `/g`, `/c`,
  `/b` URLs.
- Update the admin overview placeholders that currently say “Phase 3”.

### 7.3 Business

- `/dashboard/participation`:
  - Replace the `groups: []` placeholder with real memberships.
  - Show group campaign inclusion status.
- `/dashboard/campaigns`:
  - Separate “Requests” and “Live campaigns”.
  - Show business campaigns, group participations and campaign performance.
  - Show public link and preview for active campaigns.
  - Request form gains content selection and desired outcome.
- `/dashboard/analytics`:
  - Add campaign/group breakdowns from `Activity.campaignId`/`groupId`.
  - Full filter/export work remains Phase 4.

---

## 8. Migration, seed and data safety

### 8.1 Migration

Create `apps/backend/prisma/phase3-migration.sql`, additive and idempotent:

1. Create `Brand`, `Group`, `GroupMembership`, `Campaign`,
   `CampaignParticipant`, `CampaignTarget` and `CampaignRequestItem`.
2. Add group/business/brand/campaign columns and foreign keys to `Rotator`.
3. Make `PromotionalItem.businessId` nullable and add `brandId`.
4. Make `RotatorItem.businessId` nullable and add `brandId`/`campaignId`.
5. Add `campaignId`, desired outcome and contact fields to `CampaignRequest`.
6. Add `campaignId`, `groupId`, `brandId` to `Activity`.
7. Add indexes:
   - `Group(status)`, `Group(highStreetId)`
   - `GroupMembership(groupId, status)`, `GroupMembership(businessId, status)`
   - `Campaign(campaignType, status)`, `Campaign(groupId, status)`,
     `Campaign(businessId, status)`, `Campaign(brandId, status)`,
     `Campaign(status, startDate, endDate)`
   - `CampaignParticipant(campaignId, status)`,
     `CampaignParticipant(businessId, status)`
   - `CampaignTarget(campaignId, status)`, `CampaignTarget(highStreetId)`
   - `Rotator(campaignId, status)`, `Rotator(groupId, status)`,
     `Rotator(brandId, status)`
   - `RotatorItem(campaignId, status)`, `RotatorItem(brandId, status)`
   - `Activity(campaignId, type, createdAt)`,
     `Activity(brandId, type, createdAt)`, `Activity(groupId, type, createdAt)`
8. Add `CHECK` constraints for owner/campaign-type invariants.

Validation follows the Phase 2 rule:

```bash
pnpm --filter backend exec prisma migrate deploy
psql "$DATABASE_URL" -f prisma/baseline-schema-reconcile.sql
psql "$DATABASE_URL" -f prisma/phase0-migration.sql
psql "$DATABASE_URL" -f prisma/phase1-migration.sql
psql "$DATABASE_URL" -f prisma/phase1-remove-agent-workspace.sql
psql "$DATABASE_URL" -f prisma/phase1-completion.sql
psql "$DATABASE_URL" -f prisma/phase2-migration.sql
psql "$DATABASE_URL" -f prisma/phase3-migration.sql
pnpm --filter backend db:backfill-phase3
pnpm --filter backend seed
```

Then run:

```bash
pnpm --filter backend exec prisma migrate diff \
  --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script
```

Result must be “This is an empty migration.” Never use `prisma db push`.

### 8.2 Backfill

Existing production data has no groups/campaigns/brands. The Phase 3 backfill
should therefore be light:

- Verify existing High Street rotators still satisfy the new constraints.
- Report any `PromotionalItem`/`RotatorItem` rows with ambiguous ownership.
- Leave existing approved `CampaignRequest` rows for explicit Admin
  configuration; do not auto-create campaigns.
- Make the script idempotent and support `--dry-run`.

### 8.3 Seed

Extend `seed.ts` with fixtures matching `phase0-future.json`:

- Group **Peckham Independents** with Bella’s Boutique, Fashion Hub and Tech
  World as active members.
- Group campaign with approved items from at least two member businesses.
- Business campaign converted from Bella’s approved campaign request.
- Brand **247GBS** with a draft/active brand campaign and brand-owned content.
- A brand campaign target for Peckham High Street, verified through a temporary
  placement in the acceptance pass rather than permanently changing the
  two-item Peckham High Street baseline.

The seed must clear Phase 3 tables before recreating fixtures and remain
safe to run from a clean database.

---

## 9. Security and authorization

- Admin-only: group CRUD, membership changes, campaign CRUD, participants,
  targets, brand content, campaign activation/lifecycle.
- Business can read only its own groups, campaigns, requests and performance.
- Business can nominate only its own approved/active content and only if it is
  an active member of the target group.
- Business cannot set campaign status, rotator configuration, participant
  approval, target placement or brand ownership.
- Brand content is Admin-owned; it is never editable by a business.
- Reuse `BusinessScopeService` for business-scoped reads/writes.
- Record `AuditLog` entries for every group, membership, campaign, participant,
  target, brand and lifecycle mutation.
- Reject cross-group content, cross-business campaign content and campaign
  changes that target a High Street rotator.
- Keep public campaign tracking free of PII beyond the existing lead capture
  contract.

---

## 10. Testing and verification

### 10.1 Unit tests

- Campaign status transitions and lifecycle guards.
- Group membership transitions and archive behaviour.
- Campaign ownership invariants (group/business/brand).
- Rotator engine eligibility for all four context types.
- Group campaign excludes non-members and paused/removed members.
- Business campaign excludes other businesses’ content.
- Brand items require an active brand and campaign; they bypass business
  subscription checks but still require a public High Street/rotator when
  placed in a shared rotator.
- Brand target validation and rejection of untargeted placement.
- All four strategies still pass their Phase 2 fairness tests.
- Preview never mutates pointer/counters and works by rotator id for all types.
- Tracking writes campaign/group/brand context.

### 10.2 API and database

- Migration runs twice; no duplicate objects.
- `prisma migrate diff` reports no drift.
- Backfill dry-run and real run are idempotent.
- Admin authorization tests for every new write endpoint.
- Business object-level authorization tests.
- Cross-group/cross-business negative tests.
- Public route smoke tests for `/g`, `/c`, `/b`, including fallback.
- Concurrency smoke test for one group and one brand rotator.

### 10.3 Browser acceptance

- Admin creates a group, adds members, creates a group campaign, previews and
  activates it.
- Business sees group membership and nominates content.
- Admin converts an approved business request into a campaign, configures
  content, previews and activates it.
- Admin creates a brand, brand content and brand campaign, targets Peckham,
  previews and activates it.
- Customers load `/g`, `/c`, `/b` and navigate next/previous/swipe.
- No campaign route falls back to the High Street rotator.
- High Street `/h` and legacy `/r` still behave exactly as Phase 2.
- No console errors.

### 10.4 Acceptance mapping

| Criterion | Verification |
|---|---|
| P3-23 distinct destinations | Capture `/h`, `/g`, `/c`, `/b` URLs and tracking rows with distinct context |
| P3-24 group contains only participants | Add a non-member item; API rejects; public group never shows it |
| P3-25 business campaign cannot take over High Street | Snapshot High Street items/pointer before and after business campaign activation |
| P3-26 scheduling and expiry | Activate future campaign; public fallback until start; expired campaign falls back |
| P3-27 Admin preview before activation | Preview returns items without changing pointer/counters |
| P3-28 product-owner sign-off | Acceptance report with API/browser evidence |

After the pass, reset the database with `pnpm --filter backend seed` and record
the final demo state.

---

## 11. Delivery sequence

### Slice 0 — Confirm decisions and baseline

- Confirm the P3-D1–P3-D12 defaults.
- Capture current High Street acceptance state as a regression baseline.
- Add Phase 3 feature flags:
  - `FEATURE_GROUP_CAMPAIGNS`
  - `FEATURE_BUSINESS_CAMPAIGNS`
  - `FEATURE_BRAND_CAMPAIGNS`
- Define campaign/group/brand status constants and transitions.

### Slice 1 — Schema, migration and seed

- Add models/columns/checks/indexes.
- Add `phase3-migration.sql` and `db:backfill-phase3`.
- Extend seed with group, business campaign and brand fixtures.
- Validate migration and seed before writing new APIs.

### Slice 2 — Generic rotator engine

- Refactor definitions, loaders, eligibility policies and public mappers.
- Keep `/h` and `/r` contracts unchanged.
- Add regression tests for all four Phase 2 strategies.
- Add group/business/brand definition and eligibility tests.

### Slice 3 — Groups

- Admin groups, memberships, eligible content.
- Group campaign + rotator creation.
- Business group membership view and nominations.
- Group archive, membership removal and cache invalidation.

### Slice 4 — Business campaigns

- Extend campaign request with content/desired outcome.
- Add request-to-campaign conversion.
- Admin campaign configuration, participants, preview and lifecycle.
- Business campaign list/detail/performance API.
- Business dashboard campaign UI.

### Slice 5 — Brand campaigns

- Brand CRUD and brand-owned content.
- Brand campaign creation, targeting and disclosure.
- Optional placement of brand items into selected High Street/group rotators.
- Brand admin UI and public `/b` route.

### Slice 6 — Public storefront and admin UI

- Generic storefront route handling and header/context UI.
- `/g`, `/c`, `/b` routes.
- Generic rotator workspace or extracted reusable rotator panels.
- Campaign links/QR artwork and admin navigation updates.

### Slice 7 — Verification and documentation

- Unit/API tests, migration parity, concurrency checks.
- Browser acceptance for all five public experiences (High Street, group,
  business, brand, legacy).
- Phase 3 acceptance report.
- Update roadmap, session log and implementation doc.

---

## 12. Phase 3 task checklist

### Groups

- [ ] **P3-01** Add `Group` and `GroupMembership` models.
- [ ] **P3-02** Add Admin group management and business membership management.
- [ ] **P3-03** Add optional coordinator flag subject to Admin control.
- [ ] **P3-04** Build group campaign/rotator configuration.
- [ ] **P3-05** Enforce approved group members and approved content only.
- [ ] **P3-06** Build `/g/:groupSlug`.
- [ ] **P3-07** Ensure group never falls back to High Street.
- [ ] **P3-08** Add group performance reporting.

### Business campaigns

- [ ] **P3-09** Add `Campaign` and `CampaignParticipant` with campaign type.
- [ ] **P3-10** Implement request review and request-to-campaign workflow.
- [ ] **P3-11** Build Admin configuration, content, scheduling and activation.
- [ ] **P3-12** Build business campaign detail and performance view.
- [ ] **P3-13** Build `/c/:campaignSlug`.
- [ ] **P3-14** Give business campaigns their own destination and tracking id.
- [ ] **P3-15** Ensure business campaigns never alter High Street configuration.
- [ ] **P3-16** Add campaign transitions, pause and completion.

### Brand campaigns

- [ ] **P3-17** Add `Brand` and partner/affiliate metadata.
- [ ] **P3-18** Add brand campaign creation, targeting, dates, destination and attribution.
- [ ] **P3-19** Allow brand content in eligible rotators under Admin control.
- [ ] **P3-20** Add affiliate/sponsor disclosure fields.
- [ ] **P3-21** Build `/b/:brandSlug`.
- [ ] **P3-22** Add brand campaign performance reporting.

### Verification

- [ ] **P3-23** Verify distinct High Street/group/business/brand destinations.
- [ ] **P3-24** Verify group campaign contains only its participants.
- [ ] **P3-25** Verify business campaign cannot take over High Street.
- [ ] **P3-26** Verify campaign scheduling and expiry.
- [ ] **P3-27** Verify Admin preview before activation.
- [x] **P3-28** Obtain product-owner sign-off. Approved 2026-12-03.

---

## 13. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Generic engine refactor regresses High Street | Keep `/h` response stable; run all Phase 2 tests before adding campaign routes |
| Brand content ownership breaks existing business queries | Make ownership nullable additively; add check constraint; update all `business` joins to optional owner unions |
| Campaign types become inconsistent | Database checks + service guards + shared constants |
| Group membership changes leave stale content | Invalidate cache and pause/remove participants transactionally; recheck membership at delivery |
| Admin UI duplicates the 1,485-line rotator screen | Extract reusable rotator item/settings/preview components or add a generic rotator detail route |
| Two lifecycle sources (Campaign vs Rotator) drift | Campaign lifecycle action updates rotator transactionally; public eligibility requires both |
| `/g` or `/b` ambiguous if multiple active campaigns | Enforce one active/scheduled campaign per group/brand in Phase 3 |
| Brand placement into High Street changes baseline | Keep brand placement opt-in and test with a temporary target; do not change the seeded Peckham baseline |
| Phase 4 QR resolver not ready | Use controlled `/g`, `/c`, `/b` URLs in Phase 3; keep QR persistence deferred |
| Multi-instance cache invalidation | Keep the existing 5s TTL and explicit invalidation; schedule shared cache for Phase 6 |

---

## 14. Definition of done

Phase 3 is complete when:

- Admin can create a group, manage members, create and activate a group
  campaign, preview it, pause/resume it and complete it.
- A business sees its group membership, nominates approved content and sees
  inclusion/performance.
- Admin can convert an approved business campaign request into a campaign,
  configure content and dates, preview and activate it.
- Admin can create a brand, brand content and a brand campaign, target a High
  Street/rotator, preview and activate it.
- `/g`, `/c` and `/b` serve real approved content with their own identity and
  never fall back to the High Street rotator.
- Business campaigns cannot alter the High Street rotator.
- Campaign tracking is attributed by campaign/group/brand and visible in
  business/admin reporting.
- Phase 2 High Street acceptance still passes.
- Migration is idempotent, drift-free and documented.
- Seed produces a complete demo for all arrangements.
- Phase 3 acceptance report and product-owner sign-off are recorded.

---

## 15. Immediate next step

Start with **Slice 0 and Slice 1**: confirm the decisions above, then implement
the additive schema, migration, constants and seed fixtures before touching the
engine or UI.

If the recommended defaults are accepted, the first implementation commit
should be:

`feat: add phase 3 campaign and group domain schema`
