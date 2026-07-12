#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi

DEPLOY_SSH="${DEPLOY_SSH:-}"
DEPLOY_DIR="${DEPLOY_DIR:-apps/crm}"
DEPLOY_SVC="${DEPLOY_SVC:-crm}"

if [ -z "$DEPLOY_SSH" ]; then
  echo "error: set DEPLOY_SSH to the server ssh target, e.g. DEPLOY_SSH=gd@crm12.com bin/deploy.sh" >&2
  exit 1
fi

echo "==> Building"
bin/build.sh

JAR=$(ls -1 backend/target/crm-*.jar | grep -v original | head -n1)
if [ -z "$JAR" ]; then
  echo "error: no jar found under backend/target" >&2
  exit 1
fi

REMOTE_TMP="/tmp/crm-deploy.jar"

echo "==> Uploading $JAR to $DEPLOY_SSH:$REMOTE_TMP"
scp "$JAR" "$DEPLOY_SSH:$REMOTE_TMP"

echo "==> Installing and restarting $DEPLOY_SVC (systemd --user) on $DEPLOY_SSH"
ssh "$DEPLOY_SSH" "set -e
  export XDG_RUNTIME_DIR=/run/user/\$(id -u)
  mkdir -p '$DEPLOY_DIR'
  mv -f '$REMOTE_TMP' '$DEPLOY_DIR/crm.jar'
  systemctl --user restart '$DEPLOY_SVC'
  systemctl --user --no-pager --lines=0 status '$DEPLOY_SVC'"

echo
echo "==> Deployed. Logs: ssh $DEPLOY_SSH 'journalctl --user -u $DEPLOY_SVC -f'"
