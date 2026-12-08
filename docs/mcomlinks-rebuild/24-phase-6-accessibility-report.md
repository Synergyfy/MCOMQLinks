# Phase 6 — Accessibility Report

- **Date:** 2026-12-03
- **Tool:** Lighthouse (Chromium, desktop)
- **Status:** ✅ Audited surfaces pass at 100

---

## 1. Results

| Surface | Accessibility | Best practices | SEO |
|---|---|---|---|
| Public High Street storefront `/h/peckham-high-street` | **100** | 100 | 100 |
| Customer dashboard `/account` | **100** | 100 | 100 |
| Admin customers `/admin/customers` | **100** | 100 | 100 |

Before fixes:

- storefront accessibility 87;
- admin customers accessibility 89.

---

## 2. Fixes applied

### Structure and navigation

- Added `SkipLink` (“Skip to main content”).
- Added `id="main-content"` to the main landmark on public, customer, business
  and admin layouts.
- Preserved semantic `main`, `header`, `nav`, `footer` landmarks.

### Zoom and motion

- Removed `maximum-scale=1.0` and `user-scalable=no` from `index.html`.
- Added `prefers-reduced-motion` handling that disables long animations and
  smooth scrolling.

### Focus

- Added a global `:focus-visible` outline with a 3px blue ring and offset.
- Existing form controls keep their custom focus styling.

### Colour contrast

- Storefront exposure badge backgrounds darkened:
  - national `#1d4ed8`
  - hyperlocal `#047857`
  - nearby `#b45309`
- Storefront trust/footer text changed from `#94a3b8`/`#cbd5e1` to `#64748b`.
- Storefront rotator caption changed to `#64748b`.
- Bottom-nav inactive tab text changed to `#475569`; active to `#1d4ed8`.
- Consent privacy link underlined, not colour-only.

### Accessible names

- Admin close/collapse/open menu buttons have `aria-label`.
- Customer login email/password inputs have `aria-label`.
- Customer deletion confirmation, admin customer search/status, support subject,
  message and reply fields have labels.

### SEO / crawlers

- Added `public/robots.txt`:
  - allow public `/h`, `/g`, `/c`, `/b`, `/r`, `/q`, `/offer`, `/privacy`;
  - disallow `/admin`, `/dashboard`, `/account`, `/customer`, `/api-docs`.

---

## 3. Remaining manual checks

Lighthouse does not replace manual assistive-technology testing. Before launch:

- [ ] Keyboard-only walkthrough of storefront → offer → redeem → customer
      account → privacy.
- [ ] Screen-reader pass (NVDA/VoiceOver) on public storefront and customer
      dashboard.
- [ ] Zoom to 200% and 400% on storefront, customer, business and admin.
- [ ] Mobile touch-target review on the bottom navigation.
- [ ] Confirm consent banner focus order and dismissal.
- [ ] Confirm form error announcements and live regions where needed.

These are included in the UAT plan.
