#!/usr/bin/env bash
# Restore PostgreSQL from a backup directory created by backup.sh
# Usage: ./install/restore.sh backups/20260809T120000Z
set -euo pipefail
INSTALL_DIR="${INSTALL_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
SRC="${1:-}"
if [[ -z "$SRC" ]]; then
  echo "Usage: $0 <backup-dir>"
  echo "Example: $0 backups/20260809T120000Z"
  exit 1
fi
if [[ ! -f "$SRC/postgres.dump" ]]; then
  echo "Missing $SRC/postgres.dump"
  exit 1
fi

cd "$INSTALL_DIR"
# shellcheck disable=SC1091
set -a; source .env; set +a

echo "WARNING: This will overwrite the current database."
echo "Press Ctrl+C within 5s to abort..."
sleep 5

echo "==> Restoring PostgreSQL..."
docker compose exec -T postgres pg_restore -U "${POSTGRES_USER:-neostore}" -d "${POSTGRES_DB:-neostore}" --clean --if-exists < "$SRC/postgres.dump" \
  || docker compose exec -T postgres pg_restore -U "${POSTGRES_USER:-neostore}" -d "${POSTGRES_DB:-neostore}" --clean --if-exists -Fc < "$SRC/postgres.dump"

echo "==> Restarting API..."
docker compose restart api
echo "==> Restore finished. Verify: curl -sS localhost/api/health"
echo "Restore drill: complete a backup, restore to a staging host, then hit /api/health and login."
