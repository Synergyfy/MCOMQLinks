# Phase 2 — High Street Rotator Implementation Record

- **Status:** ✅ Implemented — 2026-12-03
- **Branch:** `feat/phase-2-high-street-rotator`
- **Scope:** Phase 2 of [`02-rebuild-context-roadmap-and-todo.md`](./02-rebuild-context-roadmap-and-todo.md)
- **Phase 1 evidence:** [`05-phase-1-implementation.md`](./05-phase-1-implementation.md) · [`08-phase-1-security-review.md`](./08-phase-1-security-review.md)
- **Local database setup:** [`10-local-database-setup.md`](./10-local-database-setup.md)

This record covers the High Street model, the rotator engine, admin
configuration, business participation and the customer storefront. Group
rotators, business campaigns, brand campaigns, the QR resolver and the full
tracking model remain in Phases 3–4.

---

## 1. What was delivered

- `HighStreet` domain evolution of `Location` (table kept as `"Location"`).
- `Rotator` and `RotatorItem` models with strategy, lifecycle, item weights,
  priority, dates and scarcity counters.
- Idempotent migration and backfill from `Location` + `RotatorConfig`.
- Rotator engine with all four confirmed strategies and a stable sequential
  pointer.
- Public `/h/:slug` customer storefront plus legacy `/r/:locationId` alias.
- Admin high street/rotator management, eligible content browser, item
  selection, reorder, weights, priority, pause/remove, preview, activation
  guards, fallback test, QR artwork download and lifecycle actions.
- Business participation view with inclusion status, admin decision state and
  High Street performance.
- Tracking bridge from `Activity` to the future Phase 4 `TrackingEvent` model.

---

## 2. Schema

Additive migration: `apps/backend/prisma/phase2-migration.sql` (idempotent,
run twice against PostgreSQL 18).

| Model | Purpose |
|---|---|
| `HighStreet` | Evolved `Location`; adds borough, country, status, hierarchy, archive fields. `@@map("Location")` preserves the physical table, IDs and legacy `/r/:id` links. |
| `Rotator` | Delivery configuration. Phase 2 creates one `HIGH_STREET` rotator per High Street; `rotatorType` is ready for group, business and brand rotators in Phase 3. |
| `RotatorItem` | Item position, weight, priority, status, dates, scarcity limit, delivered and claim counters. |
| `Activity` | Added `businessId`, `highStreetId`, `rotatorId`, `rotatorItemId`, `promotionalItemId`, `sessionId` plus indexes. Scalar context is intentional: tracking is append-only and must survive item removal. |

Key indexes:

- `Rotator(highStreetId, rotatorType, status)`
- `RotatorItem(rotatorId, status, position)`
- `RotatorItem(rotatorId, position)`
- `RotatorItem(promotionalItemId)`
- `RotatorItem(businessId, status)`
- `Activity(businessId, type, createdAt)`, `Activity(rotatorId, type, createdAt)`,
  `Activity(rotatorItemId, type, createdAt)`

`Rotator.legacyConfigId` is unique and makes the migration traceable and
idempotent without making the legacy config a runtime dependency.

---

## 3. Migration and seed

### SQL

```bash
pnpm --filter backend exec prisma migrate deploy
psql "$DATABASE_URL" -f prisma/baseline-schema-reconcile.sql
psql "$DATABASE_URL" -f prisma/phase0-migration.sql
psql "$DATABASE_URL" -f prisma/phase1-migration.sql
psql "$DATABASE_URL" -f prisma/phase1-remove-agent-workspace.sql
psql "$DATABASE_URL" -f prisma/phase1-completion.sql
psql "$DATABASE_URL" -f prisma/phase2-migration.sql
pnpm --filter backend db:backfill-phase2
pnpm --filter backend seed        # fresh environments
```

> Do **not** use `prisma db push` as the migration mechanism. It mutates the
> database directly and can hide a missing statement in the SQL migration.
> Validate parity with the read-only
> `prisma migrate diff --from-url ... --to-schema-datamodel ... --script`.

### Backfill

`prisma/phase2-backfill-rotators.ts` exports `runPhase2Backfill()` and is also
the CLI used by `db:backfill-phase2`.

It:

1. Creates one `Rotator` per `Location`/`RotatorConfig`.
2. Converts `offerSequence` into ordered `RotatorItem` rows.
3. Reuses or creates a `PromotionalItem` for every legacy `Offer`.
4. Maps weights and scarcity limits onto the item.
5. Links businesses with no High Street to the migrated High Street.
6. Skips cross-High-Street items with a report entry instead of leaking content.
7. Downgrades an active rotator with zero items to `draft`.
8. Projects approved promotions into the legacy `Offer` table so claim/redeem
   continues to work until Phase 4.

The script is idempotent: existing rotators, items and promotional items are
reused and never overwritten. `--dry-run` reports the same counts without
writing.

`prisma/seed.ts` now clears Phase 2 tables and calls the backfill after creating
its fixtures, so `pnpm --filter backend seed` produces a working rotator demo.

---

## 4. Rotation engine

Location: `apps/backend/src/storefront/rotator/`.

### Strategies

| Strategy | Behaviour |
|---|---|
| `sequential` | Stable last-item pointer. The next scan continues after the last item shown, so adding/removing items does not skip a participant. |
| `random` | Weighted random selection. Item weight and plan `priorityBoost` multiply the chance. |
| `scarcity` | Sequential delivery that skips items whose `deliveredCount` reached `scarcityLimit`. |
| `split` | Weighted cycle without duplicate row materialisation. A weight of 3 gets three slots in the cycle. |

### Eligibility

An item is eligible only when:

- the High Street is `active` and `isActive`;
- the rotator is `active` or `scheduled` and inside its dates;
- the item is `included` and inside its dates;
- the PromotionalItem is `approved`, `scheduled` or `active` and inside its
  dates;
- the business is `active`, subscription is `active`, plan/membership has not
  expired;
- the item has not exhausted its scarcity limit.

### Concurrency

Sequential, split and scarcity selection takes a row lock on the rotator
(`SELECT ... FOR UPDATE`) and performs selection, counter increment, pointer
update, legacy scan increment and impression insert in one transaction. This
removed a CAS-retry tail where a heavily concurrent burst could fall back to
the branded page.

Random selection has no shared pointer and uses an atomic counter increment.

### Caching

`RotatorCacheService` caches the expensive High Street → rotator → item →
content → business/membership joins for 5 seconds. Volatile state (pointer,
delivered counts, pause state) is read fresh on every selection. Admin
mutations, promotion decisions and business suspension/reactivation call
`invalidateAll()`.

The cache is per process. A multi-instance deployment should replace it with a
shared cache and publish invalidation messages; the interface is intentionally
small.

---

## 5. API surface

### Public

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/h/:slug` | Select the next item, record an impression and return the item + High Street metadata. Accepts an id or slug. |
| `GET` | `/h/:slug/next` | Explicit next-item alias. |
| `GET` | `/h/:slug/items` | Eligible items for browsing/preview; no pointer change. |
| `POST` | `/h/:slug/track/:itemId/:type` | Engagement event with session/lead context. |
| `GET` | `/r/:locationId` | Legacy alias; returns the next item in the legacy shape. |
| `GET` | `/r/:locationId/pool` | Legacy compatibility pool. |
| `GET` | `/r/offer/:offerId` | Claim/redeem detail, with a PromotionalItem fallback. |
| `GET` | `/r/:locationId/track/:offerId/:type` | Legacy tracking alias; resolves rotator context from the offer. |

### Admin

| Method | Route | Purpose |
|---|---|---|
| `GET/POST` | `/admin/high-streets` | List/create High Streets. |
| `GET/PATCH` | `/admin/high-streets/:id` | Detail/update. |
| `GET` | `/admin/high-streets/:id/eligible-content` | Businesses and all their content with eligibility and inclusion state. |
| `GET` | `/admin/rotators` | List rotators. |
| `GET/PATCH` | `/admin/rotators/:id` | Detail/update settings, strategy, fallback and dates. |
| `POST` | `/admin/rotators/:id/items` | Add one item. |
| `POST` | `/admin/rotators/:id/items/bulk` | Add many items in one transaction. |
| `PATCH/DELETE` | `/admin/rotators/:id/items/:itemId` | Update or soft-remove an item. |
| `POST` | `/admin/rotators/:id/items/reorder` | Reorder items. |
| `POST` | `/admin/rotators/:id/preview` | Preview up to 25 selections without mutating state. |
| `POST` | `/admin/rotators/:id/fallback-test` | Return the configured fallback. |
| `POST` | `/admin/rotators/:id/activate|pause|resume|close` | Lifecycle with audit. |

### Business

`GET /businesses/me/participation` now returns:

- High Street and rotator status/strategy;
- per-item inclusion state (position, weight, priority, dates, limit,
  delivered/claims, pause reason);
- impressions, views, clicks, claims and per-rotator performance.

---

## 6. UI

- **Customer:** `/h/:slug` is the canonical High Street experience. It uses the
  server-driven next item, keeps a local history for previous navigation,
  supports touch swipes, records impressions server-side and never exposes a
  blank/404 page. `/r/:locationId` remains as a compatibility alias.
- **Admin:** `/admin/rotators` replaces the legacy Locations screen in the
  navigation. It provides High Street creation, search, rotator settings,
  item table with weights/priorities/limits/status, reorder, content browser,
  preview, fallback test, lifecycle actions, links and QR download.
- **Business:** `/dashboard/participation` shows the live rotator, inclusion
  decisions and High Street performance.

---

## 7. Verification performed

- Backend build: passed.
- Frontend build: passed.
- Tests: **9 suites / 53 tests passed**.
- `phase2-migration.sql` ran twice successfully.
- Migration parity verified without `db push`: a fresh pre–Phase 2 database
  was created from the Phase 1 baseline, `phase2-migration.sql` was applied,
  and `prisma migrate diff --from-url ... --to-schema-datamodel ... --script`
  returned **“This is an empty migration.”** (no drift).
- The working database was recreated from the Phase 1 template + only
  `phase2-migration.sql` + seed, with no `prisma db push` step.
- Phase 2 backfill ran twice with no duplicate rotators/items; second run
  created 0 rotators/items.
- Fresh seed completed and produced:
  - Peckham High Street → active rotator with 2 items;
  - Demo Mall → draft rotator with 0 items.
- API smoke:
  - activation guard returns 400 for a zero-item rotator;
  - sequential delivery alternates correctly;
  - pausing an item removes it from the next display;
  - business suspension removes content immediately (cache invalidation);
  - all items paused → branded fallback;
  - fallback link → custom destination;
  - pause/resume/close/activate lifecycle;
  - cross-High-Street item add returns 400;
  - nomination and withdrawal appear in admin eligible content;
  - coupon detail returns the redemption code;
  - participation performance shows impressions by rotator.
- Concurrency: **40 simultaneous requests at 10-way parallelism produced 40
  successful impressions and 40 counter increments** under both sequential
  (row lock) and random strategies.
- Browser checks: admin rotator page, preview modal, content add/remove,
  storefront next/previous navigation, redemption page; no console errors.

---

## 8. Deferred / follow-ups

- Group rotators and business/brand campaigns (Phase 3).
- QR resolver and full `TrackingEvent` model (Phase 4). Phase 2 uses
  `Activity` with rotator context and the existing controlled links.
- Nearby/national three-layer exposure from the pre-rebuild
  `ROTATOR_UPDATE_PHASE2.md` is **not** part of this phase. The rebuild roadmap
  delivers hyper-local High Street rotation here; cross-High-Street targeting
  belongs with Phase 3 campaign/brand work.
- Formal low-end device and slow-network profiling is part of Phase 6
  hardening.
- Coupon code reveal currently resolves through the offer detail endpoint so
  the redeem page works. Add redemption limits/rate limiting and one-time
  reveal semantics with the Phase 4 tracking/redemption model.
- Product-owner sign-off on rotator behaviour and mobile UX (P2-45).
- Multi-instance cache invalidation if the API is scaled horizontally.
