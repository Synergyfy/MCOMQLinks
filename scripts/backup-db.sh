#!/usr/bin/env bash
set -euo pipefail

# MCOM Links PostgreSQL backup.
#
# Usage:
#   ./scripts/backup-db.sh
#   BACKUP_DIR=/var/backups/mcomlinks DATABASE_URL=postgresql://... ./scripts/backup-db.sh
#
# Environment:
#   DATABASE_URL          Required. Falls back to apps/backend/.env.
#   DIRECT_URL            Used when DATABASE_URL is not set.
#   BACKUP_DIR            Default: ./backups
#   BACKUP_RETENTION_DAYS Default: 14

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

DB_URL="$(read_env DATABASE_URL)"
if [[ -z "$DB_URL" ]]; then
  DB_URL="$(read_env DIRECT_URL)"
fi
if [[ -z "$DB_URL" ]]; then
  echo "ERROR: DATABASE_URL (or DIRECT_URL) is not set" >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
mkdir -p "$BACKUP_DIR"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$BACKUP_DIR/mcomlinks-$STAMP.dump"

echo "Backing up database to $FILE"
pg_dump "$DB_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="$FILE"

# Verify the dump can be listed before declaring success.
pg_restore --list "$FILE" >/dev/null
SIZE="$(du -h "$FILE" | cut -f1)"
echo "Backup complete: $FILE ($SIZE)"

if [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] && (( RETENTION_DAYS > 0 )); then
  find "$BACKUP_DIR" -name 'mcomlinks-*.dump' -type f -mtime "+$RETENTION_DAYS" -print -delete
fi
