# Ecosystem Boundaries — MCOM Links, Central Hub and 247GBS Affiliates

- **Status:** Enforced in code — 2026-12-03
- **Repos:** `mcom-links`, `central-hub-solution`, `247gbsaffiliates`

## 1. Login boundaries

| Role | Where they sign in | How | In MCOM Links? |
|---|---|---|---|
| `BUSINESS` | **MCOM Links** | Central Hub SSO | Yes — the only CHS role admitted |
| `ADMIN` | **MCOM Links admin** | Local email/password (`/admin/login`) | Yes, but never through CHS |
| `AGENT` | **247GBS Affiliates** | Central Hub SSO | No |
| `CONSULTANT` | **247GBS Affiliates** | Central Hub SSO | No |
| `ACCOUNT_MANAGER` | **247GBS Affiliates** | Central Hub SSO | No |
| `PARTNER` / affiliate | **247GBS Affiliates** | Central Hub SSO | No |
| `CUSTOMER` | Future MCOM Links customer surface | Central Hub SSO (reserved) | Not yet — blocked for now |

### Enforcement in MCOM Links

`apps/backend/src/mcom/central/central.service.ts`:

```ts
export const ALLOWED_LINKS_ROLES = ['BUSINESS'] as const;
```

`linkUserFromCentral()` rejects every other CHS role before creating or
updating a local user, including `AGENT`, `CONSULTANT`, `ACCOUNT_MANAGER`,
`PARTNER`, `CUSTOMER` and `ADMIN`. A local `ADMIN` account is also rejected
from the CHS path so admins must use the manual admin login.

The rejection message is returned to the login screen, so an agent who follows
the wrong link is told to use the 247GBS Affiliates dashboard rather than being
silently provisioned as a business.

## 2. Removed local surfaces

The following are no longer part of MCOM Links:

- `/agent` routes, agent pages, workspace pages and `AgentLayout`.
- `/workspace` backend module (businesses, tasks, accept/submit/review).
- Admin Assignments and Tasks screens.
- `BusinessAssignment`, `Task` and `TaskSubmission` models.
- `BusinessProfile.agentId` and `BusinessProfile.managingBusinesses`.
- `AgentCommLog` and `PromotionalItem.preparedByAgentId`.
- Agent/Account Manager roles in MCOM Links role constants.

The original business-facing support chat was removed because it represented
local business ↔ agent communication. Phase 5 reintroduces a deliberately
different **247GBS support desk**: threaded business ↔ support conversations
handled by admins, with no Agent/Account Manager identity, assignment or
performance data. Business ↔ agent / Account Manager work still goes through
247GBS Affiliates via a backend integration.

## 3. What stays in MCOM Links

- Business catalog, offers/coupons, approvals, campaign requests.
- Business participation visibility (High Street / group status, without
  configuring rotators).
- The 247GBS support desk (business ↔ support, admin-handled).
- Notifications and audit logging for business/admin actions.
- The local ADMIN console.

### Business profile ownership

Central Hub is the source of truth for the business profile (name, logo,
description, contact details, address, high street). MCOM Links mirrors it
through two signed Central webhooks:

- `POST /webhooks/profile-updated` — `profile.updated` / `profile.deleted`
- `POST /webhooks/membership-updated` — `membership.updated`

On `profile.updated`, MCOM Links pulls the canonical profile from
`GET /api/v1/ecosystem/profiles/:userId` using a `central:read` service token.
Business owners edit their profile in Central Hub; the MCOM Links settings page
is read-only and links to the Central Hub profile editor.

## 4. Backend-to-backend contract with 247GBS Affiliates

MCOM Links must never host agent or Account Manager identities. When a business
needs operational help (profile setup, content preparation, photography,
campaign assistance), MCOM Links will call the 247GBS Affiliates backend.

Planned configuration:

```env
# MCOM Links backend -> 247GBS Affiliates backend
AFFILIATE_API_URL=https://<affiliate-api-host>/api/v1
AFFILIATE_INTERNAL_API_KEY=<shared internal key>
```

Integration rules:

1. Business identity is the MCOM Links `BusinessProfile.id`; the central
   identity is `User.mcomUserId`.
2. 247GBS remains the source of truth for agents, Account Managers, their
   qualifications, task assignment, review and settlement.
3. Assignment and task status flow back into MCOM Links as read-only business
   visibility, not as local assignment records.
4. Every cross-service call must be authenticated (shared internal key or a
   signed service token) and auditable.
5. Affiliate acquisition/attribution stays in Central Hub
   (`BusinessProfile.acquiredByAffiliateId`, invitation tokens). MCOM Links must
   not recreate that data locally.

No 247GBS cross-service endpoints are implemented yet. This document records the
boundary; the integration is a later deliverable.
