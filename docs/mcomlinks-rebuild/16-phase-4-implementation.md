# Phase 4 — QR Codes and Analytics Implementation Record

- **Status:** ✅ Complete — 2026-12-03, including product-owner sign-off on metric definitions
- **Plan:** [`15-phase-4-implementation-plan.md`](./15-phase-4-implementation-plan.md)
- **Acceptance:** [`17-phase-4-acceptance-report.md`](./17-phase-4-acceptance-report.md)
- **Scope:** Phase 4 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)

This record covers managed QR codes, destination versioning, canonical tracking,
leads, conversions, business/admin reporting and the public `/q` resolver.

---

## 1. What was delivered

- `QRCode` with a stable crypto-random public code and lifecycle.
- Versioned `DynamicLink` destinations so a printed code keeps working after a
  destination change.
- `TrackingEvent` as the canonical append-only event store.
- `Lead` and `Conversion` records with consent-aware PII handling.
- `TrackingService` as the single write path for canonical events and the
  legacy `Activity` projection.
- Public `/q/:publicCode` resolver with scan recording, signed attribution and
  safe fallbacks.
- Public artwork endpoints generated locally with the `qrcode` package.
- Admin QR management: list, create, change destination, activate, pause,
  resume, retire, test, history, audit and stats.
- Business QR visibility and download/copy access.
- Admin and business analytics APIs with date/context filters, breakdowns,
  leads, conversions and CSV export.
- Storefront click/view attribution and consenting claim capture.
- Public offer detail page for `OFFER` QR destinations.
- Seed fixtures for five QR contexts and demo analytics.
- Idempotent `phase4-migration.sql` and `db:backfill-phase4`.
- Retention script `db:prune-tracking` (dry-run by default).

---

## 2. Schema

Additive, idempotent migration:
`apps/backend/prisma/phase4-migration.sql`.

| Model / change | Purpose |
|---|---|
| `QRCode` | Stable printed identity, target snapshot, lifecycle and scan counters |
| `DynamicLink` | Immutable destination versions per QR code |
| `TrackingEvent` | Canonical append-only interaction event |
| `Lead` | Consent-aware customer enquiry/claim |
| `Conversion` | Confirmed sale/booking with source and value |
| `Activity.qrCodeId`, `dynamicLinkId`, `destinationUrl` | Legacy report compatibility |
| New `Activity` indexes | QR, dynamic-link and session reporting |

Database constraints enforce:

- valid QR status and destination types;
- exactly one target column for each destination type;
- valid `TrackingEvent` event types and consent states;
- valid lead status/source and conversion status/source;
- non-negative QR scan counts and conversion values.

Migration validation:

- `phase4-migration.sql` ran twice successfully.
- `prisma migrate diff` returned **“This is an empty migration.”**

---

## 3. Tracking and attribution

`apps/backend/src/tracking/tracking.service.ts` now owns:

- canonical `TrackingEvent` writes;
- legacy `Activity` projection;
- session/attribution context;
- PII stripping from tracking metadata;
- consenting lead creation.

Canonical events:

`QR_SCAN`, `IMPRESSION`, `OFFER_VIEW`, `CLICK`, `LEAD`, `REDEMPTION`,
`CONVERSION`, `CALL_CLICK`, `DIRECTIONS`, `SAVE`, `ENGAGEMENT`.

Legacy public endpoints continue to work and are mapped into canonical events.
The rotator calls `TrackingService` inside its existing selection transaction,
so impressions, `Activity`, pointer state and delivery counters remain atomic.

Signed attribution:

- `src/common/signed-attribution.ts` signs/verifies HMAC tokens.
- Resolver returns a 24-hour token containing QR, destination version and
  session IDs.
- The SPA stores the token and session in `sessionStorage`.
- Invalid or expired tokens are ignored; the event is still recorded without QR
  attribution.
- Tracking metadata strips `email`, `phone`, `name` and address fields.

In addition:

- claim capture now uses `POST /public/leads` with explicit consent;
- redemption uses `POST /public/redemptions`;
- CTA clicks use `POST /public/tracking/events`;
- offer views are recorded once per session/item by the storefront;
- `ClaimPage` no longer puts contact details in tracking URLs.

---

## 4. QR resolver and admin management

### Public

| Route | Purpose |
|---|---|
| `GET /public/q/:publicCode/resolve` | Validate, record `QR_SCAN`, return destination or fallback |
| `GET /public/q/:publicCode/artwork.svg` | QR artwork |
| `GET /public/q/:publicCode/artwork.png` | QR artwork |

Resolver behaviour:

- unknown code → branded fallback, no event;
- draft/paused/retired code → recorded scan with reason and fallback;
- inactive/missing target → recorded scan with reason and fallback;
- active target → destination path plus signed attribution;
- `publicCode` never changes;
- no client-supplied destination URL is accepted.

### Admin

| Route | Purpose |
|---|---|
| `GET /admin/qr-codes` | Filtered list with scan counters |
| `POST /admin/qr-codes` | Create draft QR and version 1 destination |
| `GET /admin/qr-codes/:id` | Detail |
| `PATCH /admin/qr-codes/:id` | Label and explicit business assignment |
| `POST /admin/qr-codes/:id/destination` | New destination version + audit |
| `POST /admin/qr-codes/:id/activate` | Activate |
| `POST /admin/qr-codes/:id/pause` | Pause |
| `POST /admin/qr-codes/:id/resume` | Resume |
| `POST /admin/qr-codes/:id/retire` | Retire |
| `POST /admin/qr-codes/:id/test` | Validate without a production scan |
| `GET /admin/qr-codes/:id/history` | Destination versions and audit rows |
| `GET /admin/qr-codes/:id/stats` | Scans/scans/views/clicks/leads/sales |

### Business

| Route | Purpose |
|---|---|
| `GET /dashboard/qr-codes` | Visible QR codes |
| `GET /dashboard/qr-codes/:id` | Visible QR detail |
| `GET /dashboard/qr-codes/:id/stats` | Own QR stats |

Business visibility is derived from High Street membership, active group
membership, owning campaigns or explicit assignment. Businesses cannot mutate
QR records.

---

## 5. Analytics

`src/analytics/reporting.service.ts` provides:

- overview metrics: QR scans, impressions, views, clicks, unique sessions,
  leads, redemptions, confirmed sales and confirmed value;
- daily/weekly series;
- breakdowns by item, rotator, business, High Street, group, campaign, brand
  and QR code;
- date and context filters;
- leads and conversions;
- CSV export with formula-injection protection.

Routes:

| Admin | Business |
|---|---|
| `GET /admin/analytics/overview` | `GET /dashboard/analytics/overview` |
| `GET /admin/analytics/timeseries` | `GET /dashboard/analytics/timeseries` |
| `GET /admin/analytics/breakdown` | `GET /dashboard/analytics/breakdown` |
| `GET /admin/analytics/export` | `GET /dashboard/analytics/export` |
| `GET /admin/analytics/leads` | `GET /dashboard/analytics/leads` |
| `PATCH /admin/analytics/leads/:id/status` | — |
| `GET/POST /admin/analytics/conversions` | `GET /dashboard/analytics/conversions` |
| `POST /admin/analytics/conversions/:id/reverse` | — |

Metric rules enforced in code and UI:

- impressions are deliveries, never unique people;
- unique sessions are distinct `sessionId` values;
- QR scans, impressions, views, clicks, leads, redemptions and confirmed sales
  are separate counters;
- confirmed sales only count `Conversion.status = confirmed`;
- date-only filters use inclusive UTC day boundaries;
- business requests are intersected with the authenticated business scope;
- advanced trend/breakdown/CSV access remains behind `advancedAnalytics`.

---

## 6. Frontend

New/updated pages:

- `/q/:publicCode` — resolver/fallback page.
- `/offer/:promotionalItemId` — public offer detail.
- `/admin/qr-codes` — list, create, detail, artwork, lifecycle, destination
  change, test and stats.
- `/admin/analytics` — KPI cards, trend, breakdown, leads, conversions, CSV.
- `/dashboard/qr-codes` — business QR list, artwork, copy and stats.
- `/dashboard/analytics` — rebuilt around the new metrics and entitlement
  gating.
- `/dashboard/participation` — links to the new QR workspace.
- `/admin/rotators` and `/admin/locations` — QR actions use managed QR artwork
  or the QR workspace; no `api.qrserver.com` dependency remains.
- `/admin` — Phase 4 workspace cards link to QR and analytics.
- Admin and business navigation include the new workspaces.

Storefront changes:

- `/q` stores attribution and cleans `sid`/`a` from the browser URL.
- `/h`, `/g`, `/c`, `/b` and `/r` send session and attribution context.
- Offer views, clicks, leads and redemptions use canonical endpoints.
- Claim details move through navigation state, not tracking URLs.
- `/r/:id` remains a working legacy alias and canonicalises to `/h/:slug`.

---

## 7. Seed and backfill

`prisma/phase4-backfill.ts` creates (idempotently):

- a QR for every active High Street;
- a QR for every active group;
- a QR for every active business campaign;
- a QR for every active brand campaign;
- imports legacy `Activity` rows into `TrackingEvent` with `legacyActivityId`.

Seed adds:

- five demo QR codes;
- QR scan, impression, view, click, call-click, lead and conversion events;
- one consented lead and one confirmed conversion;
- scan counters and last-scan timestamps.

The Phase 2/3 demo counts remain:

| Arrangement | Public route | Items |
|---|---|---|
| Peckham High Street | `/h/peckham-high-street` | 2 |
| Peckham Independents | `/g/peckham-independents` | 2 |
| Bella’s Spring Weekend | `/c/bellas-spring-weekend` | 1 |
| 247GBS Shop Local | `/b/247gbs` | 1 |

---

## 8. Verification performed

- Backend build: passed.
- Frontend build: passed.
- Tests: **12 suites / 65 tests passed**.
- `phase4-migration.sql` ran twice successfully.
- `prisma migrate diff`: empty migration.
- `db:backfill-phase4` ran twice; second run imported 0 duplicate rows.
- `db:prune-tracking` dry-run: 0 expired rows.
- Public resolver smoke:
  - High Street, group, business campaign and brand campaign QR all resolve to
    distinct paths;
  - offer QR resolves to `/offer/:id`;
  - invalid code returns a safe fallback;
  - paused and retired codes return safe fallbacks.
- Admin QR API smoke:
  - create, activate, test, change destination, history and audit;
  - destination version 2 was active and version 1 superseded;
  - `publicCode` was unchanged.
- Tracking/API smoke:
  - consent denied returns `400`;
  - consenting lead creation succeeds;
  - click and offer-view events record canonical rows;
  - CSV export returns `text/csv` with expected content.
- Browser checks:
  - admin QR list/detail/artwork/destination controls;
  - admin analytics overview, trend, breakdown and tabs;
  - business QR page and business analytics page;
  - public `/q` resolver lands on the correct storefront;
  - `/offer/:id` renders;
  - no unexpected console errors (expected 403s are handled by entitlement
    gating when advanced analytics is locked).

Evidence is recorded in [`17-phase-4-acceptance-report.md`](./17-phase-4-acceptance-report.md).

---

## 9. Known follow-ups

- The optional signed partner conversion webhook is reserved by the
  `FEATURE_CONVERSION_WEBHOOK` flag but is not enabled.
- Agent/Account Manager report filtering remains intentionally out of scope
  because those roles live in 247GBS Affiliates (D10).
- The resolver and tracking rate limits use the in-process Nest throttler store.
  A shared store remains Phase 6 hardening.
- Scheduled future destination changes are not included; changes are immediate
  and versioned.
- Customer IDs are modelled on `TrackingEvent` but remain unused until Phase 5.
- Multi-instance rotator cache invalidation remains Phase 6.
