#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

DEV_DB="${DEV_DB:-crm}"
TEST_DB="${TEST_DB:-crm_test}"

for db in "$DEV_DB" "$TEST_DB"; do
    echo "==> Dropping '$db' (forcing disconnect of any open clients)"
    dropdb -h localhost --if-exists --force "$db"

    echo "==> Creating fresh '$db'"
    createdb -h localhost "$db"
done

echo
echo "==> Done. Restart the backend (bin/run.sh, or your existing process) to"
echo "    apply migrations and re-seed the demo tenant."
