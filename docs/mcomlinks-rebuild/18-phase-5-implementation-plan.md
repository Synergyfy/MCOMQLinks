# Phase 5 — Customer Accounts and Operational Improvements Implementation Plan

- **Status:** ✅ Implemented — 2026-12-03 (see [`19-phase-5-implementation.md`](./19-phase-5-implementation.md) and [`20-phase-5-acceptance-report.md`](./20-phase-5-acceptance-report.md))
- **Date:** 2026-12-03
- **Scope:** Phase 5 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Prior evidence:** [`16-phase-4-implementation.md`](./16-phase-4-implementation.md) · [`17-phase-4-acceptance-report.md`](./17-phase-4-acceptance-report.md)
- **Product requirements:** [`01-product-storyline-and-functional-requirements.md`](./01-product-storyline-and-functional-requirements.md) · [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Decisions:** [`03-phase-0-decisions.md`](./03-phase-0-decisions.md) · [`06-ecosystem-boundaries.md`](./06-ecosystem-boundaries.md)

---

## 1. Goal

Add an **optional** customer account layer on top of the public storefront and
finish the operational support surfaces that were deliberately deferred from
Phases 1–4.

Phase 5 must prove:

- A customer can browse every public rotator, campaign, offer, QR destination
  and redemption flow **without registering**.
- A customer who chooses to register can save offers, revisit them, follow
  businesses and groups, see a coupon wallet, view redemptions and return to
  their activity without rescanning physical QR codes.
- Customer identity and customer data are scoped to the authenticated customer
  and are never exposed to another customer, a business or an admin beyond the
  documented support/audit surfaces.
- A coupon redemption is recorded once, respects `maxRedemptions` and
  `perCustomerLimit`, and remains distinct from a confirmed sale
  (`Conversion`).
- Consent is explicit, versioned and auditable; analytics, marketing and account
  communication purposes are separate choices.
- A customer can export and delete their account data, and the result is
  auditable.
- Businesses can raise and follow support conversations with 247GBS operations,
  and admins can answer them. This is **not** a local Agent/Account Manager
  workspace.
- Admin operations have visibility of expiring content, empty rotators, overdue
  approvals and support queues.
- Advanced campaign analytics add funnel, coupon-redemption, save/follow and
  returning-customer views without changing Phase 4 metric definitions.
- Phase 2/3/4 public routes, tracking, reporting and business/admin dashboards
  keep working throughout.

Phase 5 does **not** implement a local Agent or Account Manager dashboard. D9
and D10 remain in force: those identities live in 247GBS Affiliates and are
integrated through `INT-01`.

---

## 2. Current-state audit

### 2.1 What already exists

| Area | Current implementation |
|---|---|
| Public storefront | `/h/:slug`, `/g/:slug`, `/c/:slug`, `/b/:slug`, legacy `/r/:locationId`, `/q/:code`, `/offer/:promotionalItemId`, `/claim/:offerId`, `/redeem/:offerId` |
| Public browsing | Registration-free. `StorefrontPage`, `OfferDetailPage`, `CTAButton`, `ClaimPage`, `RedeemPage` work anonymously |
| Tracking | Canonical `TrackingEvent` with `sessionId`, optional `customerId`, consent state and signed attribution; `Activity` remains a compatibility projection |
| Tracking client | `src/api/tracking.ts` creates a session ID, stores QR attribution, and posts `CLICK`, `OFFER_VIEW`, `REDEMPTION` and `SAVE`-capable events |
| Coupons | `Coupon` model exists per `PromotionalItem`, with `code`, `maxRedemptions`, `perCustomerLimit` and `terms` |
| Redemption display | `RedeemPage` shows the coupon code and instructions and records a canonical `REDEMPTION` tracking event |
| Notifications | `Notification` model, `NotificationsService` (in-app plus feature-flagged email webhook) and `GET/PATCH /notifications` |
| Support | `SupportMessage` model and a business-only `/dashboard/support/messages` endpoint; no threads, statuses, admin replies or notifications |
| Audit | `AuditLog` model and admin-only `GET /admin/audit-logs` |
| Reporting | Phase 4 `ReportingService` with overview, timeseries, breakdown, CSV, leads and conversions; `advancedAnalytics` entitlement exists |
| Roles | `USER_ROLES.CUSTOMER` constant exists but is reserved; `RolesGuard` and `ProtectedRoute` already understand role lists |
| Business dashboard | Overview, products/services, promotions, participation, campaigns, QR codes, analytics, billing, settings |
| Admin dashboard | Businesses, approvals, campaign requests, groups, campaigns, brands, QR codes, analytics, audit, rotators, plans, CMS |

### 2.2 What is missing or unsafe

| Gap | Evidence | Impact |
|---|---|---|
| Customer login is blocked | `ALLOWED_LINKS_ROLES = ['BUSINESS']` and `mapCentralRole()` return only `BUSINESS` in `src/mcom/central/central.service.ts` | A CHS consumer is rejected before a local user exists |
| SSO can merge identities by email | `linkUserFromCentral()` matches `mcomUserId` **or** `email` | A CHS customer whose email matches a business user could be attached to that business user or have its role overwritten; this is a security prerequisite |
| No customer profile | `schema.prisma` has no `CustomerProfile` | No place to store display name, consent or account status separate from `BusinessProfile` |
| No saved offers | No `SavedOffer` model or endpoint | Customers cannot revisit an offer without rescanning |
| No follows | No customer ↔ business/group follow model | “Followed Businesses” and “My Groups” cannot be built |
| No customer coupon wallet | `Coupon` exists, but there is no customer-owned redemption or wallet record | “My Coupons” and “My Redemptions” cannot be scoped to a customer |
| Coupon limits are not enforced | `maxRedemptions` and `perCustomerLimit` are stored but never checked | A customer can redeem repeatedly; global inventory can be exceeded |
| `customerId` is modelled but unused | `TrackingEvent.customerId` exists; public tracking never sets it | “My QR Activity” cannot be produced and customer attribution is lost |
| Consent is event-level only | `TrackingEvent.consentState` exists; no customer consent record | No auditable account-level analytics/marketing choice; export/delete evidence is weak |
| No privacy UX | No privacy page, consent banner, export or delete flow | Phase 5 cannot claim compliance or P5-19 |
| Notifications have no UI | `Notification` is API-only; `core.ts` exposes `notifications.list` but no page uses it | Businesses and customers cannot see operational messages |
| Support is a single stream | `SupportMessage` has no `threadId`; `sender` is `user \| agent`; no admin reply endpoint | The removed agent chat cannot be replaced by a safe support desk |
| No expiry reminders | `PlanExpiryService` only computes dates; no scheduler or reminder job | P5-16 cannot be delivered |
| No operational alerts | No zero-content, overdue approval or support-queue query | P5-17 cannot be delivered |
| Business audit is admin-only | `GET /admin/audit-logs` is `@Roles('ADMIN')` | P5-18 has no business-facing read-only view |
| Advanced analytics is not customer-aware | `REPORT_DIMENSIONS` has no coupon/save/follow/funnel concepts | P5-15 cannot report the new behaviour |
| Frontend has no customer surface | `main.tsx` has no `/account` routes; `ProtectedRoute` always redirects to `/login`; `apiClient` 401 redirects to `/login` | Customers would land on the business SSO screen |
| Seed has no customer fixture | `prisma/seed.ts` seeds admin and businesses only | Browser acceptance of P5-21 to P5-26 is not reproducible |
| Admin dashboard still labels Phase 5 as future | `AdminDashboard.tsx` placeholder “Phase 5 — saved offers, coupons and customer dashboard” | The sign-off surface would be stale |

### 2.3 Constraints we must preserve

- Public browsing remains registration-free (D6). A login prompt may appear only
  when a customer chooses a personal feature (save, follow, wallet, activity).
- `BUSINESS` remains the only role with a `BusinessProfile`; `CUSTOMER` never
  receives one and never reaches `/dashboard/*` or `/admin/*`.
- `ADMIN` remains the only password-login role unless a separate local-customer
  decision is approved. A dev-only customer login may exist for local
  acceptance; it must be impossible in production.
- Schema changes remain additive, hand-written SQL, idempotent, and validated
  with `prisma migrate diff`; never `prisma db push`.
- Phase 2/3/4 response shapes, rotator behaviour, QR resolution and tracking
  contracts must not regress.
- No email addresses, phone numbers, raw IPs or user agents in URLs, tracking
  metadata or analytics exports.
- Customer analytics shown to businesses/admins must be aggregate. Individual
  customer activity is visible to the customer (and to admins only for support
  or legal operations with an audit trail).
- Existing `advancedAnalytics` gating remains the entitlement source. Phase 5
  adds no new paid plan.
- Agents and Account Managers stay outside MCOM Links (D10). Any AM/Agent
  performance surface is `INT-01`, not a local Phase 5 feature.

---

## 3. Decisions

### 3.1 Locked decisions inherited from Phase 0

| ID | Decision | Effect on Phase 5 |
|---|---|---|
| D6 | Public browsing requires no registration | Save/follow/wallet/activity are opt-in; storefront and QR routes never gate on auth |
| D9 | Only `BUSINESS` may authenticate via CHS; admins use local login | **Must be amended by D11** to admit `CUSTOMER` through a distinct consumer path; business-only enforcement stays for business endpoints |
| D10 | Agents, Account Managers and affiliates live in 247GBS Affiliates | P5-12 becomes a support desk, not AM/Agent messaging; P5-13/P5-14 are deferred to `INT-01` |
| D7 | High Street, Group, Business Campaign and Brand are distinct contexts | Follows and saved offers preserve the originating context; no cross-context fallback |
| D8 | QR codes resolve only through the controlled resolver | Customer activity references `qrCodeId`/`dynamicLinkId`; no raw destinations are trusted |

### 3.2 New decisions required before implementation

These are written as proposed defaults so implementation can start once accepted.
They are **not** silently assumed.

| # | Decision | Proposed default |
|---|---|---|
| D11 | Customer identity source | CHS consumer SSO, local role `CUSTOMER`, separate consumer intent on `/auth/mcom/login?intent=customer`; no production email/password customer login |
| D12 | Identity collision rule | Match SSO users by `mcomUserId` first. Match by email only for a legacy user of the **same** role with no `mcomUserId`. Reject and audit any cross-role email collision |
| D13 | Customer PII minimisation | Store display name and avatar URL only. Email stays on `User`. No phone, address or date of birth. Consent is append-only |
| D14 | Support boundary | P5-12 is a business ↔ 247GBS support desk, handled by admins. No local Agent/AM identity, assignment or performance reporting. P5-13/P5-14 move to `INT-01` |
| D15 | Redemption semantics | `CouponRedemption` records a customer redemption. `Conversion` remains a confirmed sale. A redemption never becomes a sale without an explicit conversion record |
| D16 | Notification channels | In-app always; email only when `FEATURE_EMAIL_NOTIFICATIONS=true` and the relevant purpose consent is granted. `Notification.dedupeKey` prevents duplicate reminders |
| D17 | Retention and deletion | Tracking 24 months, leads 24 months, audit 7 years, account data until deletion. Deletion removes the customer identity and detaches `customerId` from historical events instead of destroying aggregate counters |
| D18 | Dev-only login | A seeded customer may log in locally only when `NODE_ENV !== 'production'` **and** `FEATURE_CUSTOMER_DEV_LOGIN=true`; production returns 404 |
| D19 | Customer email/consent defaults | Analytics and marketing default to **denied**; account communication defaults to granted. The customer can change each independently |
| D20 | Customer data export format | JSON download plus a CSV of redemptions; no IP hashes, no user-agent hashes, no other customers’ data |

**Blocking question:** Is the CHS consumer registration/SSO flow available? If
it is not, Phase 5 customer accounts must ship behind
`FEATURE_CUSTOMER_ACCOUNTS=false` until it is. A local email/password fallback
requires its own approved decision and verification flow; it is not implied by
this plan.

---

## 4. Target domain model

### 4.1 New models

#### `CustomerProfile`

One per customer `User`. Never created for `BUSINESS` or `ADMIN`.

```prisma
model CustomerProfile {
  id              String   @id @default(uuid())
  userId          String   @unique
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  chsCustomerId   String?  @unique
  displayName     String?
  avatarUrl       String?
  status          String   @default("active") // active | suspended | deleted
  analyticsOptIn  Boolean  @default(false)
  marketingOptIn  Boolean  @default(false)
  accountOptIn    Boolean  @default(true)
  lastLoginAt     DateTime?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  savedOffers     SavedOffer[]
  businessFollows CustomerBusinessFollow[]
  groupFollows    CustomerGroupFollow[]
  consents        CustomerConsent[]

  @@index([status])
}
```

#### `SavedOffer`

A customer’s bookmark of a promotional item. Saving is idempotent.

```prisma
model SavedOffer {
  id                String           @id @default(uuid())
  customerId        String
  customer          CustomerProfile  @relation(fields: [customerId], references: [id], onDelete: Cascade)
  promotionalItemId String
  promotionalItem   PromotionalItem  @relation(fields: [promotionalItemId], references: [id], onDelete: Cascade)
  createdAt         DateTime         @default(now())

  @@unique([customerId, promotionalItemId])
  @@index([customerId, createdAt])
  @@index([promotionalItemId])
}
```

#### `CustomerBusinessFollow`

```prisma
model CustomerBusinessFollow {
  id         String          @id @default(uuid())
  customerId String
  customer   CustomerProfile @relation(fields: [customerId], references: [id], onDelete: Cascade)
  businessId String
  business   BusinessProfile @relation(fields: [businessId], references: [id], onDelete: Cascade)
  createdAt  DateTime        @default(now())

  @@unique([customerId, businessId])
  @@index([customerId, createdAt])
  @@index([businessId])
}
```

#### `CustomerGroupFollow`

```prisma
model CustomerGroupFollow {
  id         String          @id @default(uuid())
  customerId String
  customer   CustomerProfile @relation(fields: [customerId], references: [id], onDelete: Cascade)
  groupId    String
  group      Group           @relation(fields: [groupId], references: [id], onDelete: Cascade)
  createdAt  DateTime        @default(now())

  @@unique([customerId, groupId])
  @@index([customerId, createdAt])
  @@index([groupId])
}
```

#### `CouponRedemption`

Append-only history. Scalar IDs are intentional so historical redemptions stay
readable if content is later archived or deleted. This mirrors the Phase 4
tracking rule.

```prisma
model CouponRedemption {
  id                String   @id @default(uuid())
  customerId        String?
  couponId          String
  promotionalItemId String
  code              String
  status            String   @default("recorded") // recorded | voided
  source            String   @default("CUSTOMER") // CUSTOMER | PUBLIC | ADMIN
  idempotencyKey    String?
  trackingEventId   String?  @unique
  redeemedAt        DateTime @default(now())
  voidedAt          DateTime?
  voidedById        String?
  metadata          String?
  createdAt         DateTime @default(now())

  @@unique([customerId, idempotencyKey])
  @@index([customerId, redeemedAt])
  @@index([couponId, customerId])
  @@index([promotionalItemId, redeemedAt])
  @@index([status, redeemedAt])
}
```

#### `CustomerConsent`

Append-only consent history. The latest row per `(customerId, purpose)` is the
current state; `CustomerProfile.analyticsOptIn` etc. are a fast-read projection.

```prisma
model CustomerConsent {
  id         String          @id @default(uuid())
  customerId String
  customer   CustomerProfile @relation(fields: [customerId], references: [id], onDelete: Cascade)
  purpose    String          // analytics | marketing | account
  state      String          // granted | denied | withdrawn
  version    String
  source     String          // registration | account | storefront | admin
  createdAt  DateTime        @default(now())

  @@index([customerId, purpose, createdAt])
}
```

#### `SupportThread`

A business ↔ 247GBS support conversation. There is no agent identity here.

```prisma
model SupportThread {
  id            String          @id @default(uuid())
  businessId    String
  business      BusinessProfile @relation(fields: [businessId], references: [id], onDelete: Cascade)
  subject       String
  status        String          @default("open") // open | waiting_business | waiting_support | resolved
  lastMessageAt DateTime        @default(now())
  createdById   String?
  resolvedAt    DateTime?
  createdAt     DateTime        @default(now())
  updatedAt     DateTime        @updatedAt

  messages      SupportMessage[]

  @@index([businessId, status])
  @@index([status, lastMessageAt])
}
```

### 4.2 Existing model changes

| Model | Change | Reason |
|---|---|---|
| `User` | Add `customerProfile CustomerProfile?` relation | One-to-one customer identity |
| `PromotionalItem` | Add `savedBy SavedOffer[]` relation | Prisma back-relation only |
| `BusinessProfile` | Add `customerFollows CustomerBusinessFollow[]`, `supportThreads SupportThread[]` | Back-relations only |
| `Group` | Add `customerFollows CustomerGroupFollow[]` | Back-relation only |
| `SupportMessage` | Add `threadId String?`, `authorRole String?`, `readAt DateTime?`; add index `(threadId, createdAt)` and `(userId, createdAt)` | Threaded support; keep `sender`/`time` for legacy rows |
| `Notification` | Add `dedupeKey String? @unique`; add index `(type, createdAt)` | Idempotent reminders; customer/business notifications |
| `Lead` | Add `customerId String?` + index `(customerId, createdAt)` | Correlate an identified lead without changing anonymous leads |
| `Conversion` | Add `customerId String?` + index `(customerId, occurredAt)` | Customer redemption/confirmed-sale history |
| `TrackingEvent` | Start writing `customerId` when authenticated and consented; add index `(customerId, occurredAt)` and `(customerId, eventType, occurredAt)` | “My QR Activity” and returning-customer analytics without a table scan |

### 4.3 Invariants

- A `CUSTOMER` user has a `CustomerProfile` and **no** `BusinessProfile`.
- A `BUSINESS` user has a `BusinessProfile` and **no** `CustomerProfile`.
- `SavedOffer` and follow rows are unique per customer and target.
- `CouponRedemption.customerId` is null for anonymous public redemptions and set
  only for authenticated customers.
- A redemption is counted only when `status='recorded'`; voided rows remain for
  audit.
- A coupon cannot be redeemed beyond `maxRedemptions` (global) or
  `perCustomerLimit` (identified customer). The limit checks and insert happen
  in one transaction.
- A `CouponRedemption` never creates a `Conversion` automatically.
- Consent rows are never updated; a new row records each change.
- Support threads belong to exactly one business and contain only that
  business’s messages.
- Admin support replies and customer exports/deletions are audit-logged.

### 4.4 Entity ownership

| Entity | Owned / scoped by | Who may read |
|---|---|---|
| `CustomerProfile` | `CustomerProfile.userId = JWT sub` | Self; `ADMIN` for support/legal |
| `SavedOffer` | `SavedOffer.customerId` | Self only |
| Follows | `customerId` | Self only |
| `CouponRedemption` | `customerId` | Self; business/admin in aggregate only |
| `CustomerConsent` | `customerId` | Self; `ADMIN` audit |
| `SupportThread` | `businessId` | That business; `ADMIN` |
| Customer `Notification` | `Notification.userId` | Self |

---

## 5. Customer identity and access

### 5.1 CHS consumer SSO path

Extend the existing SSO without creating a second OAuth implementation.

1. `GET /auth/mcom/login?intent=customer` validates
   `FEATURE_CUSTOMER_ACCOUNTS` and stores
   `{ intent, expiresAt }` in the CSRF state store.
2. `POST /auth/mcom/callback` consumes the state and calls
   `linkUserFromCentral(userInfo, tokenSet, intent)`.
3. `ALLOWED_LINKS_ROLES` becomes `['BUSINESS', 'CUSTOMER']`, but the role branch
   is explicit:
   - `BUSINESS`: existing path. Upsert `BusinessProfile`, sync CHS business
     fields, preserve the links-package gate.
   - `CUSTOMER`: **never** upsert or sync a `BusinessProfile`, never evaluate
     links-package permissions, and never grant `permissions.canAccess_links`.
     Upsert `CustomerProfile` with `chsCustomerId = userInfo.sub`.
   - Any other CHS role: reject as today.
4. JWT payload stays `{ sub, email, role }`. `JwtStrategy` already reloads the
   user, so role changes take effect without a new token shape.
5. The frontend callback routes `CUSTOMER` to `/account`, `BUSINESS` to
   `/dashboard`, `ADMIN` to `/admin`.

### 5.2 Identity matching fix (prerequisite)

Current code:

```ts
const existing = await this.prisma.user.findFirst({
  where: { OR: [{ mcomUserId: userInfo.sub }, { email }] },
});
```

This must change before customers are admitted:

1. Look up by `mcomUserId` first.
2. If found, require the stored role to match the incoming role. If not, reject
   with `ForbiddenException` and write an `AuditLog` entry. Do not silently
   change a `BUSINESS` user into a `CUSTOMER` or vice versa.
3. If not found by `mcomUserId`, look up by email. Link only when the stored
   user has the same role and no `mcomUserId`.
4. If the email belongs to a different role, reject with a support-safe message
   and audit the collision. Do not merge identities.
5. Customers are only matched by `mcomUserId` once provisioned; email is a
   one-time legacy bridge, not an ongoing merge key.

This is a Phase 5 security fix and must land in Slice 2 before any customer
route is enabled.

### 5.3 Guards and scope

- New `CustomerScopeService`:
  - `resolveCustomerId(userId)` returns `CustomerProfile.id` or throws
    `NotFoundException`.
  - `assertCustomer(user)` checks `role === 'CUSTOMER'` and a non-deleted
    profile.
  - Never accept `customerId` from the request body or query string.
- Customer controllers use `@UseGuards(JwtAuthGuard, RolesGuard)` and
  `@Roles('CUSTOMER')`.
- Businesses keep `@Roles('BUSINESS')`; admins keep `@Roles('ADMIN')`.
- `BusinessScopeService` continues to reject `CUSTOMER` explicitly.
- `RolesGuard`, `ProtectedRoute` and `apiClient` become role-aware:
  - unauthenticated customer feature → `/customer/login?next=...`
  - 401 from an API call → redirect to the login route for the stored role,
    not always `/login`.

### 5.4 Public tracking with optional identity

`TrackingEvent.customerId` is only written when all of these are true:

1. A valid JWT is present on the public tracking request.
2. The user’s role is `CUSTOMER` and the profile is `active`.
3. `analyticsOptIn` is true.
4. The event is not a marketing-only action.

Implementation:

- Add an `OptionalJwtAuthGuard` (does nothing when no token; validates and
  attaches `req.user` when a token is present).
- Public tracking controllers use it and pass `req.user?.id` to the tracking
  service.
- `TrackingService` resolves the customer profile and sets `customerId`. It must
  never trust a client-supplied `customerId`.
- Keep `consentState`/`consentVersion` on the event as today.
- If the customer logs in after anonymous activity, offer an explicit opt-in on
  the account page to link the current `sessionId`’s recent anonymous events
  (bounded to the current session, never the whole device history).

---

## 6. Customer API surface

All routes below are under the global API prefix and require
`@Roles('CUSTOMER')` unless stated otherwise.

### 6.1 Profile and account

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/customer/me` | Profile, consent flags, counts (saved, follows, coupons, redemptions) |
| `PATCH` | `/customer/me` | Display name, avatar URL, account communication opt-in |
| `GET` | `/customer/consent` | Current consent state plus recent history |
| `PUT` | `/customer/consent` | Purpose-scoped consent change; writes a new `CustomerConsent` row |
| `GET` | `/customer/data-export` | JSON export of the customer’s own data; audit-logged |
| `DELETE` | `/customer/me` | Delete/anonymise the account; audit-logged |

`PATCH /customer/me` accepts only `displayName`, `avatarUrl` and
`accountOptIn`. It never accepts `role`, `status`, `customerId`, email or
`chsCustomerId`.

### 6.2 Saved offers

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/customer/saved-offers` | Paginated saves with item status, business, coupon and expiry |
| `POST` | `/customer/saved-offers/:promotionalItemId` | Idempotent save; returns existing row if already saved |
| `DELETE` | `/customer/saved-offers/:promotionalItemId` | Idempotent unsave |
| `POST` | `/customer/saved-offers/:promotionalItemId/track` | Optional `SAVE`/`UNSAVE` tracking event; server derives customer and item |

Save rules:

- Only an approved, non-archived `PromotionalItem` may be newly saved.
- An item that later expires remains in the saved list with `status=expired` so
  the customer can see why it is unavailable.
- Saving does not require the item to be in a rotator currently displayed.

### 6.3 Follows

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/customer/follows` | Followed businesses and groups with counts |
| `POST` | `/customer/follows/businesses/:businessId` | Idempotent follow |
| `DELETE` | `/customer/follows/businesses/:businessId` | Idempotent unfollow |
| `POST` | `/customer/follows/groups/:groupId` | Idempotent follow |
| `DELETE` | `/customer/follows/groups/:groupId` | Idempotent unfollow |

Rules:

- Only `active` businesses and `active` groups may be newly followed.
- Following a business does not grant access to private business data.
- Following a group does not bypass group membership or approval rules; it only
  affects the customer’s discovery feed.
- The followed-business feed uses approved public items only.

### 6.4 Discover

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/customer/discover` | Paged approved offers, optionally prioritising followed businesses/groups; never hides public offers |

Reuse the Phase 2/3 public item mapping. Do not duplicate rotator eligibility
logic. “Discover” is a customer convenience view, not a new rotator.

### 6.5 Coupon wallet and redemptions

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/customer/coupons` | Wallet: coupons from saved offers, followed businesses/groups and prior redemptions |
| `POST` | `/customer/coupons/:couponId/redeem` | Record a redemption; requires `Idempotency-Key` or body `idempotencyKey` |
| `GET` | `/customer/redemptions` | Paginated redemption history with item, business, code and status |

Wallet derivation:

- Include coupons on approved/live items that are saved, owned by a followed
  business, or part of a followed group’s approved public campaign.
- Include previously redeemed coupons so the customer can revisit instructions.
- Exclude expired, archived, paused or rejected items from “available”; show
  them in a separate “expired” section with the reason.
- Compute `remainingGlobal` and `remainingForCustomer` in the response. Never
  expose another customer’s redemption count.
- A coupon redeemed through the anonymous `/redeem/:offerId` page stays
  anonymous in `TrackingEvent`; it appears in the wallet only after the customer
  logs in and explicitly links the session (if consent allows).

Redemption transaction:

1. Resolve the customer from the JWT.
2. Lock/read the `Coupon` and `PromotionalItem`; verify approved status, dates
   and business subscription eligibility.
3. Check global `maxRedemptions` against `COUNT(CouponRedemption WHERE
   couponId AND status='recorded')`.
4. Check `perCustomerLimit` against the customer’s recorded redemptions.
5. Insert `CouponRedemption` with `idempotencyKey` and a canonical
   `REDEMPTION` `TrackingEvent` (customerId set when consented).
6. Return the code, instructions, limits and `redemptionId`.
7. On a duplicate idempotency key, return the original redemption instead of
   creating another.

`Conversion` is **not** created here. A business/admin must still confirm a sale
through the Phase 4 conversion workflow.

### 6.6 Activity and notifications

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/customer/activity` | Paged QR/offer activity from `TrackingEvent WHERE customerId = me`, grouped by day and context |
| `GET` | `/notifications` | Existing endpoint; customer sees only their own rows |
| `PATCH` | `/notifications/:id/read` | Existing endpoint |
| `PATCH` | `/notifications/read-all` | Existing endpoint |

Activity response must:

- Omit `ipHash`, `userAgentHash` and raw metadata.
- Include item title, business display name, context type, QR label (if any),
  event type and timestamp.
- Respect `analyticsOptIn`; if denied, return an empty-state explanation and a
  link to the consent page.
- Never expose another customer’s activity or a business’s private data.

### 6.7 Customer notifications

Reuse `NotificationsService`. Add customer types:

- `customer_welcome`
- `saved_offer_expiring`
- `coupon_expiring`
- `redemption_recorded`
- `followed_business_new_offer`
- `account_export_ready`
- `account_deletion_scheduled`

Email delivery is gated by `FEATURE_EMAIL_NOTIFICATIONS` and the relevant
consent purpose. Marketing notifications require `marketingOptIn`.

---

## 7. Admin and business API surface

### 7.1 Admin customers

`@Roles('ADMIN')` under `/admin/customers`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/admin/customers` | Paged list with masked email, status, saved/follow/redemption counts |
| `GET` | `/admin/customers/:id` | Detail: profile, consent history, redemptions, support notes, audit trail |
| `PATCH` | `/admin/customers/:id/status` | Suspend/restore; reason required and audited |
| `DELETE` | `/admin/customers/:id` | Admin-initiated deletion with reason; same anonymisation as self-delete |
| `POST` | `/admin/customers/:id/export` | Generate the same export as the customer, audited |

The list must not expose raw activity payloads, IP hashes or other customers’
data. Email addresses may be masked in the list and fully visible only on detail
if support requires it.

### 7.2 Support desk

Business endpoints (`@Roles('BUSINESS')`):

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/dashboard/support/threads` | Business’s threads with status and last message |
| `POST` | `/dashboard/support/threads` | Create a thread with subject and first message |
| `GET` | `/dashboard/support/threads/:id` | Thread with messages; only the owning business |
| `POST` | `/dashboard/support/threads/:id/messages` | Business reply; sets `waiting_support` |
| `PATCH` | `/dashboard/support/threads/:id/resolve` | Business marks resolved if desired |

Admin endpoints (`@Roles('ADMIN')`):

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/admin/support/threads` | Queue filtered by status, business, age |
| `GET` | `/admin/support/threads/:id` | Thread detail |
| `POST` | `/admin/support/threads/:id/messages` | Support reply; sets `waiting_business` |
| `PATCH` | `/admin/support/threads/:id/status` | Change status with reason; audited |

Rules:

- `SupportMessage.sender` remains for legacy rows; new messages set
  `authorRole` to `business` or `support`.
- Admins never impersonate an agent or expose an agent identity. The UI label is
  “247GBS Support”.
- Replies notify the other party through `NotificationsService`.
- Support threads are not visible to other businesses.

### 7.3 Operational alerts and reminders

Admin endpoints (`@Roles('ADMIN')`):

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/admin/operations/alerts` | Zero-content rotators, expiring campaigns/items, overdue approvals, support queue, expiring subscriptions |
| `GET` | `/admin/operations/reminders` | Preview pending reminders and dedupe keys |
| `POST` | `/admin/operations/reminders/run` | Manually run the reminder job (dev/ops use; audited) |

Reminder job (`OperationsReminderService`):

- Runs from a CLI script (`pnpm --filter backend db:send-reminders`) and/or an
  opt-in scheduler. A scheduler dependency is not required for the first slice;
  an external cron can call the CLI.
- Default lead times: content/campaign expiry 14 and 3 days; subscription expiry
  30 and 7 days; support waiting over 24 hours; approvals older than 2 business
  days.
- Uses `Notification.dedupeKey` such as
  `content-expiry:<itemId>:14d` and `support-waiting:<threadId>:24h`.
- Business recipients only receive their own notifications; admins receive
  operational summaries.

### 7.4 Business audit

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/dashboard/audit` | Read-only audit entries scoped to the authenticated business |

- Reuse `AuditService` query logic with a mandatory `businessId` scope.
- Allowed entity types: promotions, approvals, campaigns, participation, QR
  requests, support threads, profile changes.
- Never expose admin-only actor details beyond role and display name.
- Include pagination and a date range.

### 7.5 Advanced campaign analytics

Extend the existing `ReportingService` rather than building a second reporting
stack.

| Addition | API | Notes |
|---|---|---|
| Funnel | `GET /analytics/funnel` (business/admin variants) | Impressions → offer views → clicks → leads → redemptions → confirmed conversions |
| Save/follow metrics | Add `saves`, `follows`, `saveRate` to overview | Sourced from `SAVE` events and current follow counts; never presented as customers |
| Coupon redemption rate | Add `redemptions`, `redemptionRate` to breakdown | Redemptions ÷ offer views, denominator shown |
| Returning customers | Add `identifiedCustomers` and `returningCustomers` | Count distinct `customerId`; keep anonymous sessions separate |
| Campaign comparison | `dimension=campaign` already exists; add per-campaign funnel and value | No new dimension architecture required |
| Day-of-week/hour | `GET /analytics/timeseries?bucket=hour\|day\|week` | Indexed `occurredAt`; UTC boundaries |

Reporting rules:

- Keep the Phase 4 definitions unchanged. Add new metrics without redefining
  impressions, views, scans, clicks, leads or confirmed sales.
- Never show an individual customer to a business or admin report.
- If `customerId` is null, the event remains anonymous; do not infer identity
  from email or session.
- `advancedAnalytics` gates trend, breakdown, funnel and CSV for businesses;
  admin is not entitlement-gated.
- Add indexes only for real query shapes; measure before adding aggregates.

---

## 8. Frontend plan

### 8.1 Customer routes and layout

Add to `src/main.tsx`:

```text
/customer/login                 CustomerLoginPage
/auth/mcom/callback             existing, role-aware redirect
/account                        CustomerDashboardHome
/account/discover               CustomerDiscoverPage
/account/saved                  CustomerSavedOffersPage
/account/coupons                CustomerCouponsPage
/account/redemptions            CustomerRedemptionsPage
/account/activity               CustomerActivityPage
/account/businesses             CustomerFollowedBusinessesPage
/account/groups                 CustomerFollowedGroupsPage
/account/notifications          CustomerNotificationsPage
/account/privacy                CustomerPrivacyPage
/account/settings               CustomerSettingsPage
/privacy                        Public PrivacyPage
```

New components:

- `CustomerLayout` (mobile-first nav, sign-out, notification badge).
- `CustomerProtectedRoute` or a `loginPath` enhancement to `ProtectedRoute`.
- `SaveOfferButton` used on `OfferCard` and `OfferDetailPage`.
- `FollowBusinessButton`, `FollowGroupButton`.
- `CustomerCouponCard`, `CustomerRedemptionRow`, `CustomerActivityRow`.
- `ConsentBanner` and `ConsentSettings`.
- `NotificationBell` shared by business/admin/customer layouts.

### 8.2 Storefront changes

- `StorefrontHeader` shows “Sign in” for anonymous visitors and “My account” for
  customers; it never gates the rotator.
- `OfferDetailPage` adds Save and Follow actions. On 401, it redirects to
  `/customer/login?next=<current path>` and returns to the same offer.
- `CTAButton`/`RedeemPage`:
  - Anonymous flow stays exactly as today.
  - Logged-in customer flow calls `POST /customer/coupons/:couponId/redeem`
    instead of the anonymous redemption call when the item has a coupon.
  - After a successful redemption, show the wallet link.
- Group storefront (`/g/:slug`) adds Follow Group.
- Business campaign (`/c/:slug`) and brand campaign (`/b/:slug`) remain public;
  save is allowed for the underlying item where it is public.
- `ConsentBanner` appears once per session on public storefront pages with
  Accept analytics / Reject analytics / Manage. Marketing consent is only
  requested in the account or a marketing-specific context, never bundled.

### 8.3 Customer dashboard

Pages:

- **Overview**: saved count, coupons expiring soon, recent activity, followed
  businesses, unread notifications, quick links.
- **Discover**: approved offers, with “Following” and “Saved” filters.
- **Saved**: saved items, expired items separated, remove action.
- **Coupons**: available, expiring, redeemed and expired sections with
  conditions and limit remaining.
- **Redemptions**: date, business, item, code, status.
- **Activity**: QR/offer timeline, consent empty state, link to privacy settings.
- **Followed businesses**: list, unfollow, recent public offers.
- **My groups**: followed groups, public campaigns, unfollow.
- **Notifications**: list, mark read, mark all read.
- **Privacy**: consent history, export JSON/CSV, delete account with typed
  confirmation.
- **Settings**: display name, avatar URL, account communications.

### 8.4 Business dashboard

- Add `/dashboard/support` page with thread list, thread view, reply box and
  status badge. Restore the support entry in `DashboardLayout` now that it is a
  247GBS support desk, not an agent chat.
- Add `/dashboard/audit` read-only page.
- Add `NotificationBell` with unread count.
- Add an expiry/renewal banner for plans, campaigns and promotions nearing
  expiry; link to the relevant item.
- `AnalyticsPage`: add funnel, save/follow metrics, coupon redemptions and
  returning-customer cards behind the existing `advancedAnalytics` gate.
- `OffersPage`: show redemption counts/limits per coupon, not customer identities.

### 8.5 Admin dashboard

- Add `/admin/customers` and `/admin/customers/:id`.
- Add `/admin/support` inbox with queue filters and reply.
- Add `/admin/operations` alerts dashboard.
- `AdminAnalyticsPage`: add funnel, coupon redemption and returning-customer
  sections.
- `AdminLayout`: add Customers, Support and Operations nav items.
- `AdminDashboard`: replace the Phase 5 placeholder with live cards for customer
  accounts, support queue and operational alerts.
- `AdminOfferManager`: show coupon redemption totals and remaining limits.

### 8.6 Shared auth and error handling

- `McomCallbackPage` routes by role: `CUSTOMER → /account`, `BUSINESS →
  /dashboard`, `ADMIN → /admin`.
- `LoginPage` (business) adds a secondary “I’m a customer” link to
  `/customer/login`.
- `apiClient` 401 handling:
  - read the stored user role;
  - redirect `CUSTOMER` to `/customer/login`, `ADMIN` to `/admin/login`,
    `BUSINESS` to `/login`;
  - preserve `next` where possible.
- `ProtectedRoute` accepts `loginPath` and `allowedRoles`; default behavior for
  existing routes stays unchanged.
- Do not use a charting dependency unless acceptance shows it is needed; prefer
  compact SVG/CSS charts consistent with Phase 4.

---

## 9. Consent, privacy and data lifecycle

### 9.1 Consent purposes

| Purpose | Default | Controls |
|---|---|---|
| `analytics` | Denied | Writing `customerId` on tracking events; customer activity view; returning-customer analytics |
| `marketing` | Denied | Promotional emails and marketing notifications |
| `account` | Granted | Transactional email, redemption receipts, security notices |

- The storefront banner requests `analytics` only.
- Marketing consent is requested on the account/privacy page or at an explicit
  marketing action.
- Each change creates a new `CustomerConsent` row with a version such as
  `2026-12-03`.
- The current flags on `CustomerProfile` are updated in the same transaction.
- Withdrawing analytics consent stops future `customerId` writes but does not
  erase anonymous historical events. The customer may request deletion.

### 9.2 Data export

`GET /customer/data-export` returns a JSON document:

```json
{
  "exportedAt": "...",
  "profile": { "displayName": "...", "status": "active" },
  "consent": [ ... ],
  "savedOffers": [ ... ],
  "follows": { "businesses": [ ... ], "groups": [ ... ] },
  "redemptions": [ ... ],
  "activity": [ ... ]
}
```

Rules:

- No `ipHash`, `userAgentHash`, internal metadata or other customers’ data.
- Include coupon codes the customer has redeemed or saved.
- Log `CUSTOMER_DATA_EXPORT` to `AuditLog` with actor, customer ID and timestamp.
- Offer a CSV for redemptions as a second file if the UI requests it.

### 9.3 Account deletion

Transaction:

1. Verify the authenticated customer and require an explicit confirmation body
   (`confirm: "DELETE"`).
2. Set `CustomerProfile.status='deleted'`, clear `displayName`, `avatarUrl`,
   `chsCustomerId`.
3. Delete `SavedOffer`, `CustomerBusinessFollow`, `CustomerGroupFollow` and
   non-essential notifications.
4. Delete or anonymise `CustomerConsent` rows: keep the fact that consent was
   withdrawn without PII, or delete if the retention decision requires it.
5. Set `TrackingEvent.customerId=null` for that customer.
6. Set `Lead.customerId=null` and `Conversion.customerId=null`.
7. Set `CouponRedemption.customerId=null` and strip metadata.
8. Replace `User.email` with a non-reversible placeholder and set a random
   password so the account cannot log in; or hard-delete the `User` and cascade
   the profile, depending on the final retention decision. The proposed default
   is hard-delete after detaching scalar IDs, because there is no remaining
   business relationship.
9. Write `CUSTOMER_DELETED` to `AuditLog` without PII.
10. Return `204`.

The same service is used by the admin delete endpoint with an additional reason
and audit actor.

### 9.4 Retention

- `TrackingEvent`: 24 months (existing prune script).
- `Lead`: 24 months.
- `AuditLog`: 7 years.
- `CustomerProfile` and account data: until deletion.
- `CouponRedemption`: 24 months, then anonymised.
- Backups follow Phase 6 retention; Phase 5 documents the policy but does not
  implement backup deletion.

---

## 10. Migration, backfill, seed and flags

### 10.1 Migration

Add `apps/backend/prisma/phase5-migration.sql`, additive and idempotent, run
after `phase4-migration.sql`.

It must:

- Create `CustomerProfile`, `SavedOffer`, `CustomerBusinessFollow`,
  `CustomerGroupFollow`, `CouponRedemption`, `CustomerConsent` and
  `SupportThread`.
- Add `SupportMessage.threadId`, `SupportMessage.authorRole`,
  `SupportMessage.readAt`.
- Add `Notification.dedupeKey` and its unique index.
- Add `Lead.customerId` and `Conversion.customerId` plus indexes.
- Add `TrackingEvent` indexes `(customerId, occurredAt)` and
  `(customerId, eventType, occurredAt)`.
- Add all unique constraints and indexes listed in §4.
- Add CHECK constraints for:
  - `CustomerProfile.status` values;
  - `CustomerConsent.purpose` and `state` values;
  - `CouponRedemption.status` and `source` values;
  - `SupportThread.status` and `SupportMessage.authorRole` values;
  - non-negative coupon limits where applicable.
- Add foreign keys only where deletion safety is intentional:
  - `SavedOffer.customerId` and follow rows cascade with `CustomerProfile`;
  - `SavedOffer.promotionalItemId` cascades with content deletion;
  - `SupportThread.businessId` cascades with `BusinessProfile`;
  - `SupportMessage.threadId` sets null on thread deletion (threads should not
    normally be deleted);
  - no foreign keys on `CouponRedemption.customerId`, `couponId`,
    `promotionalItemId` or tracking IDs, so history survives content changes.
- Use `IF NOT EXISTS` for tables/indexes and guarded `ALTER TABLE ... ADD
  COLUMN IF NOT EXISTS`.
- Be safe to run twice.

Update `schema.prisma` to match exactly and run `prisma generate`.

### 10.2 Backfill

Add `apps/backend/prisma/phase5-backfill.ts` and script
`db:backfill-phase5`.

Steps:

1. For every existing `User.role='CUSTOMER'`, create a `CustomerProfile` if one
   does not exist. Print any collision where a customer also has a
   `BusinessProfile`.
2. For every existing `SupportMessage` with a `userId`, resolve the user’s
   business profile and create one legacy `SupportThread` per business; attach
   the messages in chronological order. Preserve `sender`/`time`; set
   `authorRole` to `business` for `sender='user'` and `support` otherwise.
3. Do **not** infer `Lead.customerId`, `Conversion.customerId` or
   `TrackingEvent.customerId` from email addresses. Historical identity stays
   anonymous unless an explicit, consented mapping already exists.
4. Print counts: customer profiles created, threads created, messages attached,
   skipped collisions, remaining anonymous events.
5. Re-running must not duplicate profiles, threads or message attachments.

### 10.3 Seed

Update `prisma/seed.ts` with deterministic Phase 5 fixtures:

- A customer user `customer@mcomlinks.com` with a `CustomerProfile`.
- A second customer for isolation tests.
- Saved offers: one live coupon offer, one non-coupon offer, one expired offer.
- Followed business: Bella’s Boutique.
- Followed group: Peckham Independents.
- Coupon wallet: the `STYLE10` coupon from Fashion Hub.
- Redemptions: one `recorded` and one `voided`.
- Consent rows: analytics granted, marketing denied, account granted.
- Tracking events with `customerId`: QR scan, offer view, click, save,
  redemption across the last 14 days.
- Notifications: welcome, coupon expiring, redemption recorded.
- Support thread for Bella with two messages and `waiting_support`.
- Operational alert data: one active rotator with zero approved items (created
  separately so the Phase 2/3 rotator counts stay unchanged), one campaign
  expiring in 5 days, one approval older than 2 days.

Keep the Phase 2/3/4 acceptance counts unchanged:

- `/h/peckham-high-street` → 2 items;
- `/g/peckham-independents` → 2 items;
- `/c/bellas-spring-weekend` → 1 item;
- `/b/247gbs` → 1 item;
- QR and analytics fixtures remain.

### 10.4 Environment and feature flags

Add to `apps/backend/.env.example`:

```text
# ── PHASE 5: CUSTOMER ACCOUNTS AND OPERATIONS ──────────────────────────────
FEATURE_CUSTOMER_ACCOUNTS=false
FEATURE_CUSTOMER_DASHBOARD=false
FEATURE_CUSTOMER_NOTIFICATIONS=true
FEATURE_CUSTOMER_DATA_EXPORT=true
FEATURE_SUPPORT_DESK=true
FEATURE_OPERATIONAL_ALERTS=true
FEATURE_CUSTOMER_DEV_LOGIN=false
CUSTOMER_CONSENT_VERSION=2026-12-03
CUSTOMER_EXPORT_EXPIRY_HOURS=24
SUPPORT_SLA_HOURS=48
REMINDER_CONTENT_DAYS=14,3
REMINDER_SUBSCRIPTION_DAYS=30,7
```

Add flags to `src/config/feature-flags.ts` with safe production defaults
(false for customer accounts/dashboard/dev login; true for internal support and
operations tools).

For local acceptance only, the dev `.env` may set:

```text
FEATURE_CUSTOMER_ACCOUNTS=true
FEATURE_CUSTOMER_DASHBOARD=true
FEATURE_CUSTOMER_DEV_LOGIN=true
```

Production must keep `FEATURE_CUSTOMER_DEV_LOGIN=false`; the endpoint also
hard-fails when `NODE_ENV === 'production'`.

### 10.5 Validation commands

```bash
pnpm --filter backend prisma generate
pnpm --filter backend build
pnpm --filter backend test -- --runInBand
pnpm --filter mcom_link build

# Apply phase5-migration.sql to local PostgreSQL, then run it again.
# Then verify parity without db push:
cd apps/backend
npx prisma migrate diff \
  --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script
# Expected: "This is an empty migration."

pnpm --filter backend db:backfill-phase5
pnpm --filter backend run seed
```

### 10.6 Rollout and rollback

Rollout order:

1. Deploy additive schema and indexes (no customer routes enabled).
2. Deploy the identity-collision fix, `CUSTOMER` role branch, and customer
   guards with `FEATURE_CUSTOMER_ACCOUNTS=false`.
3. Enable customer accounts in staging; run the SSO and seed acceptance.
4. Deploy customer dashboard, save/follow/wallet behind
   `FEATURE_CUSTOMER_DASHBOARD`.
5. Deploy support desk, notifications and operational alerts (admin/business;
   can ship before customer accounts).
6. Deploy consent banner, export and delete flows.
7. Enable advanced analytics additions after metric tests pass.

Rollback:

- Disable `FEATURE_CUSTOMER_DASHBOARD` first; this hides personal features while
  public browsing and Phase 2/3/4 remain online.
- Disable `FEATURE_CUSTOMER_ACCOUNTS` to stop new customer SSO callbacks.
- Existing customers cannot authenticate while the flag is off; their data is
  retained and becomes available again when re-enabled.
- Never drop Phase 5 tables in a rollback. Additive schema stays.

---

## 11. Security and authorization

### 11.1 Role and object-level checks

- Every customer endpoint derives `customerId` from the JWT; no client-supplied
  customer identifiers.
- Every business endpoint keeps `@Roles('BUSINESS')` and
  `BusinessScopeService`.
- Every admin endpoint keeps `@Roles('ADMIN')`.
- Add tests for:
  - customer → business endpoint (403);
  - customer → admin endpoint (403);
  - business → customer endpoint (403);
  - customer A → customer B saved/follow/redemption/activity (404/403, never
    data leakage);
  - business → another business support thread (403);
  - admin → customer detail allowed and audited.

### 11.2 SSO hardening

- State token remains single-use and short-lived.
- Add `intent` to the state payload and validate it.
- Reject cross-role email collisions before any write.
- Reject `ADMIN` from both SSO intents.
- Do not accept `returnTo` URLs from the query string unless they are relative
  paths and pass an allowlist.
- Log rejected role attempts and collisions in `AuditLog`.

### 11.3 Input validation and abuse

- Validate all DTOs with `class-validator`; cap strings and page sizes.
- Rate-limit customer saves, follows, redemption attempts and export requests.
- Redemption is transactional and idempotent; duplicate keys return the original
  result.
- Coupon code comparison is case-sensitive unless product explicitly chooses
  case-insensitive; document the choice.
- Do not leak whether an email exists during customer sign-in or support flows.

### 11.4 Privacy

- No PII in tracking metadata, URLs or logs.
- Mask emails in admin lists; full email only on detail if support requires it.
- Customer activity omits hashes and raw metadata.
- Export and delete are audited; audit entries contain no PII.
- Support messages may contain PII typed by the business; restrict access to the
  owning business and admins, and document retention.

### 11.5 Coupon integrity

- Enforce global and per-customer limits in one transaction.
- Prevent redemption of paused, expired, rejected or unapproved items.
- Confirm the coupon belongs to the requested promotional item.
- Do not trust a client-supplied code; use `couponId` from the server response.
- Voiding a redemption requires admin role and a reason; it stays in history.

---

## 12. Testing and verification

### 12.1 Unit tests

- `CentralService`:
  - accepts `BUSINESS` and `CUSTOMER`;
  - rejects other CHS roles;
  - never creates a `BusinessProfile` for a customer;
  - rejects cross-role email collisions;
  - links a legacy same-role user without `mcomUserId`.
- `CustomerScopeService`: resolves only the authenticated customer; rejects
  deleted/suspended profiles.
- `SavedOfferService`: idempotent save/unsave; expired item remains readable.
- `FollowService`: idempotent follow/unfollow; inactive targets rejected.
- `CouponRedemptionService`: global limit, per-customer limit, idempotency,
  voided rows excluded, conversion not created.
- `CustomerConsentService`: latest state wins; append-only; analytics denial
  prevents `customerId` writes.
- `ReportingService` additions: funnel denominators, save/follow counts,
  identified vs anonymous sessions, zero-denominator safety.
- `OperationsReminderService`: dedupe keys, expiry lead times, support SLA.
- `CustomerDataService`: export excludes hashes; delete detaches scalar IDs.

### 12.2 API and database checks

- Customer SSO callback creates exactly one `CustomerProfile` and no
  `BusinessProfile`.
- Re-running the callback updates the existing profile; no duplicate user.
- A business account cannot be converted to a customer by email collision.
- Save/follow endpoints return the same result on retry.
- Redemption beyond the limit returns `409`/`422` with a clear message.
- Duplicate idempotency key returns the original redemption.
- Customer A cannot read customer B’s rows.
- Business can read only its own support thread.
- Admin support reply moves status to `waiting_business`.
- Export returns only the caller’s data.
- Delete removes/changes the account and leaves aggregate tracking counters
  intact with `customerId=null`.
- Migration runs twice; `migrate diff` is empty.

### 12.3 Browser checks (acceptance)

1. **P5-21** Browse `/h/peckham-high-street`, `/g/peckham-independents`,
   `/c/bellas-spring-weekend`, `/b/247gbs` and a QR `/q/:code` without logging
   in. No registration wall appears.
2. **P5-22** Sign in as the seeded customer, save an offer, leave, return and
   confirm it appears under Saved Offers.
3. **P5-23** Open Coupons, view the `STYLE10` conditions, redeem it, confirm the
   redemption appears and the limit decreases.
4. **P5-24** Follow Bella’s Boutique and Peckham Independents; confirm they
   appear under Followed Businesses and My Groups.
5. **P5-25** Open the business support desk as Bella, send a message; reply as
   admin; confirm the status and notification.
6. **P5-26** Open Privacy, change analytics consent, export data, delete the
   account; confirm the customer can no longer sign in and aggregate reports
   remain.
7. **P5-27** Product owner reviews the customer, support and analytics screens
   and signs off.

### 12.4 Security tests

- Attempt customer → `/dashboard/*` and `/admin/*`: 403.
- Attempt business → `/customer/*`: 403.
- Attempt customer A → customer B’s saved/follow/redemption/activity IDs:
  404/403 with no data.
- Attempt business A → business B support thread: 403.
- Attempt coupon redemption above limits: rejected.
- Attempt duplicate redemption with the same idempotency key: one row.
- Attempt SSO with `ADMIN`, `AGENT`, `ACCOUNT_MANAGER`, `CONSULTANT`, `PARTNER`:
  rejected.
- Attempt cross-role email collision: rejected and audited.
- Confirm no `ipHash`/`userAgentHash` appears in export, activity or support
  responses.

### 12.5 Regression checks

- Phase 2/3 rotator counts and strategies unchanged.
- Phase 4 `/q` resolution, scan recording, destination changes and reporting
  unchanged.
- Anonymous claim/redeem flows still work.
- Business/admin dashboards still load for their roles.
- `pnpm --filter backend test`, `pnpm --filter backend build`,
  `pnpm --filter mcom_link build` pass.
- `migrate diff` remains empty.

### 12.6 Acceptance mapping

| Roadmap item | Where covered |
|---|---|
| P5-01 | §3.2 D11, §5.1 |
| P5-02 | §4.1 `CustomerProfile`, §5.1 |
| P5-03 | §5.1, §8.1, §9.1 |
| P5-04 | §8.3 |
| P5-05 | §4.1 `SavedOffer`, §6.2 |
| P5-06 | §6.5 |
| P5-07 | §4.1 `CouponRedemption`, §6.5 |
| P5-08 | §4.1 `CustomerBusinessFollow`, §6.3 |
| P5-09 | §4.1 `CustomerGroupFollow`, §6.3 |
| P5-10 | §5.4, §6.6 |
| P5-11 | §6.7, §8.3 |
| P5-12 | §7.2 (support desk; no AM/Agent identities) |
| P5-13 | Deferred to `INT-01` (D10) |
| P5-14 | Deferred to `INT-01` (D10) |
| P5-15 | §7.5, §8.4, §8.5 |
| P5-16 | §7.3 |
| P5-17 | §7.3 (rotators, approvals, support; no tasks) |
| P5-18 | §7.4 (business audit; no task audit) |
| P5-19 | §9 |
| P5-20 | §11 |
| P5-21 to P5-27 | §12.3 |

---

## 13. Delivery sequence

### Slice 0 — Confirm decisions and baseline

- Review and accept D11–D20, especially CHS consumer SSO, the AM/Agent boundary,
  redemption semantics and deletion.
- Confirm whether a CHS consumer flow exists. If not, keep customer accounts
  disabled and proceed with the non-customer operational slices.
- Capture current Phase 2/3/4 route, rotator, QR and tracking baselines.
- Add Phase 5 flags and environment variables.
- Document metric additions before writing queries.

Exit: decisions recorded; no application behaviour changed beyond flags/docs.

### Slice 1 — Schema, migration, backfill and seed

Files:

- `apps/backend/prisma/schema.prisma`
- `apps/backend/prisma/phase5-migration.sql`
- `apps/backend/prisma/phase5-backfill.ts`
- `apps/backend/prisma/seed.ts`
- `apps/backend/package.json`
- `apps/backend/.env.example`

Exit: migration runs twice; `migrate diff` empty; backfill idempotent; seed has
customer, support and operations fixtures; Phase 2/3/4 counts unchanged.

### Slice 2 — Identity and access control

Files:

- `src/mcom/central/central.service.ts`
- `src/mcom/central/central.controller.ts`
- `src/mcom/central/dto/mcom-callback.dto.ts` (if intent is added to the state
  payload)
- `src/auth/*` (role-aware guards if needed)
- `src/common/customer-scope.service.ts` (new)
- `src/common/domain.constants.ts`
- `src/config/feature-flags.ts`
- `src/mcom/central/central.service.spec.ts`

Exit: `CUSTOMER` is admitted through SSO; identity collision fix is tested;
customers never receive a `BusinessProfile`; business/admin routes still reject
customers.

### Slice 3 — Customer core APIs

Files:

- `src/customer/customer.module.ts`
- `src/customer/customer.controller.ts`
- `src/customer/customer.service.ts`
- `src/customer/customer.dto.ts`
- `src/customer/saved-offers.service.ts`
- `src/customer/follows.service.ts`
- `src/customer/consent.service.ts`
- `src/customer/coupon-redemption.service.ts`
- `src/customer/customer.module` registration in `app.module.ts`
- `src/tracking/*` for optional identity
- `src/analytics/*` only if shared query helpers are needed

Exit: profile, saved, follows, wallet, redemptions, activity and consent APIs
work with object-level scoping and tests.

### Slice 4 — Customer frontend

Files:

- `src/pages/customer/*`
- `src/components/CustomerLayout.tsx`
- `src/components/ConsentBanner.tsx`
- `src/components/NotificationBell.tsx`
- `src/components/CTAButton.tsx`, `OfferDetailPage.tsx`,
  `StorefrontPage.tsx`, `StorefrontHeader.tsx`
- `src/api/customer.ts`, `src/api/core.ts`, `src/api/tracking.ts`
- `src/main.tsx`, `src/components/ProtectedRoute.tsx`, `src/api/apiClient.ts`

Exit: customer can sign in, browse, save, follow, view wallet/redemptions/activity
and manage notifications; anonymous browsing is unchanged.

### Slice 5 — Consent, privacy and data lifecycle

Files:

- `src/customer/consent.service.ts`
- `src/customer/customer-data.service.ts`
- `src/pages/customer/CustomerPrivacyPage.tsx`
- `src/pages/PrivacyPage.tsx`
- `src/components/ConsentBanner.tsx`
- `src/analytics/*` privacy filters
- `src/common/prune` or existing `prisma/prune-tracking.ts`

Exit: consent is versioned and auditable; export/delete work; tracking respects
consent; retention policy documented.

### Slice 6 — Support desk, notifications and business audit

Files:

- `src/dashboard/support/*`
- `src/admin/support/*` (new) or admin core extension
- `src/notifications/*`
- `src/dashboard/audit/*` (new)
- `src/pages/dashboard/SupportPage.tsx`
- `src/pages/dashboard/AuditPage.tsx`
- `src/pages/admin/AdminSupportPage.tsx`
- `src/components/DashboardLayout.tsx`, `src/components/AdminLayout.tsx`

Exit: business ↔ support threads work; admin queue and replies work;
notifications are visible; business audit is read-only and scoped.

### Slice 7 — Operations and advanced analytics

Files:

- `src/operations/operations-reminder.service.ts`
- `src/admin/operations/*`
- `src/analytics/reporting.service.ts`
- `src/analytics/*.controller.ts`
- `src/pages/admin/AdminOperationsPage.tsx`
- `src/pages/admin/AdminAnalyticsPage.tsx`
- `src/pages/dashboard/AnalyticsPage.tsx`
- `prisma/send-reminders.ts` or a CLI wrapper

Exit: alerts and reminders run idempotently; funnel/save/follow/coupon metrics
render with correct denominators; entitlement gating holds.

### Slice 8 — Verification, documentation and sign-off

Files:

- `docs/mcomlinks-rebuild/19-phase-5-implementation.md`
- `docs/mcomlinks-rebuild/20-phase-5-acceptance-report.md`
- `docs/mcomlinks-rebuild/02-rebuild-context-roadmap-and-todo.md`
- `docs/mcomlinks-rebuild/07-rebuild-session-log.md`
- optional `docs/mcomlinks-rebuild/06-ecosystem-boundaries.md` clarification for
  support vs AM/Agent

Exit: P5-21 to P5-27 pass with evidence; regression checks pass; product owner
signs off; Phase 5 marked complete.

---

## 14. Phase 5 task checklist

### Customer accounts

- [ ] **P5-01** Confirm customer identity source and CHS consumer registration flow. Gate: D11.
- [ ] **P5-02** Add `CUSTOMER` role handling and `CustomerProfile` without creating a `BusinessProfile`.
- [ ] **P5-03** Add optional registration without blocking public browsing.
- [ ] **P5-04** Build customer dashboard: Overview, Discover Offers, Saved Offers, QR Activity, Coupons, Redemptions, Followed Businesses, Groups, Notifications, Account.
- [ ] **P5-05** Add saved offers.
- [ ] **P5-06** Add coupon wallet and conditions.
- [ ] **P5-07** Add redemption records where supported, with limits and idempotency.
- [ ] **P5-08** Add followed businesses.
- [ ] **P5-09** Add customer group discovery/following.
- [ ] **P5-10** Add customer QR activity with privacy controls.
- [ ] **P5-11** Add customer notifications.

### Operations and support

- [ ] **P5-12** Add business ↔ 247GBS support threads, admin replies, statuses and notifications. **Revised by D14: no AM/Agent messaging.**
- [ ] **P5-13** Add AM performance reporting across portfolio. **Deferred to `INT-01`; requires reversing D10.**
- [ ] **P5-14** Add Agent performance reporting. **Deferred to `INT-01`; requires reversing D10.**
- [ ] **P5-15** Add advanced campaign analytics: funnel, saves/follows, coupon redemptions, returning customers.
- [ ] **P5-16** Add expiry and renewal reminders for content, campaigns and subscriptions.
- [ ] **P5-17** Add operational alerts for zero-content rotators, overdue approvals and support queues. **Revised: no local tasks exist.**
- [ ] **P5-18** Add business audit views. **Revised: task audit is out of scope because tasks were removed by D10.**
- [ ] **P5-19** Add privacy policy/consent UX and data export/delete workflows.
- [ ] **P5-20** Verify customer data access is scoped and auditable.

### Phase 5 verification

- [ ] **P5-21** Browse offers without registering.
- [ ] **P5-22** Register and save/revisit an offer.
- [ ] **P5-23** View coupons and redemptions.
- [ ] **P5-24** Follow a business and a group.
- [ ] **P5-25** Verify the support desk, notifications and business audit views.
- [ ] **P5-26** Verify consent, export and deletion behavior.
- [ ] **P5-27** Obtain product owner sign-off.

### New prerequisite tasks (to add to the roadmap)

- [ ] **P5-28** Fix SSO identity matching so email cannot merge cross-role users.
- [ ] **P5-29** Add `OptionalJwtAuthGuard` and consented `customerId` writes on tracking.
- [ ] **P5-30** Add role-aware login redirects in `apiClient` and `ProtectedRoute`.
- [ ] **P5-31** Add a dev-only customer login for local acceptance, disabled in production.
- [ ] **P5-32** Add `Notification.dedupeKey` and the reminder job.
- [ ] **P5-33** Add a customer isolation test suite (customer A vs customer B).
- [ ] **P5-34** Document the Phase 5 consent version and retention policy.
- [ ] **P5-35** Update the admin dashboard Phase 5 placeholder and navigation.

---

## 15. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| CHS consumer SSO is unavailable | High | Blocks P5-01 to P5-04 | Gate on D11; ship support/ops/analytics first; keep customer accounts disabled; do not fake identity |
| Cross-role email merge | Medium | Security incident | Fix in Slice 2 before enabling customers; add collision tests and audit |
| Customer data leak between accounts | Medium | Security/privacy incident | Derive customer from JWT only; test A→B access for every resource; never accept `customerId` from the client |
| Coupon over-redemption | Medium | Commercial/financial | Transactional limit checks; idempotency keys; void workflow; tests for concurrency |
| Consent bypass | Medium | Privacy breach | Server-side consent gate on `customerId` writes and marketing; audit changes; deny by default |
| Deletion leaves PII in tracking | Medium | Compliance failure | Detach `customerId` and strip metadata; test export/delete; document retention |
| Support desk becomes an agent workspace | Medium | Violates D10 | Label “247GBS Support”; no agent models, assignments or performance metrics; enforce with tests/docs |
| AM/Agent roadmap items silently dropped | Medium | Product expectation gap | Explicit D14 and roadmap note; defer to `INT-01`; get product owner acknowledgement |
| Phase 2/3/4 regressions | Medium | Revenue/attribution loss | Keep additions additive; run existing tests and browser regression; flags for rollback |
| Notification spam/duplicates | Low | Poor UX | `dedupeKey`; lead-time windows; per-user quiet hours if needed |
| Advanced analytics performance | Low | Slow dashboards | Indexed columns; measure first; no aggregate tables until Phase 6 |
| Local acceptance blocked without CHS consumer | Medium | Cannot test P5-21 to P5-26 | Dev-only login behind two guards; seeder fixture; document clearly |

---

## 16. Definition of done

- [ ] D11–D20 are recorded and accepted, including the AM/Agent deferral.
- [ ] `phase5-migration.sql` is idempotent and `prisma migrate diff` is empty.
- [ ] `phase5-backfill.ts` is idempotent and reports collisions.
- [ ] Seed contains repeatable customer, saved, follow, coupon, redemption,
      consent, support and operations fixtures.
- [ ] Public browsing works with no account.
- [ ] Customer SSO creates a `CustomerProfile` and never a `BusinessProfile`.
- [ ] Customer A cannot read customer B’s saves, follows, coupons, redemptions or
      activity.
- [ ] Save/follow operations are idempotent.
- [ ] Redemptions respect global and per-customer limits and are idempotent.
- [ ] Consent is versioned, auditable and enforced server-side.
- [ ] Export and delete work; delete detaches customer identity from history.
- [ ] Business ↔ support threads work with admin replies and notifications.
- [ ] Business audit is read-only and scoped.
- [ ] Expiry reminders and operational alerts are idempotent.
- [ ] Advanced analytics include funnel, saves/follows, coupon redemptions and
      returning customers with correct denominators.
- [ ] Phase 2/3/4 regression checks pass.
- [ ] `pnpm --filter backend test`, `pnpm --filter backend build` and
      `pnpm --filter mcom_link build` pass.
- [ ] P5-21 to P5-27 evidence is recorded in
      `20-phase-5-acceptance-report.md`.
- [ ] Phase 5 is marked complete in the roadmap and session log.

---

## 17. Immediate next step

Do not start with the customer dashboard UI. Start with the two foundations:

1. **Resolve the blocking decisions** in §3.2, especially:
   - Is the CHS consumer SSO flow available?
   - Is the AM/Agent deferral to `INT-01` accepted?
   - Is the proposed deletion model (detach IDs, keep anonymous aggregates)
     accepted?
2. **Fix identity and schema first**: Slice 0 + Slice 1 + Slice 2. Land the
   SSO collision fix, the `CUSTOMER` branch, the Phase 5 schema/migration,
   backfill and seed before enabling any customer route.

No application code has been changed by this plan.
