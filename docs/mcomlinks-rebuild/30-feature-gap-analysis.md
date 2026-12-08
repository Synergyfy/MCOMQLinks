# MCOMLinks Feature Gap Analysis — Storyline Document vs Current Codebase

- **Date:** 2026-12-07
- **Input document:** full Business / Admin / Customer / Account Manager & Agent storyline and functional requirements (the source document supplied for review).
- **Method:** compared the supplied requirements against the current Prisma schema, backend controllers/services, frontend routes/pages and the Phase 0–6 build records. No code was changed.
- **Related decisions:** [`03-phase-0-decisions.md`](./03-phase-0-decisions.md) (D5–D10) and [`06-ecosystem-boundaries.md`](./06-ecosystem-boundaries.md).

Legend:

| Status | Meaning |
|---|---|
| ✅ | Implemented and present in the current codebase |
| 🟡 | Partially implemented, or implemented with a material difference from the wording |
| ❌ | Not implemented |
| ⚪ | Deliberately not in this codebase (moved to 247GBS Affiliates by locked decision D10) |

---

## 1. Executive verdict

The codebase implements the **core promotional network** from the document: business content submission and approval, High Street / Group / individual business / brand campaigns, the four rotator strategies, dynamic QR codes, tracking, leads, conversions, customer accounts, support, and admin analytics.

The largest gap is **Part 5 (Account Manager / Agent dashboard)** and the related admin capabilities in **3.10** (assign agents/AMs, tasks, task review, agent performance). These are **not missing by accident**: locked decision **D10** moved Agents, Account Managers and affiliates into the separate **247GBS Affiliates** platform, and removed the local `Agent`, `AccountManager`, `BusinessAssignment` and `Task` models. However, the promised **backend-to-backend integration (`INT-01`) is not implemented**, so the end-to-end storyline in Part 6 cannot yet be completed across the two systems.

Genuine partial gaps also exist in:

- MCOM Mall product/service reuse and catalog-linked promotions.
- Admin editing/correcting business content directly.
- Group coordinator self-service coordination.
- Affiliate/sponsor tracking parameters on brand campaigns.
- Read-only business visibility of the assigned Account Manager/Agent and their tasks (even if those identities stay in Affiliates).

---

## 2. Part-by-part comparison

### Part 1 — The three promotional arrangements

| Requirement | Status | Evidence |
|---|---|---|
| High Street Rotator shared by participating local businesses | ✅ | `Rotator` type `HIGH_STREET`; `HighStreet`; `/h/:slug`; `admin/rotators` |
| Group Rotator / Group Campaign separate from High Street | ✅ | `Group`, `GroupMembership`, `Campaign` type `GROUP`; `/g/:slug`; `admin/groups` |
| Individual Business Campaign, requested by business and configured by 247GBS | ✅ | `CampaignRequest`, `Campaign` type `BUSINESS`; `/c/:slug`; `admin/campaigns`; `admin/campaign-requests` |
| Dedicated campaign must not interfere with High Street rotator | ✅ | Distinct campaign/rotator records; verified in Phase 3 record (`docs/mcomlinks-rebuild/13-phase-3-implementation.md`) |

---

### Part 2 — Business dashboard

| Requirement | Status | Evidence / gap |
|---|---|---|
| 2.1 Enter via CHS, reuse existing business identity and location data | ✅ | `src/mcom/central/central.service.ts`, `business.service.ts` `syncFromCentral`, `BusinessProfile.chsAccountId/highStreetId/city/borough/postcode` |
| 2.2 Dashboard homepage and navigation | ✅ | `pages/dashboard/DashboardHome.tsx`, `DashboardLayout.tsx` |
| 2.3 Create promotional content — product/service and offer/coupon as separate content | ✅ | `BusinessProduct`, `BusinessService`, `PromotionalItem`, `PromotionalOffer`, `Coupon`; `PromotionsPage.tsx` |
| Reuse existing MCOM Mall products/services instead of duplicating | 🟡 | Backend stores `mcomProductId`, `mcomServiceId`, `mcomMallUrl`, but the business UI has no Mall picker or reuse flow. Fields only. |
| Promote an existing catalog product/service from the dashboard | 🟡 | Products/services and promotions exist separately; the promotion form cannot select an existing `BusinessProduct`/`BusinessService` (`productId`/`serviceId` are not populated by the UI). |
| Offer types: discount, fixed price, BOGO, free service, voucher, package, general | ✅ | `PromotionalOffer.offerType` and `PromotionsPage` select |
| Preview before submit | ✅ | Promotion preview modal in `PromotionsPage.tsx` |
| Submitting does not auto-publish; admin approval required | ✅ | `PromotionalItem` lifecycle + `Approval`; `admin/core` decision endpoint |
| 2.4 High Street participation visibility | ✅ | `GET /businesses/me/participation`; `ParticipationPage.tsx` |
| Group participation visibility and nomination | ✅ | `GET /businesses/me/groups`, nomination endpoints; `CampaignsPage.tsx` / `ParticipationPage.tsx` |
| Request an individual campaign with objective, audience, dates, outcome, content, destination, contact | ✅ | `CampaignRequest` model + `CampaignsPage.tsx`; enters admin queue |
| Business cannot publish its own rotator/campaign | ✅ | Admin only configures/activates |
| 2.5 Manage promotions and statuses | ✅ | Status lifecycle in `domain.constants.ts`; list/detail/history in business service |
| Editing approved/live content triggers a new review | ✅ | Revision flow (`revisionOfId`, `version`, `Approval` snapshot) |
| 2.6 View/download QR codes and links, preview destination, see campaign and performance | ✅ | `QrCodesPage.tsx`; `GET /dashboard/qr-codes`; artwork/download/copy/preview/stats |
| Business cannot change QR destination | ✅ | No business mutation endpoints; admin-only destination changes |
| 2.7 Performance dashboard with impressions, views, clicks, leads, sales | ✅ | `AnalyticsPage.tsx`; `GET /dashboard/analytics/*`; separate counters and unique sessions |
| 2.8 Assigned Account Manager/Agent, contact, tasks, support status | 🟡 | Replaced by the 247GBS support desk (`/dashboard/support`). No assigned AM/Agent identity, no task list/pending requests, no named contact. Intentional under D10, but not the behaviour in the storyline. |

---

### Part 3 — Admin dashboard

| Requirement | Status | Evidence / gap |
|---|---|---|
| 3.1 Central control of the network | ✅ | Admin modules under `src/admin`, `src/campaigns`, `src/qr`, `src/analytics` |
| 3.2 Homepage summary of businesses, rotators, campaigns, requests, approvals, metrics | ✅ | `AdminDashboard.tsx`, `GET /admin/stats` |
| 3.3 Manage businesses, view all content/participation/performance, suspend/reinstate | ✅ | `admin/core/admin-core.controller.ts`, `BusinessesPage.tsx`, `AdminBusinessDetailPage.tsx` |
| Explicit “approve participation” gate | 🟡 | Participation is implicit through High Street/group membership and rotator inclusion; admin can suspend/reactivate but there is no separate participation approval step. |
| Assign Account Manager / Agent | ❌ / ⚪ | No local assignment model/endpoint; D10 puts these roles in 247GBS Affiliates |
| 3.4 Approve / reject / request changes / pause / remove expired / assign to campaign | ✅ | `admin/core` decisions, pause/resume/archive; campaign participants |
| Admin edits or corrects submitted content directly | 🟡 | Admin can decide, pause, archive and change product/service status, but cannot edit a business’s promotional item fields. |
| Include 247GBS / brand / partner content in rotators | ✅ | `Brand`, brand-owned `PromotionalItem`, `AdminBrandsPage.tsx`; brand items created as approved |
| 3.5 High Street rotator creation, eligible businesses, item config, weights/priority/dates, preview, activation, QR | ✅ | `admin/rotators/rotators.controller.ts`; `RotatorManager.tsx`; four strategies |
| Rotation strategies confirmed and implemented | ✅ | `sequential`, `random`, `scarcity`, `split` (`rotator.strategy.ts`) |
| Auto-identify eligible businesses from location records | ✅ | `GET /admin/high-streets/:id/eligible-content`; business `highStreetId` |
| 3.6 Create/manage group rotators, membership, content, config, QR, schedule, performance | ✅ | `admin/groups`, `admin/campaigns`; `GroupsService`, `CampaignsService` |
| Group coordinator/administrator can coordinate participating businesses (subject to 247GBS) | 🟡 | `GroupMembership.role = coordinator` exists, but there are no coordinator permissions or self-service endpoints. Groups are admin-controlled in the current implementation. |
| Group rotator remains separate from High Street | ✅ | Distinct `Campaign`/`Rotator` context and public `/g` route |
| 3.7 Business campaign request workflow, campaign ID, content, objective, dates, destination, QR, performance, status | ✅ | `CampaignRequest` → `POST /admin/campaign-requests/:id/configure` → `Campaign`/`Rotator`; `admin/campaigns` |
| 3.8 Brand and partner campaigns, targeting, campaign period, destination, disclosure | ✅ | `Brand`, `CampaignTarget`, brand campaigns; `AdminBrandsPage.tsx`; disclosure field |
| Affiliate tracking parameters and explicit sponsor attribution | 🟡 | Brand/partner attribution exists via `brandId`, destination URL and disclosure; no explicit affiliate/UTM parameter model or sponsor-attribution field. |
| 3.9 Dynamic QR codes, contextual destinations, versioning, scan stats, artwork, test destination | ✅ | `QRCode`, `DynamicLink`, `QrService`, `admin-qr.controller.ts`, `public-qr.controller.ts`, `AdminQrCodesPage.tsx` |
| Change destination without changing printed code + audit trail | ✅ | Versioned `DynamicLink`; destination history and audit |
| 3.10 Add agents/AMs, assign/reassign businesses, create tasks, monitor completion, review work, performance | ❌ / ⚪ | Removed by D10; no `Agent`, `AccountManager`, `BusinessAssignment`, `Task`, `TaskSubmission`; no admin assignment/task screens |
| 3.11 Analytics with filters and network reporting | ✅ | `admin/analytics/*`; filters include date, city, borough, high street, business, group, rotator, campaign, brand, QR |
| Analytics filter by Agent/Account Manager | ❌ / ⚪ | No such local dimension; deferred to Affiliates |

---

### Part 4 — Customer dashboard

| Requirement | Status | Evidence |
|---|---|---|
| 4.1 Public discovery through QR/link without mandatory registration | ✅ | Public `/h`, `/g`, `/c`, `/b`, `/q`, `/offer`; no auth required |
| 4.2 High Street experience with business, image, product, description, CTA; swipe/scroll; open offer | ✅ | `StorefrontPage.tsx`, `OfferCard.tsx`; `/h/:slug` |
| 4.3 Group campaign experience, clearly grouped, not redirected to High Street | ✅ | `/g/:slug`; context-specific resolver |
| 4.4 Individual business campaign with own identity, terms, CTA, tracking | ✅ | `/c/:slug`; campaign-specific rotator/tracking |
| 4.5 Record interactions with session/offer/business/campaign/rotator/QR/timestamp/destination/type | ✅ | `TrackingEvent`; `TrackingService`; consent state |
| 4.6 Optional customer account through CHS consumer identity | ✅ | `CustomerProfile`; `CUSTOMER` role; customer SSO behind `FEATURE_CUSTOMER_ACCOUNTS` |
| Customer dashboard: overview, discover, saved offers, QR activity, coupons, redemptions, followed businesses, groups, notifications, account | ✅ | `/account/*` pages and `/customer/*` APIs |
| Save/revisit offers, coupon wallet, redemption history, follows, group discovery | ✅ | `SavedOffer`, `CouponRedemption`, follow models/services |
| QR activity where privacy/consent permits | ✅ | `GET /customer/activity` includes QR context when `analyticsOptIn` is set |

Note: customer accounts are implemented but **feature-flagged**; production CHS consumer SSO still needs staging validation.

---

### Part 5 — Account Manager / Agent dashboard

| Requirement | Status | Notes |
|---|---|---|
| 5.2 Homepage: assigned businesses, tasks, catalog, offers, campaign requests, participation, QR, submitted/completed work, performance, messages | ❌ / ⚪ | Entire local agent/AM surface removed by D10 |
| 5.3 Receive assignment, accept it, see assigned businesses | ❌ / ⚪ | No assignment model or agent workspace |
| 5.4 Review business profile using existing CHS/MCOM data | ❌ / ⚪ | Not available locally |
| 5.5 Help upload products/services, preview and submit, record prepared-by-agent | ❌ / ⚪ | `preparedByAgentId` removed from the model |
| 5.6 Help create offers/coupons; cannot publish unapproved content | ❌ / ⚪ | Not available locally |
| 5.7 Help prepare campaign requests and record authorisation | ❌ / ⚪ | Not available locally |
| 5.8 Monitor assigned businesses’ promotion statuses | ❌ / ⚪ | Not available locally |
| 5.9 Task lifecycle, audit trail, review/return/completion | ❌ / ⚪ | `Task`/`TaskSubmission` removed |
| 5.10 Account Manager vs Agent permissions, configurable by Admin | ❌ / ⚪ | Roles do not exist in this codebase |

This is the biggest difference between the supplied storyline and the codebase. It is deliberate per **D10**, but the compensating **247GBS Affiliates integration (`INT-01`) is still outstanding**.

---

### Part 6 — End-to-end workflow

| Requirement | Status | Notes |
|---|---|---|
| Business enters, content prepared, admin approves, offer enters rotator, customer scans, engagement recorded, business sees results | ✅ | The full business/admin/customer flow is implemented and seeded |
| Account Manager assigned and Agent prepares content as part of that workflow | ❌ / ⚪ | This step exists only in 247GBS Affiliates and is not integrated |

---

### Part 7 — Three campaign routing scenarios

| Requirement | Status | Evidence |
|---|---|---|
| High Street QR resolves to the High Street rotator | ✅ | `QRCode.destinationType = HIGH_STREET`; `/public/q/:code/resolve` |
| Group QR resolves to the Group campaign | ✅ | `GROUP` destination; `/g/:slug` |
| Business QR resolves to the Business campaign | ✅ | `BUSINESS_CAMPAIGN`; `/c/:slug` |
| Destinations cannot be confused or redirected to unapproved URLs | ✅ | Controlled resolver, versioned links, no client-supplied destination |

---

### Part 8 — Roles and permissions

| Requirement | Status | Notes |
|---|---|---|
| Business: own profile/content, submit, request campaigns, no rotator control | ✅ | Enforced by `BusinessScopeService`, role guards |
| Admin: all content, approvals, rotator control, QR, analytics | ✅ | Enforced by role guards |
| Customer: own saved/coupon/follow data, no admin/business access | ✅ | `CustomerScopeService`, role guards |
| Agent / Account Manager permissions | ❌ / ⚪ | No local roles; permissions matrix rows are not applicable to this repo |

---

### Part 9 — Data model

| Entity group | Status | Notes |
|---|---|---|
| Business, BusinessProduct, BusinessService, PromotionalOffer, Coupon | ✅ | Present |
| Rotator, RotatorItem | ✅ | Present; location represented through `HighStreet` rather than a separate `RotatorLocation` table |
| Group, GroupMembership | ✅ | Present |
| Campaign, CampaignParticipant, CampaignTarget, CampaignRequestItem | ✅ | Present |
| QRCode, DynamicLink | ✅ | Present |
| TrackingEvent, Lead, Conversion | ✅ | Present |
| Approval, Notification, AuditLog | ✅ | Present |
| Agent, AccountManager, BusinessAssignment, Task | ❌ / ⚪ | Removed/moved to 247GBS Affiliates |
| Separation between rotator, campaign, rotator item, QR, dynamic link, tracking event | ✅ | Enforced as distinct models |

---

### Part 10 — Acceptance criteria

| Area | Status |
|---|---|
| Business dashboard: CHS entry, retrieved details, catalog/offers, preview, submit, High Street/group view, campaign request, QR/links, performance | ✅ |
| Business communicates with assigned support person | 🟡 support desk exists; named AM/Agent does not |
| Admin: businesses, approvals, High Street/group/individual/brand campaigns, rotation control, QR/destinations, analytics, preview/test | ✅ |
| Admin: assign Account Managers/Agents and review tasks | ❌ / ⚪ |
| Customer: public browsing, correct QR routing, browse/open offers, optional registration, saved offers, redemption | ✅ |
| Customer registration through real CHS consumer flow | ✅ implemented; staging UAT still pending |
| Account Manager / Agent dashboard acceptance criteria | ❌ / ⚪ |
| System-wide separation of contexts, attribution, expiry, mobile, preview | ✅ (mobile device sign-off still pending as a launch check) |

---

### Part 11 — Delivery priority

| Phase | Status |
|---|---|
| Phase 1 — core foundation | ✅ Complete |
| Phase 2 — High Street rotator | ✅ Complete |
| Phase 3 — campaigns and brands | ✅ Complete |
| Phase 4 — QR and analytics | ✅ Complete |
| Phase 5 — customer and operational improvements | ✅ Complete |
| Phase 6 — launch hardening | 🟡 Code complete; external UAT, staging load test, penetration test and go-live sign-off pending |
| 247GBS Affiliates integration (`INT-01`) | ❌ Not implemented |

---

## 3. Missing / partial features to add

### Priority 1 — Required if the supplied document is authoritative

1. **Agent / Account Manager dashboard (Part 5)** with:
   - assigned businesses, accept assignment;
   - task creation, acceptance, progress, submission, review, return, completion;
   - product/service and offer preparation on behalf of a business;
   - campaign request preparation;
   - promotion monitoring;
   - audit trail and performance reporting;
   - role-scoped permissions distinct from Admin and Business.
2. **Admin assignment and task management (3.10)**:
   - add/reassign AMs and Agents;
   - create tasks, monitor completion, review submitted work;
   - view agent performance.
3. **Business visibility of the assigned AM/Agent (2.8)**:
   - name, role, contact/messaging;
   - current tasks and pending requests;
   - campaign support status.
4. **Permissions matrix enforcement (Part 8)** for the two new roles.
5. **Data model additions**: `Agent`, `AccountManager`, `BusinessAssignment`, `Task` (and submission/review records).
6. **Audit and notifications** for assignments, task lifecycle and agent-prepared content.

> Important: this contradicts locked decision **D10**. If D10 still stands, these should **not** be rebuilt locally. Instead, Part 5 of the storyline must be satisfied by the **247GBS Affiliates integration**.

### Priority 1 alternative — If D10 remains the source of truth

Implement **`INT-01`** (backend-to-backend integration) and add read-only surfaces in MCOMLinks:

- business sees its assigned AM/Agent contact and open tasks;
- business can request help that creates a task in Affiliates;
- MCOMLinks reads assignment/task status back (read-only);
- agent-prepared content is attributed back to the business;
- admin can see assignment/task status without hosting the identity.

This is currently the gap that breaks the Part 6 end-to-end storyline.

### Priority 2 — Genuine functional partials

1. **MCOM Mall reuse** — add a picker that imports existing MCOM Mall products/services and stores `mcomProductId`/`mcomServiceId`/`mcomMallUrl`, avoiding duplicate records.
2. **Catalog-linked promotions** — let a promotion select an existing `BusinessProduct`/`BusinessService` (`productId`/`serviceId`) from the business catalog instead of retyping details.
3. **Admin content correction** — allow authorised admins to edit/correct promotional content, not only approve/reject/request changes.
4. **Group coordinator self-service** — use the existing `coordinator` membership role for group-level coordination, still subject to 247GBS approval.
5. **Affiliate/sponsor tracking parameters** — add explicit affiliate/UTM tracking fields and sponsor attribution for brand/partner campaigns.
6. **Explicit participation approval** — if 247GBS wants an approval gate rather than implicit High Street/group eligibility, add a participation status.

### Priority 3 — Launch readiness (not product features)

The Phase 6 checklist still marks these as external/pending:

- staging load test at expected peak;
- third-party penetration test and retest;
- real 247GBS/business UAT;
- customer CHS consumer SSO UAT;
- production monitoring/alerts/on-call;
- backup/rollback rehearsal in staging;
- go-live sign-off.

---

## 4. What is already complete enough to demonstrate

- Business can enter through CHS, manage catalog and promotions, submit for approval, request campaigns, see participation, QR codes and performance.
- Admin can manage businesses, approvals, High Street rotators, group rotators, business campaigns, brand/partner campaigns, QR codes, destinations, analytics and the support desk.
- Customers can browse without registering, scan context-specific QR codes, open offers, register optionally, save offers, follow businesses/groups and redeem coupons.
- Three public destinations remain distinct and correctly attributed.
- Rotators are centrally controlled; businesses cannot publish or alter them.
- Tracking, consent, leads, conversions, reporting and audit are implemented.

## 5. Conclusion

The codebase meets the **business, admin, customer, rotator, QR and analytics** requirements of the document. It does **not** meet the **Account Manager / Agent** requirements locally, by deliberate architectural decision. To say the system fully matches the supplied document, either:

1. reverse D10 and build the fourth dashboard and task/assignment model locally, or
2. keep D10 and complete the 247GBS Affiliates integration plus read-only AM/Agent visibility in MCOMLinks.

Separately, the MCOM Mall reuse and catalog-linked promotion flows are the most visible business-dashboard gaps that are unrelated to the agent decision.
