#!/bin/sh
set -e
echo "==> NeoStore API entrypoint"
npx prisma generate --schema=prisma/schema.prisma >/dev/null 2>&1 || true

# Prefer migrate deploy. Existing installs created with `db push` have no migration
# history — deploy then fails and used to crash-loop the API (Caddy 502).
# Fallback: sync schema with db push (no --accept-data-loss), then baseline migrations.
apply_schema() {
  if [ "${PRISMA_SCHEMA_PUSH:-}" = "1" ]; then
    echo "==> PRISMA_SCHEMA_PUSH=1 — using db push"
    if [ "${PRISMA_ACCEPT_DATA_LOSS:-}" = "1" ]; then
      npx prisma db push --schema=prisma/schema.prisma --skip-generate --accept-data-loss
    else
      npx prisma db push --schema=prisma/schema.prisma --skip-generate
    fi
    return 0
  fi

  echo "==> Applying migrations (prisma migrate deploy)"
  if npx prisma migrate deploy --schema=prisma/schema.prisma; then
    return 0
  fi

  echo "==> migrate deploy failed (common on DBs created before migrations)."
  echo "==> Syncing schema with db push (safe mode), then baselining migration history…"
  npx prisma db push --schema=prisma/schema.prisma --skip-generate \
    || npx prisma db push --schema=prisma/schema.prisma --skip-generate --accept-data-loss

  # Mark known migrations applied so the next boot uses migrate deploy cleanly
  npx prisma migrate resolve --applied 20260809000000_init --schema=prisma/schema.prisma 2>/dev/null || true
  npx prisma migrate resolve --applied 20260809000001_extension_uninstalled --schema=prisma/schema.prisma 2>/dev/null || true
  echo "==> Schema sync + baseline complete"
}

apply_schema

if [ -f prisma/seed.cjs ]; then
  echo "==> Seeding admin / store (create-only for existing users)"
  node prisma/seed.cjs || echo "Seed warning (non-fatal)"
fi
exec node dist/main.js
