#!/bin/sh
set -e
echo "==> NeoStore API entrypoint"
npx prisma generate --schema=prisma/schema.prisma >/dev/null 2>&1 || true

if [ "${PRISMA_SCHEMA_PUSH:-}" = "1" ]; then
  echo "==> PRISMA_SCHEMA_PUSH=1 — using db push (dev only; may accept data loss)"
  if [ "${PRISMA_ACCEPT_DATA_LOSS:-}" = "1" ]; then
    npx prisma db push --schema=prisma/schema.prisma --skip-generate --accept-data-loss
  else
    npx prisma db push --schema=prisma/schema.prisma --skip-generate
  fi
else
  echo "==> Applying migrations (prisma migrate deploy)"
  npx prisma migrate deploy --schema=prisma/schema.prisma
fi

if [ -f prisma/seed.cjs ]; then
  echo "==> Seeding admin / store (create-only for existing users)"
  node prisma/seed.cjs || echo "Seed warning (non-fatal)"
fi
exec node dist/main.js
