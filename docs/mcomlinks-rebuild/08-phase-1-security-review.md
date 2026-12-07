# Phase 1 — Object-Level Authorization and Security Review

- **Status:** ✅ Complete — 2026-12-03
- **Scope:** Phase 1 business/admin APIs and the Central Hub login boundary
- **Evidence:** `apps/backend/src/**/*.spec.ts`, runtime smoke tests,
  `docs/mcomlinks-rebuild/06-ecosystem-boundaries.md`

## 1. Identity boundary

| Entry point | Allowed | Enforcement |
|---|---|---|
| `GET /auth/mcom/login` → CHS | Any CHS account may start the flow | CHS authenticates the user |
| `POST /auth/mcom/callback` | `BUSINESS` only | `ALLOWED_LINKS_ROLES` + `linkUserFromCentral()` |
| `POST /auth/login` | Local `ADMIN` only | `AuthService.login()` |
| Business APIs | `BUSINESS` only | `RolesGuard` + `BusinessScopeService` |
| Admin APIs | `ADMIN` only | `RolesGuard` |
| Agent / AM / affiliate / customer | **None** | Rejected at CHS callback; no local routes exist |

A local `ADMIN` is also rejected from CHS, so admin access can only be obtained
through the manual admin login.

## 2. Object-level authorization matrix

| Resource | Read | Write | Cross-business attempt |
|---|---|---|---|
| Business profile | Own only | Own only | 403 |
| Products | Own only | Own only | 403 |
| Services | Own only | Own only | 403 |
| Promotions | Own only | Own only | 403 |
| Promotion history | Own only | — | 403 |
| Participation nomination | Own only | Own only | 403 |
| Campaign requests | Own only | Own only | 403 |
| Admin resources | `ADMIN` only | `ADMIN` only | 403/401 |
| Notifications | Own only | Own only | scoped by `userId` |

`BusinessScopeService.assertBusinessAccess()` is the single check used by the
business services. Client-supplied `businessId` is ignored on `/businesses/me`;
the scope is always resolved from the authenticated user.

## 3. Privileged fields

Businesses cannot set any of the following through a DTO:

- `status` / approval outcome (only `draft` and `submitted` are accepted by the
  content workflow)
- `approvedAt`, `approvedById`, `rejectionReason`, `changesRequested`,
  `pausedAt`, `pauseReason`
- `version` (assigned by the server on submission)
- `participationInterest` except through the dedicated nomination endpoint
- `businessId` ownership
- billing / subscription / plan fields
- audit timestamps

Admin decisions are the only path to approval, rejection, change requests,
pause and resume.

## 4. Tests

`pnpm --filter backend test -- --runInBand` currently covers:

- `central.service.spec.ts` — `BUSINESS` allowed; `AGENT`, `CONSULTANT`,
  `ACCOUNT_MANAGER`, `PARTNER`, `CUSTOMER`, `ADMIN` rejected; local admin
  rejected from CHS.
- `business-scope.service.spec.ts` — admin access, owner access, cross-business
  denial, non-business role denial.
- `business.service.spec.ts` — ownership scoping, cross-business promotion and
  product denial, live revision versioning, participation nomination, CHS sync.
- `admin-core.service.spec.ts` — valid/invalid approval decisions, pause/resume
  and legacy offer projection.
- `domain.constants.spec.ts` — content, campaign and role state machines.

## 5. Data handling

- `Offer.businessId` is the stable ownership link; legacy name fallback is only
  for pre-Phase 0 rows.
- Cross-business reads return 403 rather than leaking existence.
- Audit entries are append-only and record actor, action, entity, business and
  before/after payloads.
- Email notifications are feature-flagged and only send when a provider URL is
  configured.
- MCOM tokens are stored encrypted by the existing Central integration.

## 6. Residual risks and follow-ups

1. **Live 247GBS integration** is not implemented (`INT-01`). No local agent or
   Account Manager identity exists in MCOM Links, so there is no local privilege
   surface to protect today. The future B2B client must use authenticated
   service calls and idempotent webhooks.
2. **Legacy local non-business users** may still exist in old databases. They
   have no route or role grant. Run
   `pnpm --filter backend run db:cleanup-legacy-agent-users` (dry-run) and then
   with `--apply` after review.
3. **CHS `CUSTOMER` login** is blocked until the customer dashboard exists. The
   allowlist must be updated deliberately when Phase 5 begins.
4. **Rate limiting and abuse controls** on public tracking/claim endpoints are
   outside Phase 1 and remain on the cross-cutting security backlog.
