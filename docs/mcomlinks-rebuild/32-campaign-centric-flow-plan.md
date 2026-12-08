# 32 — Campaign-Centric Flow Plan (Promotions + Brands Removed)

> **Decision update:** Promotions and brands are being removed entirely from the
> codebase — frontend, backend, admin and data model. Products and services now
> connect directly to campaigns. Campaigns are created with status `pending`,
> admin approves them to `active`, and approval performs placement:
> High Street campaigns are added to the High Street rotator automatically;
> Independent campaigns become their own public collection with a link and QR.
>
> This supersedes the earlier draft that kept `PromotionalItem` internally.

## Implementation status (2026-12-07)

Implemented in the working tree:

- Promotions and brands removed from the Prisma schema, backend modules,
  dashboard, admin, customer account and public routes.
- `Campaign` is now the content record with `contentType`, `placement`,
  product/service details entered inline (`title`, `category`, `duration`,
  `price`, image, description, link), offer fields, display coupon code,
  instruction steps and independent collection items.
  The standalone catalog (`BusinessProduct` / `BusinessService`) and
  `/dashboard/products` were removed.
- `RotatorItem` points at `campaignId`; High Street rotators serve campaigns.
- High Street campaigns are auto-published on creation (`active`, or
  `scheduled` when the start date is in the future) and added to the rotator
  immediately. Independent collections still start at `status = pending` for
  admin review.
- Admin approval (for existing pending High Street campaigns and all
  independent collections):
  - High Street → `active`/`scheduled` and auto-added to the High Street
    rotator. A draft High Street/rotator is auto-activated during approval.
  - Independent → `active`/`scheduled`, published at `/i/:slug`, managed QR
    auto-created and activated.
  - Group → rejected with “coming soon”.
- Campaign creation moved from a dashboard modal to its own page
  (`/dashboard/campaigns/new` and `/dashboard/campaigns/:id/edit`) with a live
  public preview beside the form.
- Public routes: `/h/:slug`, `/i/:slug`, `/campaign/:slug`, `/q/:publicCode`.
- Removed public claim/redeem/offer routes and customer saved offers/coupons.
- Database was reset and a fresh baseline migration was created at
  `apps/backend/prisma/migrations/20261207000000_init`.
- `prisma/seed.ts` was rewritten for the new model and includes:
  - admin `admin@mcomlinks.com / password123`
  - admin `admin@centralhubsolution.com / AdminPass2026!`
  - business `bella@mcomlinks.com / password123`
  - customer `customer@mcomlinks.com / password123`
  - `/h/peckham-high-street` and `/i/bella-favourites`.

Verified:

- Backend TypeScript build and 37 unit tests pass.
- Frontend TypeScript build and Vite production build pass.
- Smoke-tested public High Street next-item, public campaign detail,
  independent collection, QR resolution, admin campaign list, admin approval,
  High Street auto-placement and independent QR auto-creation.

Remaining follow-ups:

- Add dedicated backend tests for the new campaign approval/placement flow.
- Revisit customer “discover” UX now that it lists campaigns.
- Paginate/soft-delete admin campaigns if data volume grows.
- Group campaign flow still needs a separate design before re-enabling.

---

## 1. Outcome

After this change:

1. There is **no promotions concept anywhere**:
   - no `/dashboard/offers`;
   - no promotions API;
   - no promotions admin screens;
   - no `PromotionalItem`, `PromotionalOffer`, `Coupon`, `CouponRedemption`,
     `SavedOffer` models;
   - no promotion-based approvals, participation, claims or coupon wallet.
2. There is **no brands concept anywhere**:
   - no `Brand` model;
   - no `/admin/brands`;
   - no brand campaigns, brand content, brand rotators or brand QR targets;
   - no `brandId` columns or brand analytics dimension.
3. A business creates a campaign directly:
   - type: **Product / Service / Coupon / Offer**;
   - placement: **High Street / Independent** (Groups shown as “Coming soon”);
   - content, banner, CTA, destination URL and optional step-by-step
     instructions live on the campaign.
4. Campaign creation status is `pending`.
5. Admin approves:
   - **High Street** → campaign becomes `active` and is inserted into the
     business's High Street rotator immediately.
   - **Independent** → campaign becomes `active`, publishes `/i/:slug` and gets
     a managed QR code.
   - **Groups** → rejected/disabled until the group flow is redesigned.
6. High Street rotator, QR, tracking and performance keep working, now reading
   from `Campaign` instead of `PromotionalItem`.

---

## 2. New domain model

### 2.1 Campaign becomes the content record

Because one campaign now owns one piece of content, put the content fields
directly on `Campaign` instead of keeping a separate content table.

```prisma
model Campaign {
  id                  String   @id @default(uuid())
  slug                String   @unique
  name                String
  // BUSINESS is the only active origin in v1. GROUP is reserved for later.
  campaignType        String   @default("BUSINESS") // BUSINESS | GROUP
  // PRODUCT | SERVICE | COUPON | OFFER | COLLECTION
  contentType         String
  // HIGH_STREET | INDEPENDENT | GROUP (GROUP rejected in v1)
  placement           String
  businessId          String
  business            BusinessProfile @relation(fields: [businessId], references: [id], onDelete: Cascade)
  highStreetId        String?
  highStreet          HighStreet? @relation(fields: [highStreetId], references: [id], onDelete: SetNull)

  // Review / lifecycle
  status              String   @default("pending") // pending | scheduled | active | paused | completed | cancelled | rejected | changes_required
  submittedAt         DateTime @default(now())
  reviewedById        String?
  reviewedAt          DateTime?
  reviewNotes         String?
  approvedById        String?
  approvedAt          DateTime?
  activatedById       String?
  activatedAt         DateTime?
  pausedAt            DateTime?
  pausedReason        String?
  completedAt         DateTime?
  cancelledAt         DateTime?

  // Customer-facing content
  title               String
  shortDescription    String   @default("")
  imageUrl            String?
  mediaType           String   @default("image")
  destinationType     String   @default("EXTERNAL") // EXTERNAL | INTERNAL | BOOKING
  destinationUrl      String?
  ctaLabel            String   @default("Find out more")
  ctaType             String   @default("redirect")

  // Product / service link
  productId           String?
  product             BusinessProduct? @relation(fields: [productId], references: [id], onDelete: SetNull)
  serviceId           String?
  service             BusinessService? @relation(fields: [serviceId], references: [id], onDelete: SetNull)

  // Coupon / offer details
  externalCouponCode  String?
  offerType           String?  // DISCOUNT | FIXED_PRICE | BOGO | FREE_SERVICE | VOUCHER | PACKAGE | GENERAL
  price               Float?
  originalPrice       Float?
  terms               String?
  validityNotes       String?

  // Dates
  startDate           DateTime?
  endDate             DateTime?

  createdById         String?
  createdAt           DateTime @default(now())
  updatedAt           DateTime @updatedAt

  steps               CampaignInstructionStep[]
  collectionItems     CampaignCollectionItem[] @relation("CollectionParent")
  includedIn          CampaignCollectionItem[] @relation("CollectionChild")
  rotatorItems        RotatorItem[]

  @@index([businessId, status])
  @@index([placement, status])
  @@index([contentType])
  @@index([highStreetId, status])
  @@index([status, startDate, endDate])
}
```

Notes:

- `Campaign.status` is the single state machine. There is no separate review
  status.
- Creation starts at `pending`. There is no `draft` in the new flow.
- `COLLECTION` is the independent campaign type. It has no product/service or
  offer content of its own; it lists child campaigns.
- `campaignType=GROUP` is reserved; no active code path in v1.

### 2.2 Instruction steps

```prisma
model CampaignInstructionStep {
  id          String   @id @default(uuid())
  campaignId  String
  campaign    Campaign @relation(fields: [campaignId], references: [id], onDelete: Cascade)
  position    Int
  title       String
  body        String   @default("")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@unique([campaignId, position])
  @@index([campaignId, position])
}
```

- Used by coupon and offer campaigns.
- 0..N steps, reorderable, positions normalised on save.
- Rendered on the independent collection detail page and on the High Street
  campaign detail/rotator card.

### 2.3 Independent collection

```prisma
model CampaignCollectionItem {
  id                 String   @id @default(uuid())
  campaignId         String
  campaign           Campaign @relation("CollectionParent", fields: [campaignId], references: [id], onDelete: Cascade)
  includedCampaignId String
  includedCampaign   Campaign @relation("CollectionChild", fields: [includedCampaignId], references: [id], onDelete: Cascade)
  position           Int
  createdAt          DateTime @default(now())

  @@unique([campaignId, includedCampaignId])
  @@index([campaignId, position])
  @@index([includedCampaignId])
}
```

Rules:

- Parent must be `contentType=COLLECTION`, `placement=INDEPENDENT`.
- Children must belong to the same business, be `active`/approved, and not be
  collections (no nesting in v1).
- At least one child before submitting.
- Parent cannot include itself.

### 2.4 Rotator model simplification

`RotatorItem` now points at a campaign, not a promotional item.

```prisma
model RotatorItem {
  id             String   @id @default(uuid())
  rotatorId      String
  rotator        Rotator  @relation(fields: [rotatorId], references: [id], onDelete: Cascade)
  campaignId     String
  campaign       Campaign @relation(fields: [campaignId], references: [id], onDelete: Cascade)
  businessId     String?
  position       Int      @default(0)
  weight         Int      @default(1)
  priority       Int      @default(0)
  status         String   @default("included")
  startDate      DateTime?
  endDate        DateTime?
  scarcityLimit  Int?
  deliveredCount Int      @default(0)
  claimCount     Int      @default(0)
  pausedAt       DateTime?
  pauseReason    String?
  createdById    String?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @default(now()) @updatedAt

  @@unique([rotatorId, campaignId])
  @@index([rotatorId, status, position])
  @@index([campaignId, status])
}
```

- Remove `promotionalItemId`, `brandId`, and the `campaignId` nullable
  behaviour. A rotator item always represents a campaign.
- Remove the per-campaign rotator created by the old flow. A High Street
  campaign lives in the High Street rotator; an Independent campaign has no
  rotator.
- `Rotator` loses `brandId` and `campaignId`. It remains for High Street and a
  future Group rotator.

### 2.5 QR model simplification

- Remove `QRCode.promotionalItemId` and `QRCode.brandId`.
- Destination types become:
  - `HIGH_STREET`
  - `GROUP` (reserved, disabled)
  - `INDEPENDENT_CAMPAIGN`
- Remove `OFFER`, `BUSINESS_CAMPAIGN`, `BRAND_CAMPAIGN`.
- `INDEPENDENT_CAMPAIGN` resolves to `/i/:slug`.
- Auto-create a managed QR when an Independent campaign is approved.

### 2.6 Tracking and conversion

- `TrackingEvent`: remove `promotionalItemId` and `brandId`. Keep `campaignId`,
  `rotatorId`, `rotatorItemId`, `highStreetId`, `groupId`, `qrCodeId`.
- Event types become campaign-centric:
  - `IMPRESSION`, `QR_SCAN`, `CAMPAIGN_VIEW`, `CLICK`.
  - Remove `OFFER_VIEW`, `LEAD`, `REDEMPTION` from active writes.
- `Lead` and `Conversion`: remove `promotionalItemId`. Keep `campaignId` for
  external conversion webhooks. If the conversion webhook is not needed, these
  can be dropped in a follow-up.
- Remove claim/redeem/confirmation pages and APIs.

### 2.7 Customer account impact

Removed because they are promotion-specific:

- `SavedOffer` model and `/account/saved`.
- `Coupon`, `CouponRedemption` models and `/account/coupons`,
  `/account/redemptions`.
- `Saved`, `Coupon`, `Redemption` sections in the customer dashboard/activity.
- Customer saved-offer state endpoints and coupon redeem endpoints.

Kept for now:

- Customer login/flags, profile, follows (business/group), notifications,
  privacy, settings, data export.
- `CustomerDiscoverPage` must either be hidden until a campaign discovery API
  exists, or reworked to list active campaigns. Recommend hiding it in this
  phase and shipping campaign discovery later.

### 2.8 Brand removal details

Delete:

- `Brand` model and all relations:
  - `Campaign.brandId`
  - `CampaignParticipant.brandId` (table removed anyway)
  - `Rotator.brandId`
  - `RotatorItem.brandId`
  - `TrackingEvent.brandId`
  - `QRCode.brandId`
- `BrandsService`, `AdminBrandsController`, the `/admin/brands` routes.
- `AdminBrandsPage.tsx`, admin nav item.
- `/b/:slug` public route and `BrandStorefrontController`.
- `BRAND` campaign type, `BRAND` rotator type, `BRAND_CAMPAIGN` QR type,
  `brandCampaigns` feature flag.
- Brand analytics dimension (`brand` group-by, `brandId` filters).
- Brand seed data and fixtures.

---

## 3. Campaign status flow

```text
create ──► pending ──► active (or scheduled if startDate is future)
                │
                ├──► rejected
                └──► changes_required ──► pending (after business edits)

active ──► paused ──► active | completed
active/scheduled ──► completed | cancelled
pending/rejected/changes_required ──► cancelled
```

Rules:

- Creation sets `status=pending`, `submittedAt=now`.
- Only `pending`, `changes_required` and `rejected` campaigns can be edited.
  Editing a `rejected`/`changes_required` campaign moves it back to `pending`.
- Admin decisions:
  - **Approve** → `active` (or `scheduled` if `startDate > now`) and place
    according to `placement`.
  - **Reject** → `rejected` + notes.
  - **Request changes** → `changes_required` + notes.
- Admins can pause/resume/complete/cancel after activation.
- Pausing a High Street campaign pauses its `RotatorItem`.
- Expiring/completing a campaign removes/pauses its rotator item.

---

## 4. Flows

### 4.1 Create campaign (business dashboard)

`Campaigns → + New campaign` opens a single form/wizard.

**Step 1 — Type**

- Product
- Service
- Coupon
- Offer

**Step 2 — Placement**

- High Street (enabled only if `business.highStreetId` exists)
- Independent (enabled only if the business has at least one eligible past
  campaign, unless creating an empty collection draft)
- Groups — disabled with “Coming soon”

**Step 3 — Content**

Product/Service:

- select product/service from catalog;
- prefill title, description, image, price, link;
- allow overrides: title, description, banner, CTA label, destination URL;
- start/end dates.

Coupon/Offer:

- title, short description, banner;
- offer details: offer type, price/original price, terms, validity notes;
- optional coupon code (coupon only) with copy button;
- steps: `Step 1 title + body`, `+ Add step`, reorder, remove;
- CTA label + external URL;
- start/end dates.

Independent:

- collection name and description;
- select past active campaigns (same business, not collections);
- reorder them;
- start/end dates.

**Step 4 — Review**

- show the customer-facing preview;
- create → `pending` immediately.

No separate “save draft”. If the business leaves mid-way, the UI can keep
client-side state; the API only creates a campaign on submit.

### 4.2 Campaign list

Columns/cards:

- name, type badge, placement badge, status;
- dates;
- performance (impressions, views, clicks);
- actions: Edit (pending/changes_required/rejected), Preview, View public link
  (independent only), Copy QR (independent only), Cancel.
- Rejected/changes-required show admin notes.

### 4.3 Admin approval

Admin queue shows all `pending` campaigns with the exact preview the business
saw, plus placement.

Approve High Street:

1. Validate business active, subscription active, plan not expired.
2. Validate `business.highStreetId` and an `active` `HIGH_STREET` rotator exist.
3. Validate content (URL, product/service ownership).
4. In a transaction:
   - set campaign `status=active|scheduled`, `approvedAt`, `approvedById`;
   - upsert `RotatorItem` in the High Street rotator at the end of the queue,
     `status=included`;
   - invalidate rotator cache.
5. Notify the business with a link to `/dashboard/campaigns`.

Approve Independent:

1. Validate all collection children are active and belong to the business.
2. Set campaign `status=active|scheduled`, review fields.
3. Create managed `QRCode` (`destinationType=INDEPENDENT_CAMPAIGN`).
4. Invalidate cache and notify.

Reject / request changes: persist notes, notify business.

### 4.4 Public High Street rotator

- `/h/:slug` keeps the existing sequential rotator.
- Items are loaded from `RotatorItem → Campaign`.
- Campaign content includes:
  - title, description, image, CTA label, destination URL;
  - `externalCouponCode`;
  - instruction steps.
- The rotator card/detail shows coupon code and steps before the customer
  leaves to the external URL.
- `CAMPAIGN_VIEW` / `CLICK` tracking uses `campaignId`.

### 4.5 Public independent collection

- New route `/i/:slug`.
- Shows collection name/description and an ordered list/grid of child campaign
  cards.
- Each card: banner, title, description, CTA, optional coupon code.
- Card opens `/campaign/:slug` for full detail, steps and final external CTA.
- Add public endpoint `GET /campaigns/:slug` for the detail page (replaces
  `/offers/:id`).
- Only active/scheduled children inside their date window are returned.
- Track `CAMPAIGN_VIEW` and `CLICK` per campaign.

### 4.6 QR

- High Street QR → `/h/:slug` (existing).
- Independent QR → `/i/:slug`.
- Group QR stays disabled with the group flow.
- Remove offer/brand QR destinations from admin UI and DTOs.

---

## 5. Backend work

### 5.1 Models to delete

- `PromotionalItem`
- `PromotionalOffer`
- `Coupon`
- `CouponRedemption`
- `SavedOffer`
- `Brand`
- `CampaignRequest`
- `CampaignRequestItem`
- `CampaignParticipant` (promotion-based group participation; groups are being
  redesigned)
- Any enums/types only used by the above.

> `Group` and `GroupMembership` remain so the “coming soon” group directory can
> exist later. Group campaign code is removed until redesigned.

### 5.2 Models to change

| Model | Change |
| --- | --- |
| `Campaign` | content fields, placement, status, product/service links, offer fields, steps, collection |
| `RotatorItem` | `promotionalItemId` → `campaignId` (required), drop `brandId` |
| `Rotator` | drop `brandId`, `campaignId`; keep High Street/Group types |
| `QRCode` | drop `promotionalItemId`, `brandId`; destination types reduced |
| `TrackingEvent` | drop `promotionalItemId`, `brandId`; campaign-centric events |
| `Lead`, `Conversion` | drop `promotionalItemId`; keep `campaignId` |
| `BusinessProduct`, `BusinessService` | add inverse `campaigns` relations |
| `CustomerProfile` | remove saved offers/coupons relations |

### 5.3 Business endpoints

Keep cart/product/service endpoints.

Replace old campaign request endpoints with:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/businesses/me/campaigns` | list campaigns + performance |
| `POST` | `/businesses/me/campaigns` | create campaign (`pending`) |
| `PATCH` | `/businesses/me/campaigns/:id` | edit editable campaign |
| `POST` | `/businesses/me/campaigns/:id/cancel` | cancel |
| `GET` | `/businesses/me/campaigns/:id/preview` | public preview |
| `GET` | `/businesses/me/campaigns/eligible-for-collection` | past active campaigns |
| `GET` | `/businesses/me/campaigns/:id/qr` | independent QR/link (read-only) |

Request shape:

```ts
{
  name: string
  contentType: 'PRODUCT' | 'SERVICE' | 'COUPON' | 'OFFER' | 'COLLECTION'
  placement: 'HIGH_STREET' | 'INDEPENDENT' | 'GROUP'
  productId?: string
  serviceId?: string
  title?: string
  description?: string
  imageUrl?: string
  ctaLabel: string
  destinationUrl?: string
  externalCouponCode?: string
  offer?: {
    offerType?: string
    price?: number
    originalPrice?: number
    terms?: string
    validityNotes?: string
  }
  instructions?: Array<{ title: string; body: string }>
  includedCampaignIds?: string[]
  startDate?: string
  endDate?: string
}
```

Validation:

- Product requires owned `productId`; Service requires owned `serviceId`.
- Coupon code only for `COUPON`; trim/uppercase.
- Coupon/Offer requires external URL.
- High Street requires `business.highStreetId`.
- Independent requires >= 1 valid child campaign (unless saving an incomplete
  collection is explicitly supported; default: require).
- Group placement returns `400` and a “coming soon” message.
- Start < end.
- Campaign name/title required.

Remove endpoints:

- `/businesses/me/promotions*`
- `/businesses/me/campaign-requests*`
- `/businesses/me/groups/:groupId/nominations*`
- `/businesses/me/participation`
- `/businesses/me/groups` (if group visibility is removed; or keep read-only for
  coming-soon marketing)

### 5.4 Admin endpoints

Add/keep:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/admin/campaigns?status=pending` | review queue |
| `POST` | `/admin/campaigns/:id/approve` | approve + place |
| `POST` | `/admin/campaigns/:id/reject` | reject with notes |
| `POST` | `/admin/campaigns/:id/request-changes` | request changes |
| `POST` | `/admin/campaigns/:id/pause` | pause campaign + rotator item |
| `POST` | `/admin/campaigns/:id/resume` | resume |
| `POST` | `/admin/campaigns/:id/complete` | complete |
| `POST` | `/admin/campaigns/:id/cancel` | cancel |
| `GET` | `/admin/campaigns/:id/eligible-content` | remove/replace with campaign detail |
| `GET` | `/admin/high-streets/:id/eligible-campaigns` | campaigns available for rotator |

Remove:

- `/admin/promotions*`
- `/admin/brands*`
- `/admin/campaign-requests*`
- brand filters/group-by in analytics
- promotion/brand QR destination options

### 5.5 Services

- Delete `brands.service.ts`.
- Delete promotion methods in `BusinessService`.
- Delete promotion/approval methods in `AdminCoreService`.
- Delete `customer-coupons.service.ts` and its spec.
- Rewrite `CampaignsService` around campaign content and placement:
  - create/update/edit rules;
  - submit is implicit at create;
  - approve/reject/changes;
  - high street placement;
  - independent collection publication + QR;
  - pause/resume/complete/cancel with rotator sync;
  - business list/preview.
- Rewrite `PublicOffersService` as `PublicCampaignsService`:
  - `getBySlug(slug)`;
  - `getCollection(slug)`;
  - eligibility checks.
- Rewrite rotator loading:
  - `RotatorItem → Campaign`;
  - include steps;
  - public item payload uses campaign fields.
- Rewrite tracking attribution:
  - campaign-only.
- Rewrite QR target resolution:
  - High Street, Group (disabled), Independent Campaign.

---

## 6. Frontend work

### 6.1 Delete pages/components

Dashboard:

- `pages/dashboard/PromotionsPage.tsx`
- `pages/dashboard/ParticipationPage.tsx`
- Participation nav/route/tab

Admin:

- `pages/admin/AdminBrandsPage.tsx`
- `pages/admin/CampaignRequestsPage.tsx`
- `pages/admin/ApprovalsPage.tsx` promotion tabs/actions (rework, don't delete
  the page)
- `pages/admin/AdminPromoControl.tsx` is **not** removed — it is the homepage
  marketing banner.

Public/customer:

- `pages/OfferDetailPage.tsx` → replace with `CampaignDetailPage.tsx`
- `pages/ClaimPage.tsx`
- `pages/RedeemPage.tsx`
- `pages/ConfirmationPage.tsx`
- `pages/customer/CustomerSavedOffersPage.tsx`
- `pages/customer/CustomerCouponsPage.tsx`
- `pages/customer/CustomerRedemptionsPage.tsx`
- `components/SaveOfferButton.tsx`
- `components/CustomerOfferCard.tsx`
- `components/OfferCard.tsx` → replace with `CampaignCard.tsx`
- `components/CTAButton.tsx` → adapt to campaign or fold into card
- `constants/fallbackOffer.ts` → campaign fallback

### 6.2 Routes

Remove:

- `/dashboard/offers`
- `/dashboard/participation`
- `/offer/:promotionalItemId`
- `/claim/:offerId`
- `/redeem/:offerId`
- `/confirmed/:offerId`
- `/b/:slug`
- `/admin/brands`
- `/admin/campaign-requests`
- `/account/saved`
- `/account/coupons`
- `/account/redemptions`
- `/account/discover` (hide until campaign discovery exists)

Add:

- `/i/:slug` — independent collection
- `/campaign/:slug` — campaign detail with steps/coupon code

Keep:

- `/h/:slug`
- `/g/:slug` (return “coming soon” while groups are disabled)
- `/admin/campaigns`
- `/admin/groups` (directory management only)

### 6.3 New components

- `components/campaigns/CampaignWizard.tsx`
- `components/campaigns/CampaignTypeStep.tsx`
- `components/campaigns/CampaignPlacementStep.tsx`
- `components/campaigns/ProductServiceContentStep.tsx`
- `components/campaigns/ExternalOfferContentStep.tsx`
- `components/campaigns/InstructionStepsEditor.tsx`
- `components/campaigns/CouponCodeField.tsx`
- `components/campaigns/CollectionSelector.tsx`
- `components/campaigns/CampaignPreview.tsx`
- `components/InstructionSteps.tsx` (public renderer)
- `components/CampaignCard.tsx`
- `pages/IndependentCampaignPage.tsx`
- `pages/CampaignDetailPage.tsx`

### 6.4 Rewrite

- `pages/dashboard/CampaignsPage.tsx` — list + wizard.
- `pages/dashboard/DashboardHome.tsx` — campaign stats and create CTA.
- `pages/dashboard/ProductsServicesPage.tsx` — copy: “building blocks for your
  campaigns”.
- `components/DashboardLayout.tsx` — remove Promotions/Participations nav.
- `components/AdminLayout.tsx` — remove Brands/Campaign Requests nav.
- `pages/admin/AdminCampaignsPage.tsx` — approval queue, placement preview,
  approve/reject/changes.
- `pages/admin/ApprovalsPage.tsx` — campaign approvals + product/service
  approvals only.
- `pages/admin/AdminBusinessDetailPage.tsx` — campaigns section instead of
  promotions.
- `pages/admin/BusinessesPage.tsx` — campaign counts.
- `pages/admin/RotatorManager.tsx` — rotator items are campaigns; labels,
  add-campaign and remove-campaign flows.
- `pages/admin/AdminQrCodesPage.tsx` — destination list reduced; independent
  campaign target.
- `pages/admin/AuditLogPage.tsx` / `BusinessAuditPage.tsx` — entity filter
  `Campaign`.
- `pages/StorefrontPage.tsx` — campaign payload, coupon code, steps.
- `api/core.ts` — remove promotions/brands/campaignRequests; add campaign APIs.
- `api/storefront.ts` — campaign types and collection fetch.
- `api/customer.ts` — remove saved offers/coupons/redemptions.
- `types/index.ts` — remove brand/promotion/coupon/saved types; add campaign
  fields, steps, collection.

---

## 7. Database migration strategy

This is a destructive change. Choose one path after checking whether the
database has real production data.

### Option A — pre-launch / rebuild environment (recommended if no live data)

1. Create a new migration that drops removed tables/columns and creates the new
   `Campaign` shape, `CampaignInstructionStep`, `CampaignCollectionItem`.
2. Reset the dev/staging database.
3. Re-seed with products/services, High Street campaigns, an independent
   collection and a High Street rotator.
4. Run the full test suite.

### Option B — live data

1. Export/backup the database.
2. Add the new campaign content columns.
3. Backfill business campaigns:
   - For each High Street `RotatorItem`, find its `PromotionalItem` and either:
     - attach it to an existing business campaign, or
     - create a `Campaign` from the item and set placement `HIGH_STREET`.
   - Copy title/description/image/CTA/offer/coupon into the campaign.
4. Backfill group/brand/offer data into an archive export, then drop it.
5. Migrate `TrackingEvent.promotionalItemId` history to `campaignId` where
   possible; keep the old column temporarily if analytics history must be
   preserved, then drop later.
6. Drop removed tables/columns in a second migration after verification.
7. Run analytics and storefront regression before removing the old columns.

Important: do not combine “add new model” and “drop old tables” in one
production migration. Use two migrations with a verification window.

---

## 8. Implementation phases

### Phase 0 — Freeze and inventory (~0.5 day)

- Stop new work on promotions/brands.
- Take a DB backup.
- Confirm production vs pre-launch migration path.
- List any remaining references with a repo-wide search for:
  `PromotionalItem`, `promotionalItem`, `PromotionalOffer`, `Coupon`,
  `CouponRedemption`, `SavedOffer`, `Brand`, `brandId`, `BRAND_CAMPAIGN`,
  `OFFER_VIEW`, `/offer/`, `/dashboard/offers`, `/admin/brands`.

### Phase 1 — Schema rewrite (~1 day)

- Rewrite `Campaign` as the content record.
- Add instruction steps and collection items.
- Simplify `RotatorItem`, `Rotator`, `QRCode`, `TrackingEvent`, `Lead`,
  `Conversion`.
- Remove promotion/brand/request/coupon models and `brandId` columns.
- Update `domain.constants.ts` (campaign statuses, placement, content types,
  QR destinations, remove brand/request/promotion constants).
- Generate Prisma client and fix compile errors.
- Acceptance: `prisma validate`, `prisma generate`, backend build.

### Phase 2 — Campaign creation and editing (~2–3 days)

- Campaign create/edit/cancel/preview service.
- Product/service selection and ownership validation.
- Coupon/offer content and step sync.
- Independent collection selection/order validation.
- Business list and eligible-for-collection endpoints.
- Remove old business promotion/request/participation endpoints.
- Acceptance: API tests for all four types + collection; creation status is
  `pending`.

### Phase 3 — Approval and placement (~2 days)

- Admin approve/reject/request-changes.
- High Street validation + rotator upsert + cache invalidation.
- Independent collection publish + managed QR.
- Pause/resume/complete/cancel sync with `RotatorItem`.
- Remove old admin promotion/request/approval code.
- Acceptance: approve High Street → appears in `/h/:slug`; approve Independent
  → `/i/:slug` + QR; reject/changes → editable.

### Phase 4 — Public experiences (~2 days)

- Rewrite rotator loading to `RotatorItem → Campaign`.
- Campaign payload includes coupon code + steps.
- `/i/:slug` collection page and API.
- `/campaign/:slug` detail page.
- Remove `/offer`, `/claim`, `/redeem`, `/confirmed`, `/b/:slug`.
- QR resolver for independent campaign.
- Acceptance: coupon code copy, steps render, collection filters inactive
  children, high street rotator still sequential.

### Phase 5 — Dashboard rewrite (~3 days)

- Campaign wizard + list.
- Remove Promotions and Participation pages/routes/nav.
- Remove saved offers/coupons/redemptions from customer account.
- Update dashboard home, products/services copy, types and API client.
- Acceptance: full create → pending → approve → active flow from the UI; no
  promotion/brand routes remain.

### Phase 6 — Admin cleanup (~2 days)

- Campaign approval queue.
- Remove Brands and Campaign Requests pages/nav.
- Update business detail, rotator manager, QR admin, audit filters.
- Update admin dashboard stats.
- Acceptance: admin can approve/reject campaigns and see placements; no
  promotion/brand screens.

### Phase 7 — Data, seed, tests, docs (~2 days)

- Rewrite seed fixtures.
- Delete obsolete tests/specs; add campaign approval/placement tests.
- Regression: storefront, QR, tracking, analytics, customer account (minus
  removed features), billing, support.
- Migration dry run.
- Update docs and runbooks.
- Acceptance: build/lint/tests/UAT pass; repo-wide search shows no promotions or
  brands references outside this plan/archive.

---

## 9. Testing checklist

Backend:

- Create each campaign type → `pending`.
- Product/service ownership validation.
- Coupon code optional and only on coupons.
- Steps order normalisation.
- High Street approval creates exactly one rotator item and is idempotent.
- High Street approval fails if no high street/rotator/subscription.
- Independent approval requires active children and creates one QR.
- Collection cannot include another business's campaign, a pending campaign or
  another collection.
- Reject/changes → edit → pending.
- Pause/complete syncs rotator item status.
- Rotator returns campaign content + steps.
- QR High Street and Independent resolution.
- Removed endpoints return 404.
- Tracking writes campaign-only events.
- Brand/promotion tables are gone.

Frontend:

- Campaign wizard for all types.
- Placement options and disabled group copy.
- Independent selection/order.
- Preview matches public detail.
- Coupon copy-to-clipboard.
- Steps add/edit/remove/reorder.
- No dead links to `/dashboard/offers`, `/admin/brands`,
  `/admin/campaign-requests`, `/account/saved`, `/account/coupons`.
- Mobile layout for steps and collection.

Admin:

- Pending queue.
- Approve/reject/changes with notes.
- High Street rotator shows approved campaign.
- Independent QR appears for the business.
- Pause/resume/complete works.

---

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| Large destructive schema change | Two-step migration; backup; dry run |
| Existing production content loss | Archive export before dropping promotion/brand tables |
| Rotator rewrite regression | Port existing rotator tests to campaigns; run load test |
| Customer account features lose saved/coupon data | Archive/export; remove UI with clear release notes |
| Group flow left half-broken | Keep `Group`/`GroupMembership`, remove campaign/nomination code, show “coming soon” |
| Analytics history references old IDs | Temporarily retain old columns or migrate events |
| Brands used elsewhere unexpectedly | Repo-wide search plus compile errors after model removal |
| Independent collection shows stale children | Revalidate on read and filter by status/dates |

---

## 11. Final removal checklist

### Delete from backend

- `apps/backend/src/admin/core` promotion methods/routes
- `apps/backend/src/campaigns/brands.service.ts`
- `apps/backend/src/campaigns` brand/group campaign/nomination code
- `apps/backend/src/customer/customer-coupons.service.ts` + spec
- `apps/backend/src/storefront/public-offers.controller.ts`
- `apps/backend/src/storefront/public-offers.service.ts` → replace
- `apps/backend/src/storefront/rotator` brand/business campaign controllers
- `apps/backend/src/admin/...` brand references
- Prisma models: `PromotionalItem`, `PromotionalOffer`, `Coupon`,
  `CouponRedemption`, `SavedOffer`, `Brand`, `CampaignRequest`,
  `CampaignRequestItem`, `CampaignParticipant`

### Delete from frontend

- `PromotionsPage.tsx`
- `ParticipationPage.tsx`
- `AdminBrandsPage.tsx`
- `CampaignRequestsPage.tsx`
- `OfferDetailPage.tsx`, `ClaimPage.tsx`, `RedeemPage.tsx`,
  `ConfirmationPage.tsx`
- `CustomerSavedOffersPage.tsx`, `CustomerCouponsPage.tsx`,
  `CustomerRedemptionsPage.tsx`
- `SaveOfferButton.tsx`, `CustomerOfferCard.tsx`, `OfferCard.tsx`
- all promotion/brand routes, nav items, API methods and types

### Keep

- Products and services (catalog + approvals)
- Campaigns (new model)
- High Street rotators
- QR and tracking (campaign-based)
- Customer account core (login/profile/follows/notifications/privacy/settings)
- Group directory (`Group`/`GroupMembership`) for coming soon
- Homepage `PromoBanner` / `/admin/promo` (marketing banner, unrelated)

---

## 12. Confirmed decisions

1. Promotions are removed entirely from frontend and backend.
2. Participation is removed.
3. Campaign creation status is `pending`; admin approval makes it `active`.
4. High Street approval auto-adds to the High Street rotator.
5. Independent approval publishes an independent campaign collection.
6. Brands and brand content are removed entirely.
7. Products and services connect directly to campaigns, not promotions.
