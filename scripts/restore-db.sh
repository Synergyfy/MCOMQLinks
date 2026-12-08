#!/usr/bin/env bash
set -euo pipefail

# MCOM Links PostgreSQL restore.
#
# Usage:
#   BACKUP_FILE=./backups/mcomlinks-....dump ./scripts/restore-db.sh
#   BACKUP_FILE=... TARGET_DATABASE_URL=postgresql://... ./scripts/restore-db.sh
#
# Safety:
#   - Refuses to run without CONFIRM_RESTORE=YES.
#   - Refuses to restore over the source database unless ALLOW_SAME_DB=YES.
#   - Uses --clean --if-exists so the target is rebuilt from the dump.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/apps/backend/.env}"

read_env() {
  local key="$1"
  if [[ -n "${!key:-}" ]]; then
    printf '%s' "${!key}"
    return
  fi
  if [[ -f "$ENV_FILE" ]]; then
    grep -E "^${key}=" "$ENV_FILE" | head -1 | cut -d= -f2-
  fi
}

if [[ "${CONFIRM_RESTORE:-}" != "YES" ]]; then
  echo "Refusing to restore without CONFIRM_RESTORE=YES" >&2
  exit 1
fi

BACKUP_FILE="${BACKUP_FILE:-}"
if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  echo "ERROR: BACKUP_FILE must point to a pg_dump custom-format file" >&2
  exit 1
fi

SOURCE_URL="$(read_env DATABASE_URL)"
TARGET_URL="${TARGET_DATABASE_URL:-${DATABASE_URL:-}}"
if [[ -z "$TARGET_URL" ]]; then
  echo "ERROR: TARGET_DATABASE_URL is not set" >&2
  exit 1
fi

if [[ "$TARGET_URL" == "$SOURCE_URL" && "${ALLOW_SAME_DB:-}" != "YES" ]]; then
  echo "Refusing to restore over the source database. Set ALLOW_SAME_DB=YES to override." >&2
  exit 1
fi

echo "Restoring $BACKUP_FILE into the target database"
pg_restore \
  --dbname="$TARGET_URL" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --single-transaction \
  --exit-on-error \
  "$BACKUP_FILE"

echo "Restore complete. Run the readiness check and smoke tests next:"
echo "  curl -fsS http://localhost:6007/health"
