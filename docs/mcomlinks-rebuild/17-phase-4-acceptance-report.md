# Phase 4 Acceptance Report — QR Codes and Analytics

- **Date:** 2026-12-03
- **Environment:** local PostgreSQL `mcom_links` on `127.0.0.1:5432`
- **Backend:** `http://localhost:6007`
- **Frontend:** `http://localhost:6004`
- **Branch:** `feat/phase-4-qr-analytics`
- **Seed:** clean demo fixture after the acceptance pass

## Result

**Phase 4 implementation checks passed** across schema, resolver, tracking,
analytics, permissions, privacy, builds and browser surfaces.

**P4-32** — product-owner sign-off on the analytics metric definitions — was
**approved 2026-12-03**. The definitions are recorded in
[`16-phase-4-implementation.md`](./16-phase-4-implementation.md) and
[`15-phase-4-implementation-plan.md`](./15-phase-4-implementation-plan.md) §9.2.

---

## 1. Build and migration checks

| Check | Result | Evidence |
|---|---|---|
| Backend build | PASS | `pnpm --filter backend build` |
| Frontend build | PASS | `pnpm --filter mcom_link build` |
| Tests | PASS | 12 suites / 65 tests |
| `phase4-migration.sql` first run | PASS | Tables, indexes and constraints created |
| `phase4-migration.sql` second run | PASS | Idempotent; only expected existence notices |
| `prisma migrate diff` | PASS | **“This is an empty migration.”** |
| `db:backfill-phase4` first run | PASS | QR contexts ensured and Activity rows imported |
| `db:backfill-phase4` second run | PASS | 0 duplicate Activity imports |
| `db:prune-tracking` dry-run | PASS | 0 rows older than 24 months |

---

## 2. QR resolver checks

Final seed QR codes:

| Arrangement | Source key | Public code | Expected destination |
|---|---|---|---|
| Peckham High Street | `high-street:loc-peckham-01` | `JA5NXMTQE0FZ` | `/h/peckham-high-street` |
| Peckham Independents | `group:f5e3a172-df56-4680-a513-99ae362839e5` | `CWEH8H3425QJ` | `/g/peckham-independents` |
| Bella’s Spring Weekend | `business-campaign:0a2be1b4-6501-4c94-be13-90c4a6421a80` | `W53RPYJA594T` | `/c/bellas-spring-weekend` |
| 247GBS Shop Local | `brand:794c1ce3-4863-4085-9a25-1bc860e276de` | `A6JG1V246M1R` | `/b/247gbs` |
| Demo Mall | `high-street:demo-mall` | `7JN8J8H83HX4` | `/h/demo-mall-central` |

Checks:

| Check | Result | Evidence |
|---|---|---|
| High Street QR resolves | PASS | `destination.type=HIGH_STREET`, path `/h/peckham-high-street` |
| Group QR resolves | PASS | `destination.type=GROUP`, path `/g/peckham-independents` |
| Business campaign QR resolves | PASS | `destination.type=BUSINESS_CAMPAIGN`, path `/c/bellas-spring-weekend` |
| Brand campaign QR resolves | PASS | `destination.type=BRAND_CAMPAIGN`, path `/b/247gbs` |
| Offer QR resolves | PASS | Created and resolved to `/offer/:id` during the pass |
| Unknown code fallback | PASS | `fallback.type=invalid`, no destination leaked |
| Paused code fallback | PASS | Created, activated and paused a test code; `fallback.type=paused` |
| Retired code fallback | PASS | Retired the same code; `fallback.type=retired` |
| QR scan is recorded | PASS | `QRCode.scanCount` and `TrackingEvent(QR_SCAN)` incremented |
| Printed code survives destination change | PASS | Version 1 superseded, version 2 active, same `publicCode` |
| Destination change audit | PASS | `QR_DESTINATION_CHANGE` with before/after and reason |
| Artwork SVG | PASS | `200 image/svg+xml` |
| Artwork PNG | PASS | `200 image/png` |
| No external QR dependency | PASS | `api.qrserver.com` removed from app source |
| No open redirect | PASS | Resolver accepts no client destination URL; internal target only |

---

## 3. Tracking, consent and privacy checks

| Check | Result | Evidence |
|---|---|---|
| Canonical event creation | PASS | Click and offer-view events returned tracking IDs |
| Canonical + Activity dual write | PASS | Click produced a `TrackingEvent` and legacy `Activity` row |
| Legacy event mapping | PASS | `QUICK_CLAIM → LEAD`, `REDIRECT → CLICK`, `VIEW → OFFER_VIEW` |
| Consent denied | PASS | `POST /public/leads` returned `400` |
| Consenting lead | PASS | Lead row created with `consentState=granted` |
| Confirmed conversion | PASS | Seed and admin conversion flows create `Conversion` rows |
| PII excluded from tracking metadata | PASS | Unit test; email/phone stripped |
| Signed attribution | PASS | Valid token round-trips; tampered/expired tokens rejected |
| Session attribution | PASS | Storefront and resolver share `sessionId`; URL is cleaned after resolution |
| Offer view deduplication | PASS | Storefront records one view per session/item |
| Claim URL privacy | PASS | Contact details move through navigation state, not tracking URLs |

---

## 4. Analytics checks

Admin overview after the seed/acceptance activity:

```json
{
  "scans": 44,
  "impressions": 1602,
  "clicks": 18,
  "leads": 1,
  "conversions": 1,
  "uniqueSessions": 51
}
```

| Check | Result | Evidence |
|---|---|---|
| Admin overview | PASS | Scans, impressions, views, clicks, unique sessions, leads, redemptions, sales |
| Daily time series | PASS | Buckets returned for the selected range |
| Breakdown by QR | PASS | QR rows include scans, clicks, leads and conversions |
| Breakdown by item/rotator/context | PASS | Dimension selector and API return attributed rows |
| Date filters | PASS | Date-only `to` is inclusive to 23:59:59.999 UTC |
| CSV export | PASS | `200 text/csv`; formula escaping applied |
| Business overview | PASS | Business-scoped impressions/views/clicks/leads/sales |
| Business QR list | PASS | Bella sees High Street, group and business campaign codes only |
| Business isolation | PASS | Scope derived from authenticated user; no cross-business data |
| Advanced entitlement | PASS | Standard plan receives `403` on trend/breakdown/export; UI shows upgrade panel without unhandled errors |
| Impressions not unique people | PASS | UI copy + separate `uniqueSessions` metric + unit test |
| Confirmed sales only | PASS | `Conversion.status=confirmed` used for sales count/value |
| Lead status update | PASS | Admin API and audit path implemented |
| Conversion creation/reversal | PASS | Manual creation and reversal implemented/audited |

---

## 5. Browser checks

| Surface | Result | Notes |
|---|---|---|
| `/admin/qr-codes` | PASS | List, create modal, target selectors, detail, artwork, test, lifecycle, destination change |
| `/admin/analytics` | PASS | KPI cards, trend, breakdown, leads/conversions tabs, CSV button |
| `/dashboard/qr-codes` | PASS | Three visible codes for Bella with artwork and stats |
| `/dashboard/analytics` | PASS | KPI cards render; advanced panel gated for Standard plan |
| `/q/:code` | PASS | Resolved High Street QR and landed on `/h/peckham-high-street` |
| `/h/:slug` via QR | PASS | Storefront rendered and `sid`/`a` were cleaned from the URL |
| `/offer/:id` | PASS | Public offer detail rendered |
| `/admin/rotators` QR action | PASS | Uses managed QR artwork/workspace fallback |
| Console | PASS | No unexpected console errors; expected entitlement `403`s no longer fire from the business analytics page |

---

## 6. Final demo state

| Arrangement | Public route | Status | Eligible items |
|---|---|---|---|
| Peckham High Street | `/h/peckham-high-street` | active | 2 |
| Peckham Independents | `/g/peckham-independents` | active | 2 |
| Bella’s Spring Weekend | `/c/bellas-spring-weekend` | active | 1 |
| 247GBS Shop Local | `/b/247gbs` | active | 1 |

Seed totals after reset:

- 5 active QR codes;
- 2,537 `TrackingEvent` rows (including imported legacy Activity);
- 1 demo lead;
- 1 confirmed conversion.

---

## 7. Sign-off

| Item | Status |
|---|---|
| Phase 4 implementation | ✅ Complete 2026-12-03 |
| P4-32 analytics metric definitions | ✅ Approved 2026-12-03 |

The metric definitions are:

- **Impressions:** `IMPRESSION` events; deliveries, not unique people.
- **Unique sessions:** distinct `sessionId` / known customer in range.
- **QR scans:** `QR_SCAN` events.
- **Offer views:** `OFFER_VIEW` events.
- **Clicks:** `CLICK` events.
- **Leads:** consenting `Lead` records / `LEAD` events.
- **Redemptions:** `REDEMPTION` events.
- **Confirmed sales:** `Conversion` rows with `status=confirmed`.
- **Rate denominators:** explicitly clicks, impressions, leads or sessions;
  never mixed.

---

## 8. Open items

- Optional signed partner conversion webhook remains behind
  `FEATURE_CONVERSION_WEBHOOK=false`.
- Shared rate-limit store and multi-instance cache invalidation remain Phase 6.
- Customer IDs on `TrackingEvent` remain reserved for Phase 5.
- Scheduled future destination changes are not included.
