# Phase 4 — QR Codes and Analytics Implementation Plan

- **Status:** ✅ Complete — 2026-12-03, including P4-32 sign-off (evidence in [`17-phase-4-acceptance-report.md`](./17-phase-4-acceptance-report.md))
- **Date:** 2026-12-03
- **Scope:** Phase 4 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Implementation:** [`16-phase-4-implementation.md`](./16-phase-4-implementation.md)
- **Prior evidence:** [`13-phase-3-implementation.md`](./13-phase-3-implementation.md) · [`14-phase-3-acceptance-report.md`](./14-phase-3-acceptance-report.md)
- **Product requirements:** [`01-product-storyline-and-functional-requirements.md`](./01-product-storyline-and-functional-requirements.md)
- **Decisions:** [`03-phase-0-decisions.md`](./03-phase-0-decisions.md)

---

## 1. Goal

Make every printed QR code a stable, centrally managed entry point and replace
the legacy `Activity`-count reporting with trustworthy, attributable event
analytics.

Phase 4 must prove:

- A High Street, group, business campaign and brand campaign QR all resolve to
  their correct experience and cannot be confused with one another.
- A QR code is stable after printing. Changing its destination does not require
  reprinting the code and is fully audited.
- Every impression, offer view, click, QR scan, lead, redemption and confirmed
  conversion carries the correct business, rotator, item, campaign and QR
  attribution.
- Business and Admin reports can answer “how many impressions, views, scans,
  clicks, leads and confirmed sales did this item/campaign/QR generate?” without
  mixing denominators or presenting impressions as unique people.
- Invalid, paused, retired or misconfigured codes fail safely. There is no open
  redirect and no raw error page.
- The existing Phase 2 and Phase 3 High Street, group, business campaign and
  brand campaign routes keep working throughout.

Phase 4 does **not** add customer accounts, saved offers, coupon wallets,
notifications or a customer dashboard. Those remain Phase 5.

---

## 2. Current-state audit

### 2.1 What already exists

| Area | Current implementation |
|---|---|
| Public routes | `/h/:slug`, `/g/:slug`, `/c/:slug`, `/b/:slug`, legacy `/r/:locationId`; no `/q/:code` resolver and no public `/offer/:id` page |
| Rotator engine | Generic Phase 3 engine for High Street, group, business campaign and brand campaign; records `IMPRESSION` on every `next` call |
| QR links | Generated externally via `api.qrserver.com`; `LocationManager` encodes `/r/:id`, `RotatorManager` encodes `/h/:slug` |
| Tracking writes | `RotatorService` writes `Activity` rows directly for impressions and engagement; `Activity` already carries `businessId`, `highStreetId`, `rotatorId`, `rotatorItemId`, `promotionalItemId`, `groupId`, `campaignId`, `brandId`, `sessionId` |
| Storefront tracking | `CTAButton` calls legacy `/r/:contextId/track/:itemId/:type`; `ClaimPage` records `claim` via GET; `RedeemPage` records `redemption` on load |
| Business analytics | `/dashboard/analytics` counts `Activity` rows and shows a 7-day timeline; advanced timeline/engagement gated by `advancedAnalytics` entitlement |
| Campaign performance | `CampaignsService.performance()` and `BusinessService.getParticipation()` aggregate `Activity` by type |
| Admin analytics | `AdminService.getGlobalStats()` counts only `SCAN` and `CLAIM`; no filtered network report |
| Audit | `AuditService` and `AuditLog` exist; destination changes do not exist yet |
| QR artwork | No persisted QR record, code, artwork route, scan count, last-scan time or destination history |

### 2.2 What is missing or unsafe

| Gap | Evidence | Impact |
|---|---|---|
| No managed QR entity | `schema.prisma` has no `QRCode`, `DynamicLink`, `TrackingEvent`, `Lead` or `Conversion` | QR links are just URLs; no control, attribution or audit |
| QR is a direct mutable URL | `LocationManager.tsx`, `RotatorManager.tsx` | Changing a destination requires a new physical QR |
| External QR dependency | `api.qrserver.com` in admin pages | Third-party availability and privacy dependency; no versioned artwork |
| No resolver | No `/q/:code` route in `main.tsx` or backend | No scan recording, status handling, allowlisting or fallback |
| No QR attribution | `Activity` has no `qrCodeId`, `dynamicLinkId` or `destinationUrl` | Cannot report which poster or code generated a scan or click |
| No canonical event store | `Activity` is the only tracking table | Cannot distinguish scan, impression, view, click, lead, redemption and conversion cleanly |
| PII stored in tracking metadata | `RotatorService.trackingMetadata()` writes email/phone into `Activity.metadata` for `QUICK_CLAIM` | Privacy risk and poor consent handling |
| No lead or conversion records | `Lead` and `Conversion` do not exist | No follow-up workflow and no confirmed-sales denominator |
| Consent is not transmitted | `ClaimPage.tsx` requires a consent checkbox but the tracking call sends no consent state | Lead capture cannot prove consent |
| Claim tracking uses GET | `ClaimPage.tsx` calls `/r/.../track/.../claim` with query parameters | Customer data in URLs/logs; not idempotent; easy to lose |
| Storefront view tracking is missing | Only server impression and CTA events exist | “Impressions” and “offer views” cannot be separated |
| Reporting is Activity-only | `analytics.service.ts`, `campaigns.service.ts`, `business.service.ts` | Reports cannot use QR or privacy-safe session attribution |
| No network filters | `AdminService` | No date, city, borough, High Street, group, campaign, brand or QR filters |
| No CSV export | No reporting export | Product requirement unmet |
| No report metric definitions | No UI definitions | Impressions, views, scans and unique visitors can be misread |
| No open-redirect protection | Resolver does not exist | A future resolver could become an exploit if it accepts URLs |

### 2.3 Constraints we must preserve

- `/h`, `/g`, `/c`, `/b` and `/r` remain valid and keep their Phase 2/3
  response shapes and tracking behaviour.
- `/r/:locationId` remains deterministic for already-printed codes and older
  clients. Eventually it canonicalises to `/h/:slug` without 404s.
- The rotator pointer, concurrency, scarcity and cache behaviour must not
  regress. Tracking must never advance the rotator.
- Admin-only control of QR destinations and network analytics remains. Businesses
  may view and download assigned QR artwork but cannot change destinations.
- Agents and Account Managers remain outside MCOM Links per D10. Phase 4 must
  not add a local agent role or pretend to report on one.
- Customer browsing remains public and registration-free.
- Schema changes remain additive, hand-written SQL, idempotent, and validated
  with `prisma migrate diff`; never `prisma db push`.
- No raw IP addresses, email addresses or phone numbers in tracking metadata or
  URLs.
- The existing billing model remains the entitlement source. Phase 4 adds no new
  paid plan; it preserves `advancedAnalytics` gating where it already exists.

---

## 3. Decisions

### 3.1 Locked decisions inherited from Phase 0

| ID | Decision | Effect on Phase 4 |
|---|---|---|
| D7 | High Street, Group, Business Campaign and Brand Campaign are distinct contexts | QR destinations and reports must preserve context type and never cross-fallback |
| D8 | QR codes resolve through a controlled resolver; they never point at mutable content or unapproved URLs | Stable `/q/:publicCode`; destination allowlist; no client-supplied URLs |
| D10 | Agents, Account Managers and affiliates live in 247GBS Affiliates | No local agent/AM filter or dashboard in Phase 4; defer to the Affiliates integration |
| — | Public browsing requires no registration | No login gate on `/q` or storefront routes |
| — | Tracking must be safe to retry | Event idempotency keys and duplicate-safe ingestion |

### 3.2 Proposed defaults to confirm before implementation

These are written as defaults so implementation can start once accepted. They are
not silently assumed.

| # | Decision | Proposed default |
|---|---|---|
| 1 | Canonical tracking model | Add `TrackingEvent` as the canonical append-only event store; keep `Activity` as a compatibility projection for Phase 2/3 consumers during the transition |
| 2 | Resolver execution point | Printable URL is `${WEB_PUBLIC_URL}/q/:publicCode`. The customer SPA route calls `GET /public/q/:publicCode/resolve`; the backend validates and records `QR_SCAN` before returning the destination path |
| 3 | QR destination types | `HIGH_STREET`, `GROUP`, `BUSINESS_CAMPAIGN`, `BRAND_CAMPAIGN`, `OFFER` |
| 4 | QR artwork | Generate locally in the backend with the `qrcode` package; public artwork route by `publicCode`; remove `api.qrserver.com` from admin QR generation |
| 5 | Business QR visibility | Derived from the destination (High Street business, group member, owning business) plus an optional explicit `assignedBusinessId` for special codes |
| 6 | Destination changes | Immediate, versioned, audited. No scheduled destination changes in Phase 4 |
| 7 | Conversion source | Admin manual confirmation plus redemption-derived conversion; optional signed partner webhook. External sales are never presented as attributed without a confirmation source |
| 8 | Consent and PII | Analytics events use hashed/session data; PII lives only in `Lead`; `TrackingEvent.metadata` has an allowlist and no email/phone/name |
| 9 | Retention | Tracking and leads 24 months, audit 7 years, as proposed in Phase 0. Add prune scripts; do not auto-delete without an approved schedule |
| 10 | Analytics entitlement | Basic KPIs remain available to active businesses; trend, breakdown and CSV export stay behind the existing `advancedAnalytics` flag. Admin is never gated |
| 11 | Agent/AM reporting | Deferred. No local filter until 247GBS Affiliates provides an authorised business-assignment feed |
| 12 | Public code format | Crypto-random 12-character Crockford base32 code, not a sequential ID and not a slug |
| 13 | Legacy routes | Keep `/r/:id` working; canonicalise the browser URL to `/h/:slug` after load. Do not break already-printed QR URLs |
| 14 | Event duplication | Client events carry a UUID `eventKey`; the server treats duplicate keys as idempotent. Server impressions are unique per rotator delivery |

---

## 4. Target domain model

### 4.1 New models

#### `QRCode`

The stable printable identity. The public code never changes.

| Field | Type | Notes |
|---|---|---|
| `id` | String UUID | Primary key |
| `publicCode` | String unique | Crypto-random 12-char Crockford base32 |
| `sourceKey?` | String unique | Optional backfill/seed idempotency key, e.g. `high-street:<id>` |
| `label` | String | Human label, e.g. “Peckham High Street poster A” |
| `destinationType` | String | `HIGH_STREET`, `GROUP`, `BUSINESS_CAMPAIGN`, `BRAND_CAMPAIGN`, `OFFER` |
| `highStreetId?` | String | Set for High Street targets |
| `groupId?` | String | Set for group targets |
| `campaignId?` | String | Set for business campaign targets |
| `brandId?` | String | Set for brand campaign targets |
| `promotionalItemId?` | String | Set for offer targets |
| `assignedBusinessId?` | String | Optional explicit business visibility |
| `status` | String | `draft`, `active`, `paused`, `retired` |
| `currentDynamicLinkId?` | String unique | Points to the active destination version |
| `scanCount` | Int default 0 | Denormalised for admin list; reports use `TrackingEvent` |
| `lastScanAt?` | DateTime | Updated in the same transaction as a scan |
| `createdById?` | String | Admin actor |
| `activatedById?`, `activatedAt?` | String/DateTime | Lifecycle audit |
| `pausedAt?`, `pauseReason?` | DateTime/String | Pause context |
| `retiredAt?` | DateTime | Terminal |
| `metadata?` | String JSON | Non-sensitive placement notes |
| `createdAt`, `updatedAt` | DateTime | Timestamps |

Database constraints enforce exactly one target column for the chosen
`destinationType`, valid status values, and non-negative `scanCount`.

#### `DynamicLink`

An immutable destination version. A destination change creates a new row and
supersedes the previous one. This is the destination history.

| Field | Type | Notes |
|---|---|---|
| `id` | String UUID | Primary key |
| `qrCodeId?` | String | Null reserved for non-QR dynamic links in later phases |
| `version` | Int | Starts at 1; unique with `qrCodeId` |
| `targetType` | String | Snapshot of destination type |
| `targetId` | String | Snapshot of target ID |
| `destinationPath` | String | Snapshot path used for audit, e.g. `/h/peckham-high-street` |
| `status` | String | `active`, `superseded`, `retired` |
| `fallbackPath?` | String | Optional controlled fallback path |
| `createdById?` | String | Actor who made the change |
| `reason?` | String | Why the destination changed |
| `createdAt` | DateTime | Immutable timestamp |

No separate destination-history table is required: every version is a row.
`AuditLog` additionally records actor, reason, before and after for every
destination change.

#### `TrackingEvent`

The canonical append-only interaction record.

| Field | Type | Notes |
|---|---|---|
| `id` | String UUID | Primary key |
| `eventKey?` | String unique | Client-generated UUID for idempotent retries |
| `eventType` | String | Canonical event type from §5.2 |
| `occurredAt` | DateTime | Client occurrence time, default now |
| `sessionId?` | String | Public session identifier; required for public events |
| `customerId?` | String | Reserved for Phase 5 customer accounts |
| `businessId?` | String | Scalar, no FK, to survive deletion |
| `highStreetId?` | String | Resolved High Street context where applicable |
| `rotatorId?` | String | Rotator that delivered or received the event |
| `rotatorItemId?` | String | Delivery item |
| `promotionalItemId?` | String | Content item |
| `offerId?` | String | Legacy offer projection where applicable |
| `campaignId?` | String | Campaign attribution |
| `groupId?` | String | Group attribution |
| `brandId?` | String | Brand attribution |
| `qrCodeId?` | String | QR attribution |
| `dynamicLinkId?` | String | Destination version used |
| `destinationUrl?` | String | Click/redirect destination, only if approved |
| `device?` | String | Coarse device label |
| `userAgentHash?` | String | `sha256(user-agent + salt)` |
| `ipHash?` | String | `sha256(ip + salt)` |
| `consentState` | String | `unknown`, `granted`, `denied` |
| `consentVersion?` | String | Consent text/version identifier |
| `metadata?` | String JSON | Allowlisted, non-PII context |
| `legacyActivityId?` | String unique | Backfill idempotency |
| `createdAt` | DateTime | Ingest timestamp |

Scalar IDs are deliberate: tracking is append-only and must remain readable if a
campaign, business or QR code is later archived or removed.

#### `Lead`

PII and consent live here, not in `TrackingEvent`.

| Field | Type | Notes |
|---|---|---|
| `id` | String UUID | Primary key |
| `businessId?` | String | Owning business |
| `promotionalItemId?` | String | Content item |
| `offerId?` | String | Legacy offer where applicable |
| `campaignId?` | String | Campaign attribution |
| `qrCodeId?` | String | QR attribution |
| `trackingEventId?` | String unique | Event that produced the lead |
| `name?` | String | Customer-provided |
| `email?` | String | Customer-provided |
| `phone?` | String | Customer-provided |
| `consentState` | String | Must be `granted` for creation |
| `consentVersion?` | String | Version of privacy text accepted |
| `status` | String | `new`, `contacted`, `qualified`, `converted`, `invalid`, `withdrawn` |
| `source` | String | `CLAIM`, `QUICK_CLAIM`, `MANUAL` |
| `metadata?` | String JSON | Non-sensitive notes |
| `createdAt`, `updatedAt` | DateTime | Timestamps |

#### `Conversion`

A confirmed commercial outcome, not a guess.

| Field | Type | Notes |
|---|---|---|
| `id` | String UUID | Primary key |
| `businessId?` | String | Owning business |
| `campaignId?` | String | Campaign attribution |
| `promotionalItemId?` | String | Content item |
| `offerId?` | String | Legacy offer |
| `leadId?` | String | Optional lead |
| `qrCodeId?` | String | QR attribution |
| `trackingEventId?` | String unique | Optional source event |
| `status` | String | `confirmed`, `reversed` |
| `valueCents?` | Int | Value in minor currency units |
| `currency` | String | `GBP` at launch |
| `source` | String | `REDEMPTION`, `MANUAL`, `WEBHOOK` |
| `externalReference?` | String | Partner/order reference |
| `occurredAt` | DateTime | When the outcome happened |
| `createdAt`, `updatedAt` | DateTime | Timestamps |

A conversion with `source=MANUAL` or `source=WEBHOOK` is “confirmed”. A
redemption-derived conversion is confirmed only when the redemption is
recorded by the platform. External sales without a confirmation source are not
shown as attributed sales.

### 4.2 Existing model changes

| Model | Change | Reason |
|---|---|---|
| `Activity` | Add `qrCodeId?`, `dynamicLinkId?`, `destinationUrl?` | Keep legacy reports readable and preserve attribution during dual-write |
| `Activity` | Add `@@index([qrCodeId, type, createdAt])`, `@@index([dynamicLinkId, createdAt])`, `@@index([sessionId, createdAt])` | Compatibility report filters |
| `TrackingEvent` | New model | Canonical event store |
| `QRCode`, `DynamicLink` | New models | Managed QR and destination versions |
| `Lead`, `Conversion` | New models | Consent-safe leads and confirmed sales |

No changes are required to `Rotator`, `RotatorItem`, `Campaign`, `Group`,
`Brand` or `PromotionalItem` for Phase 4. Their existing context is used for
attribution.

### 4.3 Invariants

- A QR code has exactly one current destination and one active
  `DynamicLink` version.
- A retired QR code is terminal and cannot be reactivated.
- A QR code must resolve to exactly one context. It must never fall back from a
  group to a High Street, from a brand to a High Street, or from a business
  campaign to another business.
- `TrackingEvent` rows are append-only. No update or delete in application code.
- `Activity` rows remain a compatibility projection; Phase 2/3 reports continue
  to work.
- `Lead` creation requires explicit consent.
- `Conversion` is only “confirmed sales” when `status=confirmed` and the source
  is approved.
- Destination changes must not change `QRCode.publicCode`.
- The resolver must validate the target at resolution time. A QR record pointing
  at a paused or expired campaign must not redirect to it.

### 4.4 QR ownership and visibility

| Role | Capability |
|---|---|
| Admin | Create, label, assign, activate, pause, resume, retire, change destination, test, download, view all stats |
| Business | View/download QR codes assigned to its High Street, its group memberships, its own campaigns and its explicitly assigned codes; view own QR stats |
| Public | Resolve active codes; view artwork by unguessable public code; no destination mutation |

Derived business visibility:

- `HIGH_STREET` → businesses whose `BusinessProfile.highStreetId` matches the QR target.
- `GROUP` → active group members of the target group.
- `BUSINESS_CAMPAIGN` → the owning business.
- `BRAND_CAMPAIGN` → no business visibility unless explicitly assigned.
- `OFFER` → the owning business.

---

## 5. Tracking architecture

### 5.1 One write path

Add a single `TrackingService` that is the only application writer of
`TrackingEvent`, `Lead` and `Conversion`. It also performs the `Activity`
compatibility projection and the existing denormalised counter updates.

```text
CTA / Claim / Redeem / Storefront
              │
              ▼
     TrackingService.record(event, tx?)
              │
      ┌───────┼───────────────────────────┐
      ▼       ▼                           ▼
TrackingEvent  Activity projection   Counters / Lead / Conversion
```

`TrackingService.record()` accepts an optional Prisma transaction client so the
rotator selection transaction can write the impression, `Activity` row and
`RotatorItem.deliveredCount` atomically.

`RotatorService` must stop writing `Activity` and counters directly. It calls
`TrackingService.recordImpression(tx, ...)` inside the existing selection
transaction.

### 5.2 Canonical event types

| Canonical event | Fires when | Recorded by | Required context | Legacy `Activity` projection |
|---|---|---|---|---|
| `QR_SCAN` | Resolver validates an existing code | Backend resolver | QR, link version, session | None (do not inflate legacy scan count) |
| `IMPRESSION` | A rotator item is delivered by `GET /h|/g|/c|/b` | Backend rotator | Business, item, rotator, session, campaign/group/brand where present | `IMPRESSION` |
| `OFFER_VIEW` | Item card is visible long enough to count | Storefront client | Item, rotator, session | `VIEW` |
| `CLICK` | Customer activates a CTA | Storefront client | Item, rotator, session, approved destination | `CLICK` or `REDIRECT` per action |
| `LEAD` | Claim/quick-claim form submitted with consent | Backend claim endpoint | Item, business, session, consent, contact data | `CLAIM` / `QUICK_CLAIM` |
| `REDEMPTION` | Redemption page shown or code redeemed | Backend redemption endpoint | Item, business, session | `REDEMPTION` |
| `CONVERSION` | Admin/partner confirms a sale or booking | Backend conversion endpoint | Business, campaign, item, value, source | None |
| `CALL_CLICK` | Customer taps a phone CTA | Storefront client | Item, rotator, session | `CALL_CLICK` |
| `DIRECTIONS` | Customer requests directions | Storefront client | Item, business, session | `DIRECTIONS` |
| `SAVE` | Customer saves an offer (Phase 5 wiring) | Future client | Customer/session, item | `SAVE` |
| `ENGAGEMENT` | Meaningful non-CTA engagement | Storefront client | Item, session, metadata | `ENGAGEMENT` |

Legacy aliases (`SCAN`, `CLAIM`, `QUICK_CLAIM`, `VIEW`, `REDIRECT`) remain
accepted by the old endpoints for one release and are mapped into canonical
events. New frontend code uses canonical types only.

### 5.3 Session and QR attribution

- The storefront already has a session key: `mcom-storefront-session`. Extract
  it into a shared `storefrontSession` utility.
- The QR resolver creates or reuses a session ID and returns it with the resolve
  response. It also returns a signed attribution token containing:
  `qrCodeId`, `dynamicLinkId`, `sessionId`, `issuedAt`, `expiresAt`.
- The redirect destination carries `?sid=<session>&a=<token>`. The SPA reads
  both, stores them in `sessionStorage`, and removes them from the visible URL
  with `history.replaceState`.
- Subsequent storefront and tracking calls send `sessionId` and
  `attributionToken`. The backend validates the HMAC signature and expiry and
  derives `qrCodeId`/`dynamicLinkId` server-side.
- A direct `/h`, `/g`, `/c` or `/b` visit without a token is still valid; it
  simply has no QR attribution.
- Invalid or expired attribution tokens are ignored, not rejected. The event is
  recorded without QR attribution.
- The token secret is `TRACKING_SIGNING_SECRET`; if absent, QR attribution is
  disabled and the resolver still works. Production must set the secret.

### 5.4 Legacy `Activity` projection

| Canonical | `Activity.type` | Counters |
|---|---|---|
| `IMPRESSION` | `IMPRESSION` | `RotatorItem.deliveredCount++`, legacy `Offer.scans++` |
| `OFFER_VIEW` | `VIEW` | None |
| `CLICK` | `CLICK`, or `REDIRECT` for redirect CTAs | None |
| `LEAD` | `CLAIM` for claim, `QUICK_CLAIM` for quick capture | `RotatorItem.claimCount++`, legacy `Offer.claims++` |
| `REDEMPTION` | `REDEMPTION` | `RotatorItem.claimCount++`, legacy `Offer.claims++` |
| `CALL_CLICK` | `CALL_CLICK` | None |
| `DIRECTIONS` | `DIRECTIONS` | None |
| `SAVE` | `SAVE` | None |
| `ENGAGEMENT` | `ENGAGEMENT` | None |
| `QR_SCAN` | None | `QRCode.scanCount++`, `QRCode.lastScanAt` |
| `CONVERSION` | None | None |

The existing Phase 3 `CampaignsService.performance()` and
`BusinessService.getParticipation()` can continue to read `Activity` until the
new reporting service is verified. After Phase 4 acceptance, both should read
`TrackingEvent` to avoid two sources of truth. Keep the `Activity` projection
through Phase 5 for rollback.

### 5.5 Idempotency, validation and rate limiting

- Client events include `eventKey` (UUID). A duplicate `eventKey` returns the
  existing event and does not re-increment counters.
- The tracking endpoint derives context from `rotatorItemId`, a valid
  attribution token, or the legacy route context; it never trusts a
  client-supplied `businessId`/`campaignId`/`qrCodeId`.
- Validate event type against the canonical allowlist; reject unknown types with
  `400`.
- Cap `metadata` at 2 KB and allow only known keys.
- Reject `occurredAt` more than 10 minutes in the future and older than 30 days
  for client events.
- Rate limits: resolver `60/min/IP`, tracking `120/min/session+IP`, lead
  creation `10/min/session+IP`. Use `@nestjs/throttler`; note that in-memory
  limits are per instance until Phase 6 adds a shared store.
- Do not rate-limit server-side rotator impressions separately from the rotator
  endpoint; the existing rotator traffic is the limit.

### 5.6 Privacy and consent

- `TrackingEvent` must not contain raw email, phone, name or IP.
- `Lead` is the only PII table. Creation requires `consentState='granted'` and a
  `consentVersion`.
- `ClaimPage` already renders a consent checkbox; wire it to the payload and
  store the consent version.
- `ipHash` and `userAgentHash` use `TRACKING_HASH_SALT` and `sha256`.
- `metadata` allowlist: `action`, `duration`, `source`, `reasonCode`, `test`,
  `destinationType`, `disclosure`. No free-form customer text.
- Public links must not contain email, phone, name or tokenised PII.
- Add `db:prune-tracking` and `db:prune-leads` scripts, defaulting to dry-run.
  They delete rows older than the approved retention window only when passed
  `--apply`.
- Document that analytics is aggregate and that no customer account is required.

---

## 6. QR resolver and dynamic links

### 6.1 Public code

- Generate with `crypto.randomBytes` and encode as Crockford base32.
- Minimum 12 characters; exclude ambiguous characters.
- Store unique. Never reuse a retired code.
- The printable URL is:

```text
${QR_PUBLIC_BASE_URL}/q/${publicCode}
```

`QR_PUBLIC_BASE_URL` defaults to `WEB_PUBLIC_URL`. Production must set it to the
canonical public web origin. Local dev uses `http://localhost:6004`.

### 6.2 Resolve flow

Frontend `/q/:publicCode` calls the backend:

```http
GET /public/q/:publicCode/resolve
```

Backend flow:

1. Look up the QR code by `publicCode`.
2. If missing, return a generic invalid-code fallback. Record nothing.
3. If paused or retired, record `QR_SCAN` with `metadata.reasonCode` and return a
   controlled fallback. Never reveal the old target.
4. Load the current `DynamicLink` version.
5. Validate the target type and target record:
   - High Street exists and is active.
   - Group exists and is active.
   - Campaign is active (not draft, paused, completed or cancelled) and within
     its dates.
   - Brand and brand campaign are active.
   - Offer is approved and within its dates.
6. Compute the live destination path from the target's current slug/ID. If the
   target is invalid, set a safe fallback and a `reasonCode` instead of a path.
7. In one transaction: insert `QR_SCAN` (with the `reasonCode` when the target
   is invalid), increment `QRCode.scanCount`, set `QRCode.lastScanAt`, and
   create the signed attribution token when a destination exists.
8. Return:

```json
{
  "qrCodeId": "qr_...",
  "publicCode": "...",
  "label": "Peckham High Street poster A",
  "destination": {
    "type": "HIGH_STREET",
    "path": "/h/peckham-high-street"
  },
  "attribution": {
    "sessionId": "...",
    "token": "...",
    "expiresAt": "2026-12-04T18:00:00.000Z"
  },
  "fallback": null
}
```

9. The SPA stores attribution and navigates to
   `${destination.path}?sid=...&a=...` with `replace: true`.

If the target is invalid at resolution time, the response has
`destination: null` and a `fallback` object with a safe message. The SPA renders
the controlled fallback page without an open redirect.

### 6.3 Destination map

| Type | Path | Target |
|---|---|---|
| `HIGH_STREET` | `/h/{highStreet.slug}` | `HighStreet` |
| `GROUP` | `/g/{group.slug}` | `Group` |
| `BUSINESS_CAMPAIGN` | `/c/{campaign.slug}` | `Campaign` where `campaignType=BUSINESS` |
| `BRAND_CAMPAIGN` | `/b/{brand.slug}` | `Brand` |
| `OFFER` | `/offer/{promotionalItem.id}` | `PromotionalItem` |

`OFFER` requires the new public offer detail page. If the offer has a legacy
offer ID and a claim/redeem CTA, the detail page routes to the existing claim or
redeem page. If it is a redirect offer, it sends the customer to the approved
`PromotionalItem.destinationUrl` only after the destination validator passes.

### 6.4 Safe fallbacks

| Case | Behaviour |
|---|---|
| Unknown public code | Branded “This code is not recognised” page; no target leak; no tracking event |
| Draft code | “This code is not active yet”; record `QR_SCAN` with `reasonCode=DRAFT` only if the admin tests it; public call returns fallback |
| Paused code | “This promotion is paused”; record `QR_SCAN` with `reasonCode=PAUSED` |
| Retired code | “This code has been retired”; record `QR_SCAN` with `reasonCode=RETIRED` |
| Target missing/deleted | “This promotion is no longer available”; record `QR_SCAN` with `reasonCode=TARGET_MISSING` |
| Target paused/expired | “This promotion is not currently active”; record `QR_SCAN` with `reasonCode=TARGET_INACTIVE` |
| Internal path invalid | “This promotion is unavailable”; log an admin alert; never redirect externally |
| Rate limited | Generic 429 fallback with retry guidance |

The fallback page uses the 247GBS brand, a link to the public home page and no
target-specific details. It must not call `window.location.href` with a value
from the query string.

### 6.5 Destination changes and audit

`POST /admin/qr-codes/:id/destination` with:

```json
{
  "destinationType": "HIGH_STREET",
  "targetId": "hs_...",
  "reason": "Campaign moved to the new High Street"
}
```

In one transaction:

1. Validate the actor is an Admin.
2. Validate the new target and compute its live path.
3. Mark the current `DynamicLink` as `superseded`.
4. Create a new `DynamicLink` with `version = previous + 1`.
5. Update `QRCode.currentDynamicLinkId` and the denormalised target columns.
6. Write `AuditLog` with action `QR_DESTINATION_CHANGE`, actor, before, after and
   reason.

The public code is unchanged. The next scan uses the new destination. A scan
already in flight carries the old `dynamicLinkId`, so the recorded event is
attributed to the version that was actually used.

### 6.6 Legacy routes

- `/r/:locationId` remains a working SPA route.
- On load, the storefront resolves the location through the existing Phase 2
  engine and then replaces the URL with `/h/:slug` while preserving session and
  attribution parameters.
- The backend `/r` API routes remain. They are not removed in Phase 4.
- Old printed QR codes that encode `/r/:id` or `/h/:slug` keep working forever.
- New QR codes generated by Admin use `/q/:publicCode` only.

### 6.7 Security controls

- Never accept a destination URL from a request body for resolution.
- Internal destinations must match the allowlist prefixes:
  `/h/`, `/g/`, `/c/`, `/b/`, `/offer/`, `/claim/`, `/redeem/`.
- External redirects are not part of the QR resolver in Phase 4. If added later,
  they must be stored as approved destinations with an explicit host allowlist.
- Reject protocol-relative (`//`), absolute URLs, `javascript:`, `data:` and
  control characters in any path.
- Public code lookups use exact-match indexed queries. Return the same fallback
  for missing and unknown codes to prevent enumeration.
- Add `X-Content-Type-Options: nosniff` and `Cache-Control: no-store` on resolver
  responses.
- Artwork responses are safe to cache: `Cache-Control: public, max-age=31536000,
  immutable` because the encoded URL depends only on the stable public code.
- Record `ipHash`, not the raw IP. Do not log query strings containing tokens.

---

## 7. Backend API surface

### 7.1 Admin — QR codes and links

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/admin/qr-codes` | Filter by status, type, High Street, group, campaign, brand, business, search; includes scan count and last scan |
| `POST` | `/admin/qr-codes` | Create a draft code and version 1 destination |
| `GET` | `/admin/qr-codes/:id` | Detail, current destination, artwork URLs, scan/click summary |
| `PATCH` | `/admin/qr-codes/:id` | Label and explicit business assignment only |
| `POST` | `/admin/qr-codes/:id/destination` | Change destination; creates a new `DynamicLink` version and audit row |
| `POST` | `/admin/qr-codes/:id/activate` | `draft|paused → active` after target validation |
| `POST` | `/admin/qr-codes/:id/pause` | `active → paused` with reason |
| `POST` | `/admin/qr-codes/:id/resume` | `paused → active` after target validation |
| `POST` | `/admin/qr-codes/:id/retire` | `draft|paused|active → retired`; terminal |
| `POST` | `/admin/qr-codes/:id/test` | Resolve without a production scan; returns path/fallback |
| `GET` | `/admin/qr-codes/:id/history` | Destination versions and audit entries |
| `GET` | `/admin/qr-codes/:id/stats` | Scans, impressions, clicks, leads, conversions, unique sessions for a date range |

Artwork is served by the public route:

```text
GET /public/q/:publicCode/artwork.svg
GET /public/q/:publicCode/artwork.png
```

Optional query: `size` (pixels, bounded 128–2048), `margin`, `dark`, `light`.
No auth is required because the code is already printed and public.

### 7.2 Admin — analytics

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/admin/analytics/overview` | Network KPIs for the date range and filters |
| `GET` | `/admin/analytics/timeseries` | Daily/weekly series for a chosen metric |
| `GET` | `/admin/analytics/breakdown` | Breakdown by item, rotator, business, High Street, group, campaign, brand or QR code |
| `GET` | `/admin/analytics/export` | CSV export of the current overview/breakdown |
| `GET` | `/admin/qr-codes/stats` | Optional aggregate across filtered QR codes |

Common query parameters:

```text
from=2026-11-01T00:00:00.000Z
to=2026-12-01T00:00:00.000Z
city=London
borough=Southwark
highStreetId=...
businessId=...
groupId=...
campaignId=...
brandId=...
rotatorId=...
qrCodeId=...
promotionalItemId=...
dimension=item|rotator|business|highStreet|group|campaign|brand|qrCode
metric=impressions|scans|views|clicks|leads|redemptions|conversions
interval=day|week
```

### 7.3 Admin — leads and conversions

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/admin/leads` | Filter by business, campaign, status, date; paginated; consent shown |
| `PATCH` | `/admin/leads/:id/status` | Update lead workflow status with audit |
| `GET` | `/admin/conversions` | Filtered confirmed sales list |
| `POST` | `/admin/conversions` | Record a confirmed sale/booking manually |
| `POST` | `/admin/conversions/:id/reverse` | Mark a conversion reversed with reason and audit |
| `POST` | `/public/conversions/webhook` | Optional signed partner confirmation; disabled unless a secret is configured |

The webhook must verify an HMAC signature, be idempotent on
`source=WEBHOOK` + `externalReference`, and never trust a value without a
matching business/campaign context.

### 7.4 Business

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/dashboard/qr-codes` | Assigned/visible QR codes with artwork and counters |
| `GET` | `/dashboard/qr-codes/:id` | Detail only if visible to the business |
| `GET` | `/dashboard/qr-codes/:id/stats` | Own QR statistics |
| `GET` | `/dashboard/analytics/overview` | Own KPIs with date range and optional context filters |
| `GET` | `/dashboard/analytics/timeseries` | Own trend series; advanced entitlement |
| `GET` | `/dashboard/analytics/breakdown` | Own breakdown by item/rotator/campaign/QR; advanced entitlement |
| `GET` | `/dashboard/analytics/export` | Own CSV; advanced entitlement |
| `GET` | `/dashboard/leads` | Own recent leads; read-only in Phase 4 |
| `GET` | `/dashboard/analytics` | Existing route kept as a compatibility wrapper around the new service |

All business routes use the existing `JwtAuthGuard`, `RolesGuard('BUSINESS')`,
`ActiveSubscriptionGuard` and `RequireActiveSubscription()` policy. The business
scope is resolved from the authenticated user, never from a supplied
`businessId`. Additional filters are intersected with that scope.

### 7.5 Public

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/public/q/:publicCode/resolve` | Validate, record `QR_SCAN`, return destination or fallback |
| `GET` | `/public/q/:publicCode/artwork.svg` | QR SVG artwork |
| `GET` | `/public/q/:publicCode/artwork.png` | QR PNG artwork |
| `POST` | `/public/tracking/events` | Ingest one canonical client event |
| `POST` | `/public/leads` | Create a consenting lead and `LEAD` event |
| `POST` | `/public/redemptions` | Record a redemption and optional conversion |
| `GET` | `/offer/:promotionalItemId` | Public offer detail page data (frontend route; API uses existing `/r/offer/:offerId`) |

Public tracking body:

```json
{
  "eventKey": "uuid",
  "eventType": "CLICK",
  "occurredAt": "2026-12-03T18:00:00.000Z",
  "sessionId": "uuid",
  "attributionToken": "signed-token",
  "rotatorItemId": "...",
  "action": "redirect",
  "destinationUrl": "https://approved.example/path",
  "consentState": "unknown",
  "metadata": { "duration": 4 }
}
```

The server ignores client-supplied business/campaign/QR IDs and derives them
from the rotator item and signed attribution token.

### 7.6 Compatibility

- Keep `POST /h/:slug/track/:itemId/:type`, `/g`, `/c`, `/b` and legacy
  `/r/:context/track/:itemId/:type` routes. They accept the old DTO and route
  through `TrackingService`.
- Keep `/r/:locationId`, `/r/:locationId/pool` and `/r/:locationId/next`
  behaviour intact.
- Keep `/h`, `/g`, `/c` and `/b` response fields unchanged. Add optional fields;
  do not rename existing ones.
- Keep `/dashboard/analytics` response keys that the current UI uses, or update
  the UI in the same slice. Prefer additive fields and a compatibility wrapper.
- Feature flags:
  - `FEATURE_MANAGED_QR` (default `true`) — enable `/q` resolver and admin UI.
  - `FEATURE_TRACKING_EVENTS` (default `true`) — write canonical events.
  - `FEATURE_ANALYTICS_V2` (default `true`) — use new reports; `false` keeps the
    Activity-based fallback.
  - `FEATURE_CONVERSION_WEBHOOK` (default `false`) — partner conversion endpoint.

If `FEATURE_MANAGED_QR=false`, QR artwork generation falls back to the legacy
direct URL for a rollback release. Never disable resolver route validation while
enabled.

### 7.7 Backend modules and files

Proposed structure:

```text
apps/backend/src/
  tracking/
    tracking.module.ts
    tracking.service.ts
    tracking.controller.ts              # public ingestion
    tracking.types.ts
    tracking.service.spec.ts
  qr/
    qr.module.ts
    qr.service.ts
    qr-resolver.controller.ts           # public resolve + artwork
    admin-qr.controller.ts              # admin CRUD/lifecycle/stats
    business-qr.controller.ts           # business visibility
    qr.dto.ts
    qr.service.spec.ts
  analytics/
    analytics.module.ts
    reporting.service.ts                # shared metric queries
    admin-analytics.controller.ts
    business-analytics.controller.ts
    analytics.dto.ts
    csv.util.ts
    reporting.service.spec.ts
  common/
    signed-attribution.ts               # HMAC token helpers
```

`TrackingModule` is imported by `StorefrontModule`, `QrModule`,
`AnalyticsModule` and the dashboard/business modules. It does not import
`RotatorService`, avoiding a circular dependency.

`RotatorService` imports `TrackingService` and passes its transaction client into
`recordImpression`.

---

## 8. Frontend plan

### 8.1 Public QR resolver and offer detail

New files:

- `src/pages/QrResolverPage.tsx`
- `src/pages/OfferDetailPage.tsx`
- `src/api/qr.ts`
- `src/utils/storefrontSession.ts` (or `src/hooks/useStorefrontSession.ts`)

`QrResolverPage`:

- Reads `publicCode` from the route.
- Calls the resolve endpoint once.
- Stores `{ sessionId, token, qrCodeId }` in `sessionStorage`.
- Navigates to `destination.path` with `sid` and `a` using `replace: true`.
- Renders a branded loading state while resolving.
- Renders `FallbackPage` for `destination: null` with the fallback message.
- Does not auto-retry aggressively and does not redirect to an unvalidated URL.

`OfferDetailPage`:

- Route `/offer/:promotionalItemId`.
- Fetches the existing public offer detail API.
- Shows the same offer card/header/CTA visual language as the storefront.
- Records `OFFER_VIEW` once per session/item.
- Routes claim/redeem/redirect CTAs through the existing flows.
- Shows a controlled fallback if the item is not approved or expired.

### 8.2 Storefront tracking

Update:

- `src/api/storefront.ts`
  - Include `sessionId` and `attributionToken` on next/item requests.
  - Replace `trackStorefrontEvent` with canonical calls to
    `/public/tracking/events`, keeping a legacy fallback while the flag is off.
- `src/pages/StorefrontPage.tsx`
  - Read and clean `sid`, `a` and `qr` query parameters.
  - Send attribution to `fetchRotatorNext`.
  - Fire one `OFFER_VIEW` per session/item after the card is visible for ~1
    second. Use an `IntersectionObserver` or a short timer and a local Set to
    avoid repeats.
- `src/components/CTAButton.tsx`
  - Send one canonical `CLICK` per activation with `action` metadata.
  - Stop sending both `click` and `redirect` for the same activation.
  - Keep lead capture conditional; send `LEAD` through `/public/leads`.
- `src/pages/ClaimPage.tsx`
  - Replace the GET tracking call with `POST /public/leads`.
  - Send `name`, `email`, `phone`, `consentState`, `consentVersion`,
    `rotatorItemId`, `sessionId` and attribution token.
  - Keep the existing confirmation UX.
- `src/pages/RedeemPage.tsx`
  - Replace GET tracking with `POST /public/redemptions`.
  - Send session and attribution.
- `src/main.tsx`
  - Add `/q/:publicCode` and `/offer/:promotionalItemId` before the fallback
    route.

### 8.3 Admin QR management

New page `src/pages/admin/AdminQrCodesPage.tsx`:

- Filters: search, status, destination type, High Street, group, campaign,
  brand.
- Table columns: label, code, destination, status, scans, last scan, actions.
- Create modal:
  - label;
  - destination type;
  - target selector loaded from the existing admin lists;
  - optional explicit business assignment;
  - optional placement notes.
- Detail drawer/panel:
  - public URL and copy button;
  - QR preview (SVG/PNG) and download buttons;
  - status actions;
  - test destination;
  - destination change modal with required reason;
  - destination history and audit rows;
  - scan/click/lead/conversion summary for a date range.
- Empty/loading/error states match existing admin patterns.
- No external QR image service.

Update:

- `AdminLayout.tsx` navigation: add “QR Codes & Links” and “Analytics”.
- `AdminDashboard.tsx`: replace the Phase 4 placeholder with real links and
  summary cards for active QR codes, scans, impressions and leads.
- `RotatorManager.tsx`: replace direct QR generation with the managed QR for the
  High Street; add a link to the QR workspace.
- `LocationManager.tsx`: remove `api.qrserver.com`; link to managed QR codes and
  keep the legacy `/r/:id` preview link.
- `AdminCampaignsPage.tsx` and `AdminBrandsPage.tsx`: add a “QR code” action that
  opens the QR workspace pre-filtered to the campaign/brand.

### 8.4 Admin analytics

New page `src/pages/admin/AdminAnalyticsPage.tsx`:

- Date range selector with presets (7, 30, 90 days, custom).
- Filters: city, borough, High Street, business, group, campaign, brand, QR.
- KPI cards:
  - QR scans;
  - impressions;
  - offer views;
  - clicks;
  - unique sessions;
  - leads;
  - redemptions;
  - confirmed sales (count and value).
- Trend chart for a selected metric.
- Breakdown table with a dimension selector.
- “Metric definitions” expandable panel.
- Leads tab with status and consent.
- Conversions tab with manual record and reverse actions.
- CSV export button with current filter set.
- Clear “not unique people” note on impressions.

### 8.5 Business QR and analytics

New page `src/pages/dashboard/QrCodesPage.tsx`:

- Cards/table of visible QR codes.
- Label, destination name, status, public link, copy, preview, artwork download.
- Scan and click counters with a link to filtered analytics.
- No destination editing, no status actions.
- Empty state explaining that 247GBS controls QR assignment.

Update `src/pages/dashboard/AnalyticsPage.tsx`:

- Replace the Activity-only totals with the new overview response.
- Keep the existing `advancedAnalytics` upgrade banner for trend/breakdown/export.
- Add KPI cards for impressions, views, clicks, leads, redemptions and confirmed
  sales.
- Add breakdown by item/rotator/campaign/QR.
- Add date range selector.
- Add metric definitions and a “not unique visitors” note.
- Add CSV export for advanced plans.
- Keep a fallback rendering path for `FEATURE_ANALYTICS_V2=false`.

Update `src/pages/dashboard/ParticipationPage.tsx`:

- Replace the “arrives in Phase 4” QR placeholder with a summary of assigned QR
  codes and a link to `/dashboard/qr-codes`.
- Keep the High Street link and copy action.
- Keep the existing performance block but source it from the new metrics when
  available.

Update `DashboardLayout.tsx` navigation: add “QR & Links”. Consider grouping
“Participations”, “Campaigns” and “QR & Links” visually if the sidebar becomes
too long.

### 8.6 Shared UI and definitions

- Add a reusable `MetricDefinitionTooltip` or an inline definitions panel.
- Add a `DateRangePicker` matching existing dashboard styles.
- Add a `CsvDownloadButton` that uses the current filters.
- Reuse existing `StatusBadge`, `Modal`, `db-card`, `db-btn` and table styles.
- Do not introduce a charting dependency unless necessary; a simple SVG/CSS bar
  or line chart is enough for Phase 4. If a library is used, keep it frontend-only
  and small.

---

## 9. Reporting and metric definitions

### 9.1 Reporting dimensions

Admin and business reports support:

- Date range (`from`, `to`, UTC boundaries).
- City.
- Borough.
- High Street.
- Business.
- Group.
- Rotator.
- Campaign.
- Brand.
- QR code.
- Promotional item.
- Context type.

The Agent/Account Manager dimension is **not** implemented in Phase 4 because
D10 places those roles in 247GBS Affiliates. The report API should return a
documented `unsupportedDimension` error if that filter is requested rather than
silently returning misleading data.

### 9.2 Metric definitions

| Metric | Definition | Denominator |
|---|---|---|
| **QR scans** | Count of `QR_SCAN` events | None |
| **Impressions** | Count of `IMPRESSION` events. A rendered rotator delivery, not a person | None |
| **Offer views** | Count of `OFFER_VIEW` events. A viewed item card/detail | None |
| **Unique sessions** | Count of distinct non-null `sessionId` (or `customerId` when present) in range | None |
| **Clicks** | Count of `CLICK` events | None |
| **CTR** | Clicks ÷ impressions | Impressions |
| **Leads** | Count of `LEAD` events and `Lead` rows with consent | None |
| **Lead rate** | Leads ÷ clicks | Clicks |
| **Redemptions** | Count of `REDEMPTION` events | None |
| **Confirmed sales** | Count of `Conversion` rows with `status=confirmed` | None |
| **Confirmed value** | Sum of confirmed `valueCents` | None |
| **Lead-to-sale rate** | Confirmed sales ÷ leads | Leads |
| **View rate** | Offer views ÷ impressions | Impressions |

Rules:

- Never label impressions or views as “people”, “visitors” or “customers”.
- Every rate must display its denominator in the UI.
- If the denominator is zero, show `0`/`—`, never `NaN` or `Infinity`.
- A QR scan is not an impression. A scan may lead to an impression, but they are
  separate counters.
- A click is not a sale. A redemption is not a confirmed sale unless a
  conversion record exists.
- External sales are only “attributed” when a `Conversion` with an approved
  source exists.
- Brand campaign events in a shared High Street rotator carry both the
  `highStreetId` and `brandId`; standalone `/b` events have no High Street and
  are included only in brand/all-network totals, not a city/High Street filter.
- Time boundaries are UTC; the UI may display local dates but the API filter is
  UTC.

### 9.3 Query rules

- Use indexed `TrackingEvent` columns and `groupBy`; do not load event rows into
  memory for totals.
- Always intersect business requests with the authenticated business scope.
- Admin requests may filter across all businesses.
- Paginate list endpoints; cap page size at 100.
- Cache nothing in Phase 4 reports. Add a short-lived cache only if acceptance
  shows a real performance problem.
- Add indexes for every filter/group combination used in Phase 4:
  `eventType+occurredAt`, `businessId+eventType+occurredAt`,
  `highStreetId+eventType+occurredAt`, `rotatorId+eventType+occurredAt`,
  `campaignId+eventType+occurredAt`, `groupId+eventType+occurredAt`,
  `brandId+eventType+occurredAt`, `qrCodeId+eventType+occurredAt`,
  `promotionalItemId+eventType+occurredAt`, `sessionId+occurredAt`.
- If reports become slow at scale, add daily aggregate tables in Phase 6. Do not
  add them before measuring.

### 9.4 CSV export

- Stream the CSV; do not build a giant string for large exports.
- Escape quotes and newlines.
- Prefix cells beginning with `=`, `+`, `-` or `@` with `'` to prevent formula
  injection.
- Include the filter summary and metric definitions as a header comment? Prefer
  a second metadata row or a separate “definitions” block, not machine-breaking
  comments. Document the chosen format.
- `Content-Disposition: attachment; filename="mcomlinks-analytics-YYYY-MM-DD.csv"`.
- Admin always allowed; business requires `advancedAnalytics`.

### 9.5 Entitlement gating

- Basic business KPIs (impressions, views, clicks, leads, confirmed sales summary)
  remain available to active businesses.
- Trend series, breakdown tables and CSV export remain behind
  `advancedAnalytics`, matching the existing UI banner.
- Admin is not entitlement-gated.
- No new plan or add-on is introduced in Phase 4.

---

## 10. Migration, backfill and seed

### 10.1 Migration

Add `apps/backend/prisma/phase4-migration.sql`, additive and idempotent, run
after `phase3-migration.sql`.

It must:

- Create `QRCode`, `DynamicLink`, `TrackingEvent`, `Lead` and `Conversion`.
- Add `Activity.qrCodeId`, `Activity.dynamicLinkId` and
  `Activity.destinationUrl`.
- Add all indexes and unique constraints.
- Add `CHECK` constraints for:
  - QR status and destination type values;
  - exactly one QR target column for the chosen type;
  - dynamic link status/version;
  - tracking event type allowlist;
  - consent state allowlist;
  - non-negative scan counts and conversion values;
  - conversion status/source values.
- Add foreign keys only where deletion safety is intentional:
  - `DynamicLink.qrCodeId → QRCode.id` (cascade delete is acceptable for a
    draft that never resolved; retired codes are never deleted);
  - `QRCode.currentDynamicLinkId → DynamicLink.id` (set null on delete);
  - no foreign keys on tracking scalar IDs.
- Use `IF NOT EXISTS` for tables/indexes and guarded `ALTER TABLE ... ADD
  COLUMN IF NOT EXISTS`.
- Be safe to run twice.

Update `schema.prisma` to match exactly and run `prisma generate`.

### 10.2 Backfill

Add `apps/backend/prisma/phase4-backfill.ts` and script
`db:backfill-phase4`.

Backfill steps:

1. For every active High Street without a managed QR, create a `QRCode` +
   `DynamicLink` version 1. Use `sourceKey` (`high-street:<id>`) or an equivalent
   deterministic key for idempotency.
2. For every active group with a delivery context, create a group QR.
3. For every active business campaign, create a campaign QR.
4. For every active brand campaign, create a brand QR.
5. Optionally create a dev-only offer QR for one approved item.
6. Import all existing `Activity` rows into `TrackingEvent`:
   - `legacyActivityId` prevents duplicates;
   - map legacy types to canonical types;
   - set `occurredAt=createdAt`;
   - copy scalar context and `sessionId`;
   - leave `qrCodeId`/`dynamicLinkId` null for historical rows;
   - do not copy email/phone from `Activity.metadata` into `TrackingEvent`.
7. Print counts: QR codes created, links created, events imported, skipped,
   orphaned.

Re-running the script must not duplicate QRs or events.

### 10.3 Seed

Update `prisma/seed.ts` to create deterministic demo fixtures:

- QR for Peckham High Street.
- QR for Peckham Independents.
- QR for Bella’s Spring Weekend.
- QR for 247GBS Shop Local.
- One offer QR for an eligible promotion.
- A small set of tracking events across the last 14 days:
  - QR scans per code;
  - impressions per context/item;
  - offer views;
  - clicks;
  - leads with consent;
  - redemptions;
  - at least one confirmed conversion and one reversed conversion.
- Keep the Phase 2/3 item counts unchanged:
  - `/h/peckham-high-street` → 2 items;
  - `/g/peckham-independents` → 2 items;
  - `/c/bellas-spring-weekend` → 1 item;
  - `/b/247gbs` → 1 item.

Use fixed dev public codes in the seed so the acceptance walkthrough is
repeatable. Production/backfill codes remain crypto-random.

### 10.4 Environment

Add to backend `.env.example`:

```text
QR_PUBLIC_BASE_URL=http://localhost:6004
WEB_PUBLIC_URL=http://localhost:6004
TRACKING_SIGNING_SECRET=replace-me
TRACKING_HASH_SALT=replace-me
FEATURE_MANAGED_QR=true
FEATURE_TRACKING_EVENTS=true
FEATURE_ANALYTICS_V2=true
FEATURE_CONVERSION_WEBHOOK=false
QR_RESOLVE_RATE_LIMIT=60
TRACK_RATE_LIMIT=120
```

Add to frontend `.env.example` only if new Vite flags are required. The QR public
base URL should be backend configuration, not a client-provided value.

### 10.5 Validation commands

```bash
pnpm --filter backend prisma generate
pnpm --filter backend build
pnpm --filter backend test -- --runInBand
pnpm --filter mcom_link build

# Apply phase4-migration.sql to local PostgreSQL, then run it again.
# Then verify parity without db push:
cd apps/backend
npx prisma migrate diff \
  --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script
# Expected: "This is an empty migration."

pnpm --filter backend db:backfill-phase4
pnpm --filter backend run seed
```

### 10.6 Rollout and rollback

Rollout order:

1. Deploy additive schema and index creation.
2. Deploy backend with tracking dual-write and resolver behind flags. QR UI can
   be hidden.
3. Deploy frontend with `/q` and `/offer` routes, but keep new QR links hidden in
   admin until acceptance.
4. Run backfill and seed.
5. Enable admin QR generation and switch admin QR actions to managed codes.
6. Enable analytics v2 for business and admin.
7. Run acceptance.

Rollback:

- Set `FEATURE_MANAGED_QR=false` to hide new QR generation and return to legacy
  direct links. Existing `/q` codes continue to resolve because the resolver is
  controlled by the same flag only for creation, not for already-issued codes.
  If resolver rollback is required, keep a redirect from `/q/:code` to the
  stored target path while disabling scan recording.
- Set `FEATURE_ANALYTICS_V2=false` to return the old Activity-based dashboards.
- Set `FEATURE_TRACKING_EVENTS=false` to stop canonical writes; the `Activity`
  projection continues.
- Database columns and tables are additive. Do not drop them until all Phase 4
  consumers are retired.

---

## 11. Security and authorization

| Area | Rule |
|---|---|
| QR create/change/lifecycle | Admin only. Business receives `403` on every mutation attempt |
| QR visibility | Business scope is derived from the QR target and explicit assignment |
| Resolver | Public, no auth, rate-limited, exact code match |
| Destination change | Admin only; new version; `AuditLog` with actor, before/after, reason |
| Public tracking | Derive context server-side; never trust supplied ownership IDs |
| Attribution token | HMAC-signed, expiring, ignored if invalid |
| Destination allowlist | Internal path prefixes only; no arbitrary URLs |
| Open redirect | Reject absolute, protocol-relative and non-allowlisted paths |
| PII | Only in `Lead`; no PII in `TrackingEvent`, URLs or logs |
| IP/UA | Hashed with a server salt; never stored raw |
| Consent | Lead creation requires explicit granted consent; analytics defaults to unknown |
| Rate limiting | Resolver and tracking limits; shared store deferred to Phase 6 |
| CSV | Formula-injection escaping |
| Audit | QR destination/lifecycle, lead status, conversion create/reverse |
| Admin analytics | Full network access; no business filter can expose another business’s data to a business user |
| Logging | Never log tokens, contact details or raw query strings containing them |

Additional checks:

- Validate all DTOs with `class-validator` and the global whitelist pipe.
- Cap all string fields; reject oversized metadata.
- Use Prisma parameterised queries for all filters.
- Restrict `orderBy` to an allowlist.
- Do not expose stack traces or target IDs in resolver fallbacks.
- Keep Swagger documentation for new public/admin routes.

---

## 12. Testing and verification

### 12.1 Unit tests

| Area | Tests |
|---|---|
| QR code | Public code format/uniqueness; target/type consistency; state transitions; retire terminal |
| Resolver | Active target resolves; paused/retired/invalid fallback; target inactive fallback; no target leak; no external redirect; rate-limit hook |
| Destination change | New version; old superseded; `publicCode` unchanged; audit before/after |
| Tracking | Canonical mapping; legacy alias mapping; eventKey idempotency; counters increment once; no PII in metadata |
| `Activity` projection | Existing report keys still populated; QR_SCAN not projected; claim/lead mapping |
| Attribution | Valid token attaches QR/link; invalid/expired token ignored; no client-supplied ownership |
| Reporting | Metric definitions; zero denominators; UTC boundaries; business scoping; filter intersections; brand/shared-rotator city semantics |
| Leads | Consent required; PII only in Lead; consent version stored |
| Conversions | Confirmed only; reversal; duplicate external reference idempotent |
| CSV | Escaping and formula injection protection |

### 12.2 API and database checks

- Run `phase4-migration.sql` twice; verify no errors.
- `prisma migrate diff` returns “This is an empty migration.”
- `db:backfill-phase4` twice; verify no duplicate QRs/events.
- Seed twice or reset cleanly.
- Create a QR, resolve it, pause it, resume it, retire it.
- Change a destination; resolve with the same `publicCode`; verify the new target
  and audit row.
- Resolve all four contexts from Phase 4 plus one offer QR.
- Confirm invalid code returns fallback and records no event.
- Confirm paused/retired code records a scan with the correct reason and returns
  fallback.
- Confirm a business cannot mutate a QR.
- Confirm admin analytics filters produce expected counts.
- Confirm business analytics cannot see another business’s events.
- Confirm CSV export matches the on-screen totals for the same filters.
- Confirm `Activity`-based Phase 2/3 campaign performance still matches the
  expected counts.

### 12.3 Browser checks

- Admin `/admin/qr-codes`: list, create, filter, detail, test, download SVG/PNG,
  change destination, pause/resume/retire, history, stats.
- Admin `/admin/analytics`: filters, KPI cards, trend, breakdown, definitions,
  leads, conversions, CSV.
- Business `/dashboard/qr-codes`: visible codes only, download and copy.
- Business `/dashboard/analytics`: new metrics, date range, definitions,
  upgrade gating, CSV for advanced.
- Public `/q/:code` for High Street, group, business campaign, brand campaign
  and offer.
- Public `/h`, `/g`, `/c`, `/b` still render and track.
- Legacy `/r/:id` still renders and canonicalises to `/h/:slug`.
- `/offer/:id` renders and records a view.
- No console errors on checked pages.
- Mobile viewport for `/q`, storefront and business analytics.

### 12.4 Security tests

- Attempt `/q/:code` with a client-supplied `destinationUrl`; it is ignored.
- Attempt destination change with `javascript:`, `//evil`, `https://evil` and
  path traversal; rejected.
- Attempt business access to another business’s QR and analytics; `403`/empty.
- Attempt duplicate eventKey; no double count.
- Attempt lead creation without consent; rejected.
- Attempt invalid/expired attribution token; event recorded without QR
  attribution.
- Verify no email/phone/name appears in `TrackingEvent` or request logs.
- Verify rate limits return 429 and a safe fallback.
- Verify CSV formula injection is neutralised.

### 12.5 Regression checks

- Phase 2 acceptance routes and item counts unchanged.
- Phase 3 group/business/brand campaigns resolve correctly.
- Campaign performance and business participation numbers remain coherent after
  the `Activity` projection.
- Rotator pointer, scarcity and strategy tests pass.
- Existing `/r` claim/redeem flows still work.
- `prisma migrate diff` is empty.

### 12.6 Acceptance mapping

| Task | Deliverable | Verification |
|---|---|---|
| P4-01 | `QRCode`, `DynamicLink`, history/audit models | Migration + schema parity + unit tests |
| P4-02 | Admin QR list/create/label/assign/artwork | Browser + API test |
| P4-03 | Activate/pause/retire/test actions | State transition tests + browser |
| P4-04 | `/q/:publicCode` resolver with scan recording | API + browser scan |
| P4-05 | Safe fallback for paused/retired/invalid | Security/API tests + browser |
| P4-06 | Destination allowlisting / no open redirect | Security tests |
| P4-07 | Destination change audit | API + AuditLog check |
| P4-08 | Scan/click stats per QR | QR stats API + browser |
| P4-09 | Migrate existing location QR links | Backfill report + admin UI |
| P4-10 | Keep `/r/:locationId` deterministic | Regression browser + API |
| P4-11 | `TrackingEvent` ingestion | Migration + API tests |
| P4-12 | Record all seven required event types | Unit mapping + API/browser |
| P4-13 | Session ID and optional customer ID | Attribution tests |
| P4-14 | Consent state and privacy metadata | Privacy tests + code review |
| P4-15 | Event validation and rate limiting | Security tests |
| P4-16 | `Lead` model and capture flow | ClaimPage + API test |
| P4-17 | `Conversion` model and confirmation | Admin conversion test |
| P4-18 | Migrate historical `Activity` and preserve reports | Backfill + regression |
| P4-19 | Business performance dashboard | Browser + API totals |
| P4-20 | Admin network analytics | Browser + API |
| P4-21 | Breakdowns by item/rotator/campaign/QR | API + browser |
| P4-22 | Date/city/borough/High Street/group/brand filters | API filter tests |
| P4-23 | CSV export | API + file inspection |
| P4-24 | Metric definitions in UI/docs | Browser + doc review |
| P4-25 | Attribution/denominator tests | Unit/integration suite |
| P4-26 | No impressions presented as unique customers | UI copy + report tests |
| P4-27 | External sales only attributed when confirmed | Conversion tests |
| P4-28 | Four QR contexts resolve correctly | Browser/API walkthrough |
| P4-29 | Destination change, code still works, audit | API/browser |
| P4-30 | Scan/click attribution in reports | API/browser |
| P4-31 | Open-redirect/invalid-code security tests | Security suite |
| P4-32 | Product-owner sign-off on metric definitions | Signed acceptance report |

---

## 13. Delivery sequence

### Slice 0 — Confirm decisions and baseline

- Review and accept the defaults in §3.2.
- Capture the current `/h`, `/g`, `/c`, `/b`, `/r` baselines and Phase 2/3 test
  counts.
- Add the Phase 4 feature flags and environment variables.
- Document the metric definitions before writing report queries.

Exit: decisions recorded; no schema or code changes required beyond flags/docs.

### Slice 1 — Schema, migration, backfill and seed

Files:

- `apps/backend/prisma/schema.prisma`
- `apps/backend/prisma/phase4-migration.sql`
- `apps/backend/prisma/phase4-backfill.ts`
- `apps/backend/prisma/seed.ts`
- `apps/backend/package.json`

Exit: migration runs twice; `migrate diff` empty; backfill idempotent; seed
contains QR and analytics fixtures; Phase 2/3 item counts unchanged.

### Slice 2 — Tracking core

Files:

- `src/tracking/*`
- `src/storefront/rotator/rotator.service.ts`
- `src/storefront/rotator/*.controller.ts`
- `src/storefront/storefront.controller.ts`
- `src/storefront/rotator/rotator.service.spec.ts`
- new `tracking.service.spec.ts`

Exit: `TrackingService` is the only writer; `Activity` projection and counters
match; legacy endpoints still work; no PII in metadata.

### Slice 3 — QR service and resolver

Files:

- `src/qr/*`
- `src/common/signed-attribution.ts`
- `src/app.module.ts`
- `src/main.ts` only if a global header/rate-limit config is needed

Exit: create QR, resolve all five destination types, record scans, fallbacks,
signed attribution, artwork SVG/PNG, rate limits.

### Slice 4 — Admin QR API and legacy UI migration

Files:

- `src/qr/admin-qr.controller.ts`
- `src/qr/business-qr.controller.ts`
- `src/qr/qr.dto.ts`
- frontend `AdminQrCodesPage.tsx`, `api/qr.ts`
- `AdminLayout.tsx`, `AdminDashboard.tsx`, `RotatorManager.tsx`,
  `LocationManager.tsx`

Exit: admin can create/change/pause/retire/test/download; existing High Street
QR buttons use managed codes; business visibility API works.

### Slice 5 — Analytics reporting service and APIs

Files:

- `src/analytics/*`
- `src/dashboard/analytics/*`
- `src/campaigns/campaigns.service.ts`
- `src/business/business.service.ts`

Exit: overview, timeseries, breakdown and export APIs; business scoping; metric
tests; Activity fallback remains.

### Slice 6 — Public, business and admin frontend

Files:

- `QrResolverPage.tsx`, `OfferDetailPage.tsx`
- `StorefrontPage.tsx`, `CTAButton.tsx`, `ClaimPage.tsx`, `RedeemPage.tsx`
- `src/api/storefront.ts`, `src/api/tracking.ts`, `src/api/analytics.ts`
- `src/main.tsx`
- `AdminAnalyticsPage.tsx`, `QrCodesPage.tsx`,
  `dashboard/AnalyticsPage.tsx`, `ParticipationPage.tsx`
- `DashboardLayout.tsx`

Exit: `/q` and `/offer` work; views/clicks/leads/redemptions recorded; business
and admin reports render; mobile layouts pass.

### Slice 7 — Leads, conversions, CSV and privacy

Files:

- Lead/conversion admin endpoints and UI
- `src/analytics/csv.util.ts`
- prune scripts
- consent handling in `ClaimPage.tsx`

Exit: consenting leads; confirmed conversions; CSV; no PII leakage; retention
scripts documented.

### Slice 8 — Verification, documentation and sign-off

Files:

- `docs/mcomlinks-rebuild/16-phase-4-implementation.md`
- `docs/mcomlinks-rebuild/17-phase-4-acceptance-report.md`
- `docs/mcomlinks-rebuild/02-rebuild-context-roadmap-and-todo.md`
- `docs/mcomlinks-rebuild/07-rebuild-session-log.md`

Exit: all P4 checks pass; evidence recorded; product owner signs metric
definitions; Phase 4 marked complete.

---

## 14. Phase 4 task checklist

### QR and dynamic links

- [ ] **P4-01** Add `QRCode`, `DynamicLink` and destination-history/audit models.
- [ ] **P4-02** Add Admin QR list, create, label, assign destination and artwork download.
- [ ] **P4-03** Add activate, pause, retire and test-destination actions.
- [ ] **P4-04** Implement `/q/:publicCode` resolver with scan recording.
- [ ] **P4-05** Implement safe fallback for paused/retired/invalid codes.
- [ ] **P4-06** Enforce destination allowlisting and prevent open redirects.
- [ ] **P4-07** Audit every destination change with actor and before/after.
- [ ] **P4-08** Add scan and click statistics per QR code.
- [ ] **P4-09** Migrate existing location QR links to managed QR records.
- [ ] **P4-10** Keep `/r/:locationId` as a deterministic legacy redirect.

### Event tracking

- [ ] **P4-11** Add `TrackingEvent` model and ingestion endpoint(s).
- [ ] **P4-12** Record `QR_SCAN`, `IMPRESSION`, `OFFER_VIEW`, `CLICK`, `LEAD`, `REDEMPTION` and `CONVERSION`.
- [ ] **P4-13** Add session ID handling and optional customer ID.
- [ ] **P4-14** Add consent state and privacy-safe metadata.
- [ ] **P4-15** Add event validation and rate limiting.
- [ ] **P4-16** Add `Lead` model and capture flow where required.
- [ ] **P4-17** Add `Conversion` model and integration/confirmation mechanism.
- [ ] **P4-18** Migrate historical `Activity` rows where practical and preserve legacy reporting.

### Reporting

- [ ] **P4-19** Build business performance dashboard with impressions, views, clicks, leads and confirmed sales.
- [ ] **P4-20** Build admin network analytics with all required filters.
- [ ] **P4-21** Add breakdowns by item, rotator, campaign and QR code.
- [ ] **P4-22** Add date-range and city/borough/high-street/group/brand filters.
- [ ] **P4-23** Add CSV export.
- [ ] **P4-24** Add clear metric definitions in the UI and docs.
- [ ] **P4-25** Add tests for attribution and denominator correctness.
- [ ] **P4-26** Verify no impressions are presented as unique customers.
- [ ] **P4-27** Verify external sales are only shown as attributed when a confirmation mechanism exists.

### Phase 4 verification

- [ ] **P4-28** Scan a High Street QR, a group QR, a business campaign QR and a brand QR; verify each resolves correctly.
- [ ] **P4-29** Change a destination and verify the physical QR still works and the change is audited.
- [ ] **P4-30** Verify scan and click attribution in reports.
- [ ] **P4-31** Verify open-redirect and invalid-code security tests.
- [ ] **P4-32** Obtain product owner sign-off on analytics definitions.

---

## 15. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Double counting between `Activity` and `TrackingEvent` | Inflated reports | One `TrackingService`; reports read one canonical table; counters updated once; backfill uses unique `legacyActivityId` |
| Legacy dashboards break while reports move | Business/admin confusion | Keep `Activity` projection; `FEATURE_ANALYTICS_V2` fallback; regression tests |
| Resolver becomes an open redirect | Security incident | Internal path allowlist; target validated from DB; no client URLs; security tests |
| QR scan and impression are confused | Misleading product metrics | Separate event types; definitions in UI; P4-26 test |
| PII leaks into URLs/logs | Privacy breach | Lead-only PII; POST bodies; token without PII; hashed IP/UA; log review |
| `ClaimPage` GET tracking remains in use | Data leakage and lost events | Replace with `POST /public/leads`; keep a temporary compatibility shim only for old clients |
| Destination changes break printed material | Customer-facing 404 | Stable `publicCode`; versioned link; audit; test after change |
| Business sees another business’s QR/analytics | Data leak | Derived visibility plus explicit assignment; scope intersection tests |
| Rate limits are per-instance | Abuse in multi-instance deployments | Document Phase 6 shared-store follow-up; keep conservative limits |
| Reporting queries are slow | Poor admin UX | Indexes; groupBy; pagination; measure before adding aggregates |
| External conversions are overstated | Commercial mistrust | Only confirmed `Conversion` rows; source/status visible; P4-27 |
| Agent/AM filter is expected but unavailable | Feature gap | Document D10 boundary; return a clear unsupported error; defer to Affiliates integration |
| QR image service becomes a third-party dependency | Outage/privacy | Generate locally with `qrcode`; public artwork route |
| Old `/r` links break | Printed material fails | Keep `/r` engine and canonicalise only the browser URL |

---

## 16. Definition of done

Phase 4 is complete when:

- `phase4-migration.sql` is applied, idempotent and schema-parity clean.
- `db:backfill-phase4` is idempotent and reports no orphaned references.
- `TrackingService` is the only writer of canonical events and legacy projection.
- A High Street, group, business campaign, brand campaign and offer QR all
  resolve correctly.
- Changing a destination leaves the printed code working and produces an audit
  row.
- Paused, retired, invalid and inactive-target codes show safe fallbacks.
- No open redirect is possible from the resolver.
- Impressions, views, scans, clicks, leads, redemptions and confirmed sales are
  separately recorded and defined.
- Business and Admin dashboards show the required metrics and filters.
- CSV export works and is injection-safe.
- Leads require consent and PII is not present in `TrackingEvent`.
- Phase 2 and Phase 3 routes, rotator behaviour and campaign counts still pass.
- Automated tests cover QR, tracking, attribution, reporting denominators,
  privacy and open-redirect protection.
- The browser acceptance pass covers admin, business, public and mobile.
- Product owner signs off the metric definitions (P4-32).
- Implementation and acceptance records are added as
  `16-phase-4-implementation.md` and `17-phase-4-acceptance-report.md`.

---

## 17. Immediate next step

Do not start with UI work. Start with the two foundations:

1. Confirm the Phase 4 defaults in §3.2, especially the resolver boundary,
   canonical `TrackingEvent` model, conversion scope, retention and the
   Affiliates/agent boundary.
2. Execute Slice 0 + Slice 1: record the decisions, add the Phase 4 schema,
   migration, indexes, backfill and seed fixtures, then verify migration parity
   and idempotency before touching the rotator or dashboards.

No application code has been changed by this plan.
