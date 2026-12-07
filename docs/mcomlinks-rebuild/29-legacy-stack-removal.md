# Legacy Stack Removal and Gap Completion

- **Date:** 2026-12-04
- **Status:** Implemented
- **Scope:** Remove the first-generation Offer/Activity/RotatorConfig stack and complete the missing current-phase workflows.

## 1. Removed

### Domain models

- `Offer`
- `Activity`
- `RotatorConfig`
- `CmsSetting`
- `AdUnit`
- `PromotionalItem.legacyOfferId`
- `TrackingEvent.offerId` and `TrackingEvent.legacyActivityId`
- `Lead.offerId` and `Conversion.offerId`
- `Rotator.legacyConfigId`

`PromotionalItem` and `TrackingEvent` are now the only canonical content and
analytics records.

### Backend APIs and modules

- `GET /r/:locationId`, `/r/:locationId/pool`, `/r/:locationId/track/...`
- legacy `StorefrontService`
- `/dashboard/offers` (legacy offer CRUD)
- `/dashboard/analytics` (legacy Activity dashboard)
- `/admin/locations`
- `/admin/offers`
- `/admin/cms`
- `/admin/ads`

Public claim/redeem/detail now use `GET /offers/:id`, which returns a live
`PromotionalItem` projection.

Legacy printed `/r/:locationId` links no longer resolve. New artwork must be
generated from managed QR codes (`/q/:publicCode`). If a migration period is
needed later, add an explicit redirect at the CDN/web-server layer rather than
restoring the legacy API.

### Frontend screens and mocks

- `AdminOfferManager`
- `LocationManager`
- `AdminHomePageCMS`
- `AdApproval`
- legacy `OffersPage`
- mock API handler, mock offers, mock rotator engine/store, mock tracker,
  mock locations, mock ads and mock business/plan fixtures
- `VITE_USE_MOCK` behaviour

### Prisma operations scripts

- `backfill-offer-business.ts`
- `phase0-baseline.ts`
- legacy Activity import in `phase4-backfill.ts`

`phase2-backfill-rotators.ts` now works directly from `HighStreet` and
`PromotionalItem` only.

## 2. Completed gaps

- Admin can assign a business to a High Street from the business detail page.
- Admin dashboard now reports current network metrics (rotators, campaigns,
  requests, approvals, impressions, clicks, leads, conversions).
- Business dashboard now reports current promotional metrics and participation.
- Admin analytics exposes city, borough, High Street, business, group, campaign,
  brand, rotator and QR filters.
- Admin campaign settings allow objective, disclosure, dates and rotator
  strategy changes.
- Campaign participants can be paused, resumed or removed.
- QR management supports individual `OFFER` destinations.
- Business QR cards show their destination type.
- Group participation shows per-offer participant statuses.
- Customer group pages expose a follow action.
- Offer types and original/promotional pricing are stored and editable.
- Random-strategy impressions now create canonical `TrackingEvent` rows.
- QR attribution tokens are attached to rotator impressions.
- Editing live promotion content creates a draft revision; the live row remains
  visible until approval.
- Public offer detail/coupon endpoints reject draft, expired, suspended and
  unapproved content.
- Admin can archive promotions.

## 3. Deferred

Account Manager and Agent dashboards, assignments and task workflows remain
deferred under decision D10. The canonical product document still describes
that surface; it must either be implemented here or explicitly moved to the
247GBS Affiliates integration.

## 4. Migration

`20261204000000_remove_legacy_offer_activity_rotatorconfig`:

1. copies legacy `offerId` attribution to `promotionalItemId` where possible;
2. adds structured offer metadata and revision support;
3. drops the legacy tables and columns.
