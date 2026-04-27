#!/usr/bin/env bash
# Starts the Spring Boot backend and the Vite frontend dev server against
# your local Postgres on 5432. Ctrl+C stops both.
set -euo pipefail

cd "$(dirname "$0")"

if [ -z "${JAVA_HOME:-}" ] && [ -d /opt/homebrew/opt/openjdk@25 ]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@25
  export PATH="$JAVA_HOME/bin:$PATH"
fi

if [ -d /opt/homebrew/opt/node@25/bin ] && ! node --version 2>/dev/null | grep -q '^v25\.'; then
  export PATH="/opt/homebrew/opt/node@25/bin:$PATH"
fi

free_port() {
  local port=$1
  local pids
  pids=$(lsof -ti ":$port" 2>/dev/null || true)
  if [ -n "$pids" ]; then
    echo "==> Port $port is in use by PID(s) $pids — killing"
    kill $pids 2>/dev/null || true
    sleep 1
    pids=$(lsof -ti ":$port" 2>/dev/null || true)
    if [ -n "$pids" ]; then
      echo "    still alive; sending SIGKILL"
      kill -9 $pids 2>/dev/null || true
      sleep 1
    fi
  fi
}

free_port 8080
free_port 5173

DEV_DB="${DEV_DB:-crm}"

if ! psql -h localhost -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DEV_DB'" | grep -q 1; then
  echo "==> Database '$DEV_DB' not found — running ./reset-db.sh"
  ./reset-db.sh
fi

if [ ! -d frontend/node_modules ]; then
  echo "==> Installing frontend dependencies"
  (cd frontend && npm install)
fi

cleanup() {
  echo
  echo "==> Stopping backend and frontend..."
  kill "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "==> Starting backend  (logs prefixed [backend])"
( cd backend && ./mvnw --batch-mode --no-transfer-progress -q spring-boot:run 2>&1 \
    | sed -u 's/^/[backend]  /' ) &
BACKEND_PID=$!

echo "==> Starting frontend (logs prefixed [frontend])"
( cd frontend && npm run dev 2>&1 \
    | sed -u 's/^/[frontend] /' ) &
FRONTEND_PID=$!

echo
echo "==> Backend  http://localhost:8080"
echo "==> Frontend http://localhost:5173"
echo "==> Ctrl+C to stop"
echo

wait
