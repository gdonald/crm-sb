#!/usr/bin/env bash
# Builds the frontend, copies the bundles into the backend's static folder,
# and packages the Spring Boot jar (which now serves the SPA at /).
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -d frontend/node_modules ]; then
  echo "==> Installing frontend dependencies"
  (cd frontend && npm install)
fi

echo "==> Building frontend (vite)"
(cd frontend && npm run build)

echo "==> Copying frontend dist into backend/src/main/resources/static"
STATIC_DIR=backend/src/main/resources/static
find "$STATIC_DIR" -mindepth 1 ! -name '.gitkeep' -delete
cp -R frontend/dist/. "$STATIC_DIR"/

echo "==> Packaging backend jar"
(cd backend && ./mvnw --batch-mode --no-transfer-progress -DskipTests package)

JAR=$(ls -1 backend/target/crm-*.jar | grep -v original | head -n1)
echo
echo "==> Built $JAR"
echo "==> Run with: java -jar $JAR"
