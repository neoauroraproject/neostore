#!/usr/bin/env bash
# NeoStore PostgreSQL backup. Run on the host with Docker Compose available.
set -euo pipefail
INSTALL_DIR="${INSTALL_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
BACKUP_ROOT="${BACKUP_ROOT:-$INSTALL_DIR/backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="$BACKUP_ROOT/$STAMP"
mkdir -p "$OUT_DIR"

cd "$INSTALL_DIR"
# shellcheck disable=SC1091
set -a; source .env; set +a

echo "==> Dumping PostgreSQL..."
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-neostore}" -d "${POSTGRES_DB:-neostore}" --no-owner --format=custom > "$OUT_DIR/postgres.dump"

echo "==> Copying non-secret config snapshots..."
cp -f docker-compose.yml "$OUT_DIR/" 2>/dev/null || true
cp -f install/Caddyfile "$OUT_DIR/" 2>/dev/null || true
# Do NOT copy .env (secrets). Write a redacted inventory instead.
{
  echo "BACKUP_AT=$STAMP"
  echo "NEOSTORE_VERSION=${NEOSTORE_VERSION:-unknown}"
  echo "DOMAIN=${DOMAIN:-}"
  echo "STORE_SLUG=${STORE_SLUG:-}"
} > "$OUT_DIR/backup-meta.txt"

# Theme/extension configs live in Postgres; note for restore docs
echo "Theme and extension settings are included in postgres.dump" >> "$OUT_DIR/backup-meta.txt"

SIZE="$(du -sh "$OUT_DIR" | awk '{print $1}')"
echo "{\"ok\":true,\"at\":\"$STAMP\",\"path\":\"$OUT_DIR\",\"size\":\"$SIZE\"}" | tee "$BACKUP_ROOT/latest.json"
echo "==> Backup complete: $OUT_DIR ($SIZE)"
echo "WARNING: .env secrets were NOT copied. Keep a separate encrypted secret store."
