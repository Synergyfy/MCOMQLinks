# Phase 6 — Load, Backup and Restore Report

- **Date:** 2026-12-03
- **Status:** ✅ Local baseline and restore rehearsal completed · ⏳ staging load
  test pending
- **Tooling:** `scripts/load-test.mjs`, `scripts/backup-db.sh`,
  `scripts/restore-db.sh`

---

## 1. Load baseline

Environment:

- local single-instance NestJS backend;
- local PostgreSQL;
- throttling disabled only on the load-test instance
  (`THROTTLE_DISABLED=true`, port 6018);
- targets: `/h/peckham-high-street`, `/g/peckham-independents`, `/b/247gbs`;
- 20 concurrent workers, 8 seconds.

Result:

```json
{
  "requests": 1488,
  "errors": 0,
  "errorRate": 0,
  "requestsPerSecond": 183.98,
  "latencyMs": {
    "min": 57,
    "p50": 91,
    "p95": 170,
    "p99": 468,
    "max": 718
  }
}
```

Interpretation:

- This is a local development baseline, not a production capacity claim.
- The queries are uncached and hit PostgreSQL per request.
- p95 under 200ms at ~184 req/s is a reasonable starting point.
- The staging test should use the production database tier, realistic data
  volume, throttling disabled only for the load target, and distributed source
  IPs or a load generator allowlisted at the ingress.

### Expected production factors

- CDN/WAF may absorb static and repeated storefront reads.
- Rotator writes (impressions/scan counters) are the main DB writes.
- Long-term scale option: cache public rotator responses briefly or add daily
  aggregates in a later phase.

### Recommended staging gates

- p95 < 500ms at expected peak for storefront reads.
- p95 < 800ms for QR resolve.
- 5xx error rate < 1%.
- No connection-pool exhaustion.
- Tracking ingest sustains expected scans without lag.

---

## 2. Backup rehearsal

Command:

```bash
BACKUP_DIR=/tmp/opencode/backups ./scripts/backup-db.sh
```

Result:

- custom-format dump created;
- `pg_restore --list` verified the archive;
- size: approximately 344 KB for the seeded local database;
- retention cleanup enabled via `BACKUP_RETENTION_DAYS`.

---

## 3. Restore rehearsal

A disposable Postgres 17 container was used so the source database was never
overwritten:

```bash
podman run -d --rm --name mcomlinks-restore-test \
  -e POSTGRES_PASSWORD=test -e POSTGRES_DB=mcom_links \
  -p 55435:5432 docker.io/library/postgres:17-alpine

BACKUP_FILE=... \
TARGET_DATABASE_URL=postgresql://postgres:test@127.0.0.1:55435/mcom_links \
CONFIRM_RESTORE=YES ./scripts/restore-db.sh
```

Restored row counts matched the source seed:

| Table | Restored rows |
|---|---:|
| `BusinessProfile` | 3 |
| `CustomerProfile` | 2 |
| `TrackingEvent` | 2545 |
| `Rotator` | 6 |

The restore completed with `--single-transaction --exit-on-error`.

### Note

The local database role cannot create new databases, so the rehearsal used a
disposable container. For staging/production, the database owner or platform
operator should run the same script against a temporary database.

---

## 4. Retention dry run

```bash
pnpm --filter backend run db:prune-tracking
```

The command prints counts for tracking events, leads, conversions, coupon
redemptions, legacy activity and customer consent older than the cutoff. Re-run
with `--apply` to delete.

Audit logs are intentionally excluded and retained for 7 years.

---

## 5. Rehearsal checklist

- [x] Dump created and archive verified.
- [x] Restore runs with confirmation guard.
- [x] Source DB not overwritten.
- [x] Row counts match.
- [x] Retention dry run works.
- [ ] Repeat against staging with production-sized data.
- [ ] Record restore duration and RPO/RTO in the launch checklist.
- [ ] Confirm backup storage encryption and access control.
