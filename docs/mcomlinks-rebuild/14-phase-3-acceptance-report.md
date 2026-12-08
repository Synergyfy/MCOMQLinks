# Phase 3 Acceptance Report — Campaigns

- **Date:** 2026-12-03
- **Environment:** local PostgreSQL `mcom_links` on `127.0.0.1:5432`
- **Backend:** `http://localhost:6007`
- **Frontend:** `http://localhost:6004`
- **Branch:** `feat/phase-3-campaigns`
- **Seed:** clean demo fixture after the pass

## Result

**7 / 7 core campaign checks passed**, plus business nomination, expiry and
browser checks.

The acceptance pass created temporary groups/campaigns and brand placements to
exercise negative and scheduling paths. The database was reset with
`pnpm --filter backend seed` afterwards.

## API checks

| Check | Result | Evidence |
|---|---|---|
| Distinct destinations | PASS | `/h` → HIGH_STREET, `/g` → GROUP, `/c` → BUSINESS_CAMPAIGN, `/b` → BRAND |
| Group rejects non-member content | PASS | HTTP 400 when adding a Fashion Hub item to a Bella-only group campaign |
| Preview before activation | PASS | Draft campaign preview returned eligible items without changing delivery state |
| Scheduling | PASS | Future campaign activated as `scheduled`; public group returned 0 eligible and branded fallback |
| Expiry | PASS | Past-end campaign returned 0 eligible and branded fallback |
| Business campaign does not alter High Street | PASS | High Street item IDs unchanged after business campaign pause/resume |
| Brand shared-rotator placement | PASS | Brand item placed into targeted Peckham rotator; eligible count changed from 2 to 3 |
| Campaign performance attribution | PASS | Activity grouped by `campaignId`; impressions/clicks returned |
| Business group nomination | PASS | Business nomination stored as `business_nomination`; Admin inclusion changed to `included` |

## Browser checks

- Admin `/admin/groups` rendered group detail, members and campaign list.
- Admin `/admin/campaigns` rendered campaign detail, content, participants and
  lifecycle actions.
- Admin `/admin/brands` rendered brand detail, content and campaigns.
- `/g/peckham-independents` loaded group campaign content and navigation.
- `/c/bellas-spring-weekend` loaded business campaign content.
- `/b/247gbs` loaded brand content; no console errors after image fallback.
- `/h/peckham-high-street` still loaded the Phase 2 High Street experience.
- Business dashboard `/dashboard/campaigns` loaded live campaigns, group
  membership and nomination controls.
- No console errors on the checked pages.

## Final demo state

| Arrangement | Public route | Status | Eligible items |
|---|---|---|---|
| Peckham High Street | `/h/peckham-high-street` | active | 2 |
| Peckham Independents | `/g/peckham-independents` | active | 2 |
| Bella’s Spring Weekend | `/c/bellas-spring-weekend` | active | 1 |
| 247GBS Shop Local | `/b/247gbs` | active | 1 |

## Sign-off

- **P3-28** product-owner sign-off on the three scenarios:
  **approved 2026-12-03**. This report is the evidence package.

## Open items

- Full QR resolver and richer report filtering remain Phase 4.
- Multi-instance cache invalidation remains Phase 6 hardening.
