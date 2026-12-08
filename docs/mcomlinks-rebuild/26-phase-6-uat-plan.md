# Phase 6 — UAT Plan and Sign-off

- **Date:** 2026-12-03
- **Status:** 📋 Ready to execute · external participants required
- **Environment:** staging with production-like data, CHS consumer SSO, email
  provider and monitoring enabled

---

## 1. Participants

| Role | Responsibility |
|---|---|
| Product owner | Scope and acceptance |
| 247GBS operations | Support desk, operations alerts, reminders |
| Business tester(s) | Business dashboard, content, campaigns, QR |
| Customer tester(s) | Public browsing, account, saved offers, coupons |
| Engineering | Environment, logs, fixes, evidence |

---

## 2. Test accounts and fixtures

Staging must have:

- one admin account;
- one active High Street with at least two approved businesses;
- one active group with two approved participants;
- one active business campaign;
- one active brand campaign;
- one managed QR per context;
- one customer with CHS consumer identity;
- one business with an active coupon;
- one business with no approved content (to exercise alerts).

Local seed credentials (development only):

- admin: `admin@mcomlinks.com` / `password123`
- customer: `customer@mcomlinks.com` / `password123`
- business: `bella@mcomlinks.com` (CHS in staging)

---

## 3. UAT scenarios

### A. Public browsing

- [ ] Open `/h/:slug` on mobile and desktop. Rotator shows approved items.
- [ ] Open `/g/:slug`, `/c/:slug`, `/b/:slug`. Each shows the correct context.
- [ ] Scan a printed/test QR. It resolves to the right experience.
- [ ] No registration wall appears.
- [ ] Consent banner appears once and does not block browsing.
- [ ] Reject analytics; browsing still works.
- [ ] Open an offer; CTA works (claim/redeem/redirect/call).
- [ ] Expired/paused/invalid QR shows a safe fallback.

### B. Customer account

- [ ] Sign in with a CHS consumer account.
- [ ] Dashboard shows counts and recent activity.
- [ ] Save an offer; reload and confirm it is saved.
- [ ] Unsave and re-save; no duplicates.
- [ ] Follow a business and a group.
- [ ] View followed businesses/groups.
- [ ] Open coupon wallet; conditions and remaining limits are correct.
- [ ] Redeem a coupon; confirmation and redemption history are correct.
- [ ] Repeat redemption respects the per-customer limit.
- [ ] Activity page shows QR/offer events when analytics consent is granted.
- [ ] Deny analytics; activity shows the consent empty state.
- [ ] Notifications page shows account/coupon messages.
- [ ] Privacy: change consent, export data, verify no IP/UA hashes.
- [ ] Delete account with typed confirmation; token becomes invalid.
- [ ] Confirm aggregate reporting remains after deletion.

### C. Business dashboard

- [ ] Business signs in via CHS.
- [ ] Profile, products/services, offers and campaigns load.
- [ ] Create/edit a draft offer; submit for approval.
- [ ] View participation status for High Street/group/campaign.
- [ ] QR page shows assigned codes; download artwork.
- [ ] Analytics overview loads; advanced gate behaves per plan.
- [ ] Support: create a thread, send a message, see admin reply.
- [ ] Notifications page shows reminder/support messages.
- [ ] Audit history is scoped to the business and read-only.
- [ ] Mobile navigation and bottom bar work.

### D. Admin

- [ ] Admin login works; non-admin cannot use the admin password form.
- [ ] Business list/detail and approval actions work.
- [ ] Campaign requests and campaign lifecycle work.
- [ ] QR management: create, change destination, pause/retire, audit.
- [ ] Customer list/detail, suspend/restore, export, delete.
- [ ] Support inbox: reply and status change.
- [ ] Operations alerts show the expected empty rotator/expiring content/
      approval/support items.
- [ ] Reminder preview and run are idempotent.
- [ ] Analytics: overview, funnel, breakdown, CSV.
- [ ] Audit log shows sensitive actions.

### E. Operations and reliability

- [ ] `/health` returns 200 with database OK.
- [ ] `/metrics` requires the configured token.
- [ ] Request IDs appear in responses and logs.
- [ ] Dashboard panels render and alert rules load.
- [ ] Backup completes; restore into a non-production DB matches counts.
- [ ] Reminder cron runs; dedupe prevents duplicates.
- [ ] Retention dry run and `--apply` behave as documented.
- [ ] Rollback: disable Phase 5/6 flags and roll back the app image; public
      browsing and Phase 2–4 still work.

### F. Security and accessibility

- [ ] Customer cannot access admin/business endpoints.
- [ ] Business cannot access another business’s data or support thread.
- [ ] Login rate limit returns 429 after repeated attempts.
- [ ] CORS rejects an unlisted origin in the browser.
- [ ] Keyboard-only journey through storefront → offer → redeem.
- [ ] Screen-reader pass on storefront and customer dashboard.
- [ ] 200%/400% zoom on public and dashboard pages.
- [ ] Reduced-motion preference respected.

---

## 4. Evidence to capture

- Screenshots or short recordings per scenario.
- Request IDs and log excerpts for failures.
- `pnpm audit --prod` output.
- Lighthouse JSON for audited pages.
- Load-test JSON.
- Backup/restore command output and row counts.
- UAT defect list with severity and owner.

---

## 5. Sign-off

| Area | Owner | Result | Date |
|---|---|---|---|
| Public browsing | Product | ☐ Pass ☐ Fail | |
| Customer accounts | Product | ☐ Pass ☐ Fail | |
| Business dashboard | 247GBS | ☐ Pass ☐ Fail | |
| Admin/operations | 247GBS | ☐ Pass ☐ Fail | |
| Analytics | Product | ☐ Pass ☐ Fail | |
| Security/pen test | Security | ☐ Pass ☐ Fail | |
| Accessibility | Product/QA | ☐ Pass ☐ Fail | |
| Backup/rollback | Engineering | ☐ Pass ☐ Fail | |
| Load test | Engineering | ☐ Pass ☐ Fail | |
| Go-live approval | Product owner | ☐ Approved ☐ Rejected | |

A failure blocks go-live until fixed and retested.
