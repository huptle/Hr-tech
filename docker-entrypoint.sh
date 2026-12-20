#!/bin/sh
set -e

if [ -z "${DATABASE_URL:-}" ]; then
  echo "FATAL: DATABASE_URL is not set" >&2
  exit 1
fi
if [ -z "${AUTH_SECRET:-}" ] || [ "${#AUTH_SECRET}" -lt 16 ]; then
  echo "FATAL: AUTH_SECRET is missing or shorter than 16 characters" >&2
  exit 1
fi

echo "[entrypoint] Applying Prisma schema..."
# NUI-30: no --accept-data-loss. A schema change that would drop a column or table with data now stops
# the start with a clear message, instead of silently deleting data. Such a change needs a planned migration.
prisma db push --skip-generate || {
  echo "[entrypoint] prisma db push refused or failed. If it says data would be lost, the schema change" >&2
  echo "[entrypoint] needs a planned migration (back up first). Nothing was changed in the database." >&2
  exit 1
}

echo "[entrypoint] Starting Next.js on :${PORT:-3000}..."
exec "$@"
