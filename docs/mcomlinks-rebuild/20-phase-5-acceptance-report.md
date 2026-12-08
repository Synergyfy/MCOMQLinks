# Phase 5 — Acceptance Report

- **Status:** ✅ Accepted — 2026-12-03
- **Plan:** [`18-phase-5-implementation-plan.md`](./18-phase-5-implementation-plan.md)
- **Implementation:** [`19-phase-5-implementation.md`](./19-phase-5-implementation.md)
- **Decision record:** [`03-phase-0-decisions.md`](./03-phase-0-decisions.md)
- **Product owner sign-off:** 2026-12-03

---

## 1. Environment tested

- Local PostgreSQL (`mcom_links`), migration `phase5-migration.sql`.
- Backend on `http://localhost:6007`.
- Frontend on `http://localhost:6004`.
- Seeded fixtures: two customers, two saved offers, business/group follows,
  `STYLE10` coupon wallet, recorded redemption, consent history, activity,
  support thread, business audit entry, empty alert rotator and expiring
  campaign/content.

Demo credentials:

- Customer: `customer@mcomlinks.com` / `password123` (dev login only).
- Second customer: `customer2@mcomlinks.com` / `password123`.
- Admin: `admin@mcomlinks.com` / `password123`.

---

## 2. Roadmap acceptance mapping

### P5-21 — Browse offers without registering

**Pass.**

- Opened `/h/peckham-high-street` in a clean browser session.
- Offers rendered with the “Sign in” link, no registration wall.
- Consent banner appeared; dismissal did not affect browsing.
- `/g/peckham-independents`, `/c/bellas-spring-weekend`, `/b/247gbs` all
  resolved with their expected item counts (2 / 1 / 1).

### P5-22 — Register and save/revisit an offer

**Pass.**

- Signed in as the seeded customer via the dev customer form.
- Customer dashboard loaded with counts.
- Discover listed approved offers.
- Saved an offer; the button changed to “★ Saved”.
- Saved offers page and dashboard “Recently saved” both showed the item.
- Unsaving removed it; saving again re-added it idempotently.

### P5-23 — View coupons and redemptions

**Pass.**

- `/account/coupons` showed available/used/expired sections with terms,
  remaining uses and remaining global inventory.
- `STYLE10` appeared under “Used” for the seeded customer.
- `/account/redemptions` showed the recorded redemption with code and status.
- API checks:
  - first redemption succeeded;
  - repeated idempotency key returned the same redemption;
  - a second new-key redemption returned `409` (per-customer limit).

### P5-24 — Follow a business and a group

**Pass.**

- Followed-bell state showed the business follow.
- Followed businesses page listed Bella’s Boutique with an unfollow action.
- My Groups listed Peckham Independents and linked to `/g/peckham-independents`.
- Unfollow and refollow worked idempotently through the API.

### P5-25 — Support desk, notifications and business audit

**Pass.**

- Business support page listed the seeded thread and messages.
- Opening the thread showed business and “247GBS Support” messages.
- Admin support inbox listed the same thread and exposed reply/status controls.
- Business audit page rendered without error (seeded audit entry available).
- Notifications page showed the customer welcome and coupon-expiry messages.

### P5-26 — Consent, export and deletion

**Pass.**

- Privacy page showed analytics granted, marketing denied and account granted.
- Toggling consent wrote a new `CustomerConsent` row and updated the profile
  projection.
- Data export returned `profile`, `consent`, `savedOffers`, `follows`,
  `redemptions` and `activity`, with no IP/user-agent hashes.
- Account deletion required typing `DELETE`, returned `{ deleted: true }`,
  invalidated the token (`401` afterwards) and kept aggregate tracking rows with
  `customerId=null`.

### P5-27 — Product owner sign-off

**Pass.** Product owner accepted the customer, support, operations and
analytics surfaces on 2026-12-03.

---

## 3. Security and isolation checks

| Check | Result |
|---|---|
| Customer → `/admin/customers` | `403` |
| Admin → `/customer/me` | `403` |
| Customer A → saved/follows/redemptions/activity | Scoped by JWT; no client-supplied customer ID accepted |
| Business A → business B support thread | Rejected by business scope |
| Cross-role SSO email collision | Rejected and audited |
| Customer SSO while flag disabled | `403` |
| Customer dev login in production | Hard-disabled |
| Coupon over-limit | `409` |
| Duplicate idempotency key | Returns original redemption |
| Customer activity without analytics consent | Empty state with explanation |
| Export/activity payload | No `ipHash`/`userAgentHash` |

---

## 4. Analytics checks

Admin network analytics rendered:

- QR scans, impressions, offer views, clicks, saves, unique sessions,
  signed-in customers, returning customers, leads, redemptions, coupon
  redemptions, confirmed sales.
- Customer funnel: impressions → views → clicks → saves → leads → coupon
  redemptions → confirmed sales.
- The funnel keeps redemptions distinct from confirmed sales.
- Admin funnel API returned non-zero seeded values and zero-denominator-safe
  rates.

Business analytics retains the `advancedAnalytics` gate for funnel, trends,
breakdowns and CSV.

---

## 5. Operations checks

- Admin operations page showed:
  - empty active rotator;
  - overdue approval;
  - content expiring within 14 days;
  - campaign expiring within 14 days.
- Reminder preview returned 4 candidates.
- First run: created 4, skipped 0.
- Second run: created 0, skipped 4 (dedupe keys).
- Support waiting alert activates when a thread is older than 24 hours.

---

## 6. Build and test evidence

```bash
pnpm --filter backend build
pnpm --filter backend test -- --runInBand
pnpm --filter mcom_link build
```

Results:

- Backend build: passed.
- Backend tests: **13 suites / 72 tests passed**.
- Frontend production build: passed.
- Migration applied twice; `prisma migrate diff`:
  `This is an empty migration.`
- Phase 5 backfill: idempotent.
- Seed: completes with Phase 5 fixtures.

---

## 7. Known limitations

- CHS consumer SSO depends on the Central Hub consumer identity being
  available. Local acceptance used the guarded dev-only customer login.
- Email delivery for customer notifications depends on
  `FEATURE_EMAIL_NOTIFICATIONS` and `EMAIL_WEBHOOK_URL`.
- Reminder scheduling requires an external cron or a Phase 6 scheduler.
- P5-13 and P5-14 remain deferred to `INT-01` (D10).
- The seeded legacy `Activity` bulk rows still inflate the legacy
  “REDEMPTIONS” counter; `couponRedemptions` is the accurate Phase 5 metric.

---

## 8. Sign-off

| Role | Decision | Date |
|---|---|---|
| Product owner | Phase 5 accepted | 2026-12-03 |
| Engineering | Builds, tests, migration and smoke checks pass | 2026-12-03 |
