# MCOMLinks Operations Runbook

- **Version:** Phase 6 — 2026-12-03
- **Audience:** Engineering, 247GBS operations, on-call
- **Related:** [`21-phase-6-implementation-plan.md`](./21-phase-6-implementation-plan.md) ·
  [`22-phase-6-implementation.md`](./22-phase-6-implementation.md) ·
  [`28-phase-6-production-readiness-checklist.md`](./28-phase-6-production-readiness-checklist.md)

---

## 1. Production environment checklist

Set at minimum:

```env
NODE_ENV=production
APP_VERSION=1.0.0
JWT_SECRET=<32+ random chars from a secret manager>
MCOM_SOLUTIONS_URL=https://auth.mcomsolutions.com
MCOM_CLIENT_ID=...
MCOM_CLIENT_SECRET=...
MCOM_REDIRECT_URI=https://links.mcomsolutions.com/auth/mcom/callback
WEB_PUBLIC_URL=https://links.mcomsolutions.com
CORS_ALLOWED_ORIGINS=https://links.mcomsolutions.com
TRUST_PROXY_HOPS=1
BODY_LIMIT=1mb
METRICS_TOKEN=<random>
ENABLE_API_DOCS=false
QR_SCAN_DEDUPE_SECONDS=30
RETENTION_MONTHS=24
FEATURE_CUSTOMER_ACCOUNTS=true
FEATURE_CUSTOMER_DASHBOARD=true
FEATURE_CUSTOMER_DEV_LOGIN=false
```

Never set `THROTTLE_DISABLED=true` in production.

---

## 2. Deployment

1. Build artifacts:
   ```bash
   pnpm --filter backend build
   pnpm --filter mcom_link build
   ```
2. Back up the database:
   ```bash
   ./scripts/backup-db.sh
   ```
3. Apply migrations in order (see §3).
4. Deploy backend, then frontend.
5. Verify:
   ```bash
   curl -fsS https://<api>/health/live
   curl -fsS https://<api>/health
   curl -fsS -H "X-Metrics-Token: $METRICS_TOKEN" https://<api>/metrics | head
   ```
6. Run smoke checks from the UAT plan.
7. Watch error rate, p95, 429s and readiness for 30 minutes.

Recommended deployment order:

1. additive schema;
2. backend with new flags disabled;
3. frontend;
4. enable feature flags in the agreed order;
5. run reminders and backfills;
6. monitor.

---

## 3. Migration order

1. `prisma migrate deploy`
2. `baseline-schema-reconcile.sql`
3. `phase0-migration.sql`
4. `phase1-migration.sql`
5. `phase1-remove-agent-workspace.sql`
6. `phase1-completion.sql`
7. `phase2-migration.sql`
8. `phase3-migration.sql`
9. `phase4-migration.sql`
10. `phase5-migration.sql`
11. `phase6-migration.sql`
12. `db:backfill-phase2`
13. `db:backfill-phase3`
14. `db:backfill-phase4`
15. `db:backfill-phase5`
16. `pnpm --filter backend run seed` (non-production only)

Verify parity without `db push`:

```bash
cd apps/backend
npx prisma migrate diff --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma --script
```

Expected: `This is an empty migration.`

---

## 4. Rollback

### Application rollback

1. Redeploy the previous backend/frontend image.
2. Keep additive Phase 5/6 tables; do not drop them.
3. Disable new flags if the previous image does not know them:
   - `FEATURE_CUSTOMER_DASHBOARD=false`
   - `FEATURE_CUSTOMER_ACCOUNTS=false`
   - `FEATURE_OPERATIONAL_ALERTS=false`
4. Confirm `/health`, public storefront, QR resolver and business/admin login.

### Database rollback

Schema changes are additive. Prefer application rollback + restored backup:

```bash
BACKUP_FILE=/secure/backups/mcomlinks-<timestamp>.dump \
TARGET_DATABASE_URL="$DATABASE_URL" \
CONFIRM_RESTORE=YES ALLOW_SAME_DB=YES \
./scripts/restore-db.sh
```

Only run the restore when data loss is acceptable and approved by the incident
lead. Rehearse this quarterly.

### Feature-level rollback

| Feature | Flag |
|---|---|
| Customer accounts / SSO | `FEATURE_CUSTOMER_ACCOUNTS` |
| Customer dashboard | `FEATURE_CUSTOMER_DASHBOARD` |
| Customer notifications | `FEATURE_CUSTOMER_NOTIFICATIONS` |
| Customer data export | `FEATURE_CUSTOMER_DATA_EXPORT` |
| Support desk | `FEATURE_SUPPORT_DESK` |
| Operations alerts | `FEATURE_OPERATIONAL_ALERTS` |
| Managed QR / tracking / analytics | Phase 4 flags |
| Conversion webhook | `FEATURE_CONVERSION_WEBHOOK` |

---

## 5. Backup and restore

### Daily backup

```bash
BACKUP_DIR=/secure/backups ./scripts/backup-db.sh
```

- Custom-format dump.
- Verified with `pg_restore --list`.
- Retention via `BACKUP_RETENTION_DAYS`.
- Store off-host, encrypted, access-controlled.
- Alert if the job fails or the dump is unexpectedly small.

### Restore

```bash
BACKUP_FILE=/secure/backups/...dump \
TARGET_DATABASE_URL=postgresql://... \
CONFIRM_RESTORE=YES \
./scripts/restore-db.sh
```

Rehearse into a disposable database first. Record restore duration (RTO) and
accepted data loss window (RPO).

---

## 6. Monitoring and alerts

Scrape:

- `GET /metrics` with `METRICS_TOKEN`;
- `GET /health` every 30–60 seconds.

Alert rules: `docs/mcomlinks-rebuild/observability/alerts.yml`.

Dashboard: `docs/mcomlinks-rebuild/observability/grafana-dashboard.json`.

Watch:

- 5xx ratio > 5% for 5 minutes;
- p95 > 1s for 10 minutes;
- readiness failing for 2 minutes;
- sustained 429s;
- DB connection saturation;
- backup job failure;
- reminder job failure.

Logs are structured JSON. Correlate with `requestId` from the response header
and error body.

---

## 7. Scheduled jobs

### Reminders

External cron:

```bash
pnpm --filter backend db:operations-reminders
```

Recommended daily at 08:00 UTC. Dedupe keys make reruns safe.

### Retention

Dry run first:

```bash
pnpm --filter backend db:prune-tracking
```

Apply monthly after approval:

```bash
pnpm --filter backend db:prune-tracking -- --apply
```

Audit logs are retained for 7 years and are not pruned by this job.

### Backups

Daily; verify weekly; restore rehearsal quarterly.

---

## 8. Incident response

1. **Detect** — alert, readiness failure or user report.
2. **Triage** — check `/health`, error dashboard, recent deploys, DB status.
3. **Contain** — disable the relevant flag, pause the resolver/engine if needed,
   roll back the app, or scale/restart.
4. **Communicate** — notify 247GBS operations and the product owner.
5. **Recover** — restore service, verify public browsing, QR resolve and login.
6. **Review** — capture timeline, request IDs, root cause and follow-ups.

### Common incidents

| Symptom | First checks | Mitigation |
|---|---|---|
| 5xx spike | `/health`, logs, recent deploy | roll back, check DB |
| Readiness failing | DB reachable, credentials, pool | failover/restart, restore if needed |
| QR resolves fail | resolver logs, target status, DB | pause affected QR, verify destination |
| Auth failures | CHS status, client secret, rate limit | check config, clear abusive IP |
| Coupon over-limit | redemption logs, transaction errors | inspect limits, void bad redemptions |
| Reminder spam | dedupe keys, cron frequency | stop cron, fix keys, prune duplicates |
| High 429s | ingress IPs, rate limits | tune limits or block abusive source |

---

## 9. Support procedures

- Public browsing requires no account.
- Business/customer access issues: verify role and CHS identity first.
- Support threads are handled by 247GBS support; no Agent/AM identities exist in
  MCOMLinks.
- Customer data export/delete requests are handled through the customer privacy
  page or admin customer detail; both are audited.
- Never request or paste customer passwords, full card data or raw tokens in
  support threads.

---

## 10. Go-live and rollback rehearsal

Before launch:

- [ ] UAT signed.
- [ ] Pen-test findings closed or accepted.
- [ ] Backup/restore rehearsed in staging.
- [ ] Rollback rehearsed.
- [ ] Monitoring and alerts live.
- [ ] On-call rota and escalation published.
- [ ] Retention and deletion policy approved.
- [ ] Production checklist signed.
