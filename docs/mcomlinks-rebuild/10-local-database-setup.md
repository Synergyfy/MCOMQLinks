# Local Database Setup — PostgreSQL

This is the reproducible setup for a local MCOM Links database.

> Do **not** use `prisma db push` as the migration mechanism. It mutates the
> schema directly and can hide a missing statement in the hand-written SQL
> migrations. Use `prisma migrate deploy` for the tracked baseline, then the
> SQL files below.

## 1. Database and role

The local PostgreSQL 18 instance runs on `127.0.0.1:5432`.

```bash
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mcom_links') THEN
    CREATE ROLE mcom_links LOGIN PASSWORD 'replace-with-local-password';
  ELSE
    ALTER ROLE mcom_links WITH LOGIN PASSWORD 'replace-with-local-password';
  END IF;
END $$;
SQL

createdb -h 127.0.0.1 -p 5432 -U postgres -O mcom_links mcom_links
```

Use a dedicated role rather than the `postgres` superuser.

## 2. Backend environment

`apps/backend/.env` is gitignored. Point it at the local database:

```dotenv
DATABASE_URL=postgresql://mcom_links:replace-with-local-password@127.0.0.1:5432/mcom_links
DIRECT_URL=postgresql://mcom_links:replace-with-local-password@127.0.0.1:5432/mcom_links
```

If the password contains URL-reserved characters, percent-encode them in the
URL. For example `#` becomes `%23`.

## 3. Apply the schema

From `apps/backend`:

```bash
# 1. Tracked Prisma baseline
pnpm exec prisma migrate deploy

# 2. Legacy baseline tables that predate the tracked migrations, and
#    updatedAt default reconciliation
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/baseline-schema-reconcile.sql

# 3. Hand-written phase migrations, in order
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/phase0-migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/phase1-migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/phase1-remove-agent-workspace.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/phase1-completion.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/phase2-migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/phase3-migration.sql

# 4. Phase 2/3 fixture validation (read-only on a fresh database)
pnpm db:backfill-phase2
pnpm db:backfill-phase3

# 5. Demo data
pnpm seed
```

## 4. Verify migration parity

This is read-only and must print:

```text
-- This is an empty migration.
```

```bash
pnpm exec prisma migrate diff \
  --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script
```

## 5. Run the app

```bash
# Backend
pnpm --filter backend start:dev

# Frontend (separate terminal)
pnpm --filter mcom_link dev
```

Backend: `http://localhost:6007`  
Frontend: `http://localhost:6004`  
Admin login: `admin@mcomlinks.com` / `password123`

## 6. Current local connection

The running local setup uses:

| Setting | Value |
|---|---|
| Host | `127.0.0.1` |
| Port | `5432` |
| Database | `mcom_links` |
| Role | `mcom_links` |
| Password | stored in `apps/backend/.env` (gitignored) |

Do not commit the password. The role owns the database and is not a superuser.
