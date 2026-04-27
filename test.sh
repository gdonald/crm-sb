#!/usr/bin/env bash
# Runs backend (Maven + JaCoCo coverage) and frontend (Vitest + V8 coverage) test suites.
# Backend tests connect to your local Postgres (5432) and use a dedicated `crm_test` database.
# Override host/user/password via TEST_DATABASE_URL / TEST_DATABASE_USERNAME / TEST_DATABASE_PASSWORD.
set -euo pipefail

cd "$(dirname "$0")"

if [ -z "${JAVA_HOME:-}" ] && [ -d /opt/homebrew/opt/openjdk@25 ]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@25
  export PATH="$JAVA_HOME/bin:$PATH"
fi

if [ -d /opt/homebrew/opt/node@25/bin ] && ! node --version 2>/dev/null | grep -q '^v25\.'; then
  export PATH="/opt/homebrew/opt/node@25/bin:$PATH"
fi

TEST_DB="${TEST_DB:-crm_test}"

echo "==> Ensuring '$TEST_DB' database exists on local Postgres"
if ! psql -h localhost -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$TEST_DB'" | grep -q 1; then
  createdb -h localhost "$TEST_DB"
fi

if [ ! -d frontend/node_modules ]; then
  echo "==> Installing frontend dependencies"
  (cd frontend && npm install)
fi

echo "==> Backend tests (with JaCoCo coverage)"
( cd backend && ./mvnw --batch-mode --no-transfer-progress verify )

echo
echo "==> Frontend lint"
( cd frontend && npm run lint )

echo
echo "==> Frontend type-check + build"
( cd frontend && npm run build )

echo
echo "==> Frontend tests (with V8 coverage)"
( cd frontend && npm run test:coverage )

echo
echo "==> All tests passed"
echo "==> Coverage reports:"
echo "    backend/target/site/jacoco/index.html"
echo "    frontend/coverage/index.html"
