# Central Hub Profile & Membership Sync

MCOM Links no longer treats its local business profile as the source of truth.
Businesses edit their profile in Central Hub (CHS), and CHS notifies MCOM Links
through two signed webhooks.

## 1. Webhook endpoints

Configure these in **CHS Console → App → Configuration** for the `mcom-links`
app:

| Console field | Value |
|---|---|
| Profile Update Endpoint | `https://<mcom-links-api>/webhooks/profile-updated` |
| Membership Update Endpoint | `https://<mcom-links-api>/webhooks/membership-updated` |

Local development (backend runs on port 6007):

```text
http://localhost:6007/webhooks/profile-updated
http://localhost:6007/webhooks/membership-updated
```

Saving either endpoint in Console automatically grants the app
`central:read`, the `mcom-central` audience, service access, and inbound access
to Central's B2B profile endpoint.

## 2. Required MCOM Links environment

```env
MCOM_SOLUTIONS_URL=https://auth.mcomsolutions.com
MCOM_CLIENT_ID=mcom-links
MCOM_CLIENT_SECRET=<from CHS Console>
MCOM_WEBHOOK_SECRET=<same webhook secret shown in CHS Console>
MCOM_FRONTEND_URL=https://mcomsolutions.com
```

`MCOM_FRONTEND_URL` is where the read-only MCOM Links settings page sends
business owners to edit their profile. Local CHS frontend: `http://localhost:3000`.

## 3. CHS app configuration

- `supportedRoles` must include `BUSINESS`.
- `platformSlug` should be `links` so membership bundles named "MCOM Links",
  "links" or "mcom-links" match.
- The membership plan's `includedApps` entry for MCOM Links should use a
  `planId` / `externalPlanId` that matches a local `Plan.id`, `Plan.slug` or
  `Plan.name`. If none matches, the package name is used and the plan lookup
  falls back gracefully.

## 4. Event handling

### `profile.updated`

The CHS payload only contains `data.userId` and `data.eventId`.

1. Verify `X-Mcom-Webhook-Signature`.
2. Deduplicate on `data.eventId` (`McomWebhookEvent` table).
3. Find the local user by `User.mcomUserId`.
4. Mint/cache a `central:read` service token.
5. Pull `GET /api/v1/ecosystem/profiles/:userId`.
6. Mirror the canonical profile into `BusinessProfile` / `CustomerProfile`.

### `profile.deleted`

Marks the local business suspended and removes `canAccess_links`. A later
restore (`profile.updated`) re-syncs the profile.

### `membership.updated`

Maps `data.package.externalPlanId` (or `packageName`) to a local `Plan`, then:

- `active` → set `BusinessProfile.subscriptionStatus = 'active'`, plan and
  expiry, and grant `canAccess_links`.
- `expired` / `cancelled` / `inactive` → downgrade to the default plan and
  revoke `canAccess_links`.

## 5. Database migration

```bash
cd apps/backend
npx prisma migrate deploy   # production/staging
# or
npx prisma migrate dev      # local
```

The migration adds the `McomWebhookEvent` deduplication table.

## 6. Editing from MCOM Links

The MCOM Links settings page is read-only. It calls
`GET /auth/mcom/profile-url`, which returns a role-aware CHS URL:

- `BUSINESS` → `/dashboard/business-profile`
- `CUSTOMER` → `/customer/profile`
- `ADMIN` → `/admin/console`

`PATCH /dashboard/settings` and `PATCH /businesses/me` no longer accept
Central-managed profile fields; only local branding colours remain editable.
