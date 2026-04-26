#!/usr/bin/env bash
# Drops and recreates the local 'crm' database. Restart the backend afterwards
# to re-run Flyway migrations and re-seed the demo tenant (under the 'dev' profile).
set -euo pipefail

cd "$(dirname "$0")"

DEV_DB="${DEV_DB:-crm}"

echo "==> Dropping '$DEV_DB' (forcing disconnect of any open clients)"
dropdb -h localhost --if-exists --force "$DEV_DB"

echo "==> Creating fresh '$DEV_DB'"
createdb -h localhost "$DEV_DB"

echo
echo "==> Done. Restart the backend (./run.sh, or your existing process) to"
echo "    apply migrations and re-seed the demo tenant."
