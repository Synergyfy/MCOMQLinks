# Phase 2 Acceptance Report — High Street Rotator

- **Date:** 2026-12-03
- **Environment:** local PostgreSQL `mcom_links` on `127.0.0.1:5432`
- **Backend:** `http://localhost:6007`
- **Frontend:** `http://localhost:6004`
- **Branch:** `feat/phase-2-high-street-rotator`
- **Seed:** clean demo fixture after the pass

## Result

**18 / 18 API checks passed. Browser navigation and admin preview passed.**

The acceptance pass created one temporary “Acceptance Test High Street”, which
was archived during the run. The database was reset with
`pnpm --filter backend seed` afterwards, so the final demo state is clean.

## API checks

| Check | Result | Evidence |
|---|---|---|
| Admin login | PASS | token acquired |
| Peckham rotator exists | PASS | active rotator with 2 eligible items |
| Real approved content | PASS | eligible = 2 |
| Sequential alternation | PASS | Fashion Hub → Bella’s Boutique → Fashion Hub |
| Business suspension removes content | PASS | after suspend: Fashion Hub, eligible = 1 |
| Business reactivation restores content | PASS | eligible = 2 |
| Paused item is skipped | PASS | after pause: Fashion Hub, eligible = 1 |
| All items paused → branded fallback | PASS | `fallback-branded`, type `default` |
| No cross-High-Street leakage | PASS | Demo Mall → `fallback-branded`, eligible = 0 |
| Admin preview | PASS | 6 previewed items, 2 eligible |
| Rotator pause | PASS | status `paused`, public fallback |
| Rotator resume | PASS | status `active`, eligible = 2 |
| Rotator close | PASS | status `closed`, public fallback |
| Rotator reactivate | PASS | status `active`, eligible = 2 |
| Activation guard on empty rotator | PASS | HTTP 400 |
| High Street archive | PASS | status `archived` |
| Fallback test endpoint | PASS | type `default` |
| Canonical `/h` link | PASS | `/h/peckham-high-street` |

## Browser checks

- Customer storefront loads real Peckham content.
- Next navigation advanced Fashion Hub → Bella’s Boutique.
- Previous navigation returned to the prior item.
- A simulated left swipe advanced to the next item.
- A simulated right swipe returned to the previous item.
- No console errors.
- Admin `/admin/rotators` rendered the Peckham workspace.
- Preview modal displayed 8 sequential selections with 2 eligible items.
- No console errors.

## Post-pass reset

```bash
pnpm --filter backend seed
```

Final state:

| High Street | Rotator | Items |
|---|---|---|
| Peckham High Street | active | 2 |
| Demo Mall Central Hub | draft | 0 |

## Sign-off

- **P2-45** product-owner sign-off on rotator behaviour and mobile UX:
  **approved 2026-12-03**. This report is the evidence package.

## Open items

- **P2-38** low-end mobile / slow-network profiling remains deferred to
  Phase 6 hardening.
