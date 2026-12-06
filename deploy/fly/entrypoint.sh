#!/usr/bin/env bash
#
# Starts one DeerFlow preview inside a single Fly Machine: nginx on :2026 in
# front of the Gateway (:8001) and the frontend (:3000), both on loopback.
#
#   entrypoint.sh                       start the preview
#   entrypoint.sh render-nginx <conf>   print the preview nginx config
#   entrypoint.sh seed-admin <url>      create the admin account through <url>
#
set -euo pipefail

# Turns docker/nginx/nginx.conf into the preview config. awk, not sed, so the
# contract tests give the same answer with BSD and GNU tools.
render_nginx() {
  awk '
    # Docker embedded DNS does not exist on a Fly Machine; loopback needs none.
    /resolver 127\.0\.0\.11/ { next }
    { gsub(/gateway:8001/, "127.0.0.1:8001"); gsub(/frontend:3000/, "127.0.0.1:3000"); print }
    # The password wall covers the whole server. Exact /health stays open so a
    # deploy can read which release is running.
    /server_name _;/ {
      print "        auth_basic \"Vexton preview\";"
      print "        auth_basic_user_file /etc/nginx/preview.htpasswd;"
      print "        location = /health { auth_basic off; proxy_pass http://127.0.0.1:8001; proxy_set_header Authorization \"\"; }"
    }
    # The Gateway skips its CSRF check for a request that carries Authorization,
    # and the browser sends the wall password that way on every request.
    /proxy_pass / { print "            proxy_set_header Authorization \"\";" }
  ' "$1"
}

if [ "${1:-}" = "render-nginx" ]; then
  render_nginx "$2"
  exit 0
fi

# Creates the admin account with the wall password, so the owner logs in
# without /setup. 409 means a previous boot already created it. The password
# reaches Python only through the environment, and the response body is never
# printed because a validation error echoes the submitted input.
seed_admin() {
  PREVIEW_ADMIN_EMAIL="${PREVIEW_ADMIN_EMAIL:-admin@vexton.ai}" python3 - "$1" <<'PY'
import json, os, sys, urllib.error, urllib.request

email = os.environ["PREVIEW_ADMIN_EMAIL"]
body = json.dumps({"email": email, "password": os.environ["PREVIEW_PASSWORD"]}).encode()
request = urllib.request.Request(sys.argv[1].rstrip("/") + "/api/v1/auth/initialize", data=body, headers={"Content-Type": "application/json"})
try:
    status = urllib.request.urlopen(request, timeout=30).status
except urllib.error.HTTPError as error:
    status = error.code
except OSError as error:
    sys.exit(f"preview admin account not created: {error}")
if status == 201:
    print(f"preview admin account created for {email}")
elif status == 409:
    print("preview admin account already exists")
else:
    sys.exit(f"preview admin account not created: HTTP {status}")
PY
}

if [ "${1:-}" = "seed-admin" ]; then
  seed_admin "$2"
  exit
fi

# Runs in the background: a failed seed leaves /setup as the way in, it does
# not take the preview down.
seed_admin_when_ready() {
  for _ in $(seq 60); do
    if python3 -c 'import urllib.request; urllib.request.urlopen("http://127.0.0.1:8001/health", timeout=2)' 2>/dev/null; then
      seed_admin http://127.0.0.1:8001 || echo "admin seeding failed; create the account at /setup" >&2
      return 0
    fi
    sleep 2
  done
  echo "admin seeding skipped: the Gateway was not healthy after 120 s; create the account at /setup" >&2
}

# A fresh instance lets the first visitor create the admin account, and the
# agent runs shell commands in this container. Never start without the wall.
if [ -z "${PREVIEW_PASSWORD:-}" ]; then
  echo "PREVIEW_PASSWORD is not set: refusing to start a public preview without the password wall." >&2
  exit 1
fi

home="${DEER_FLOW_HOME:?}"
mkdir -p "$home"

# Same rule as scripts/deploy.sh: generate once, keep it on the volume so
# sessions survive a Machine stop.
if [ -z "${BETTER_AUTH_SECRET:-}" ]; then
  [ -f "$home/.better-auth-secret" ] || (umask 077 && openssl rand -hex 32 > "$home/.better-auth-secret")
  BETTER_AUTH_SECRET="$(cat "$home/.better-auth-secret")"
  export BETTER_AUTH_SECRET
fi

# The Gateway writes this file, so it lives on the volume.
[ -f "$DEER_FLOW_EXTENSIONS_CONFIG_PATH" ] || cp /app/extensions_config.preview.json "$DEER_FLOW_EXTENSIONS_CONFIG_PATH"

# Holds only the salted hash. World-readable because nginx.conf names no worker
# user, so the workers run as the build's default unprivileged user.
printf 'preview:%s\n' "$(openssl passwd -apr1 "$PREVIEW_PASSWORD")" > /etc/nginx/preview.htpasswd
# Kept as an unexported shell variable so only the seeder's environment gets it.
admin_password="$PREVIEW_PASSWORD"
unset PREVIEW_PASSWORD
render_nginx /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf
nginx -t

(cd /app/backend && PYTHONPATH=. exec uv run --no-sync uvicorn app.gateway.app:app --host 127.0.0.1 --port 8001 --timeout-graceful-shutdown 10) &
gateway=$!
(export PREVIEW_PASSWORD="$admin_password" && seed_admin_when_ready) &
unset admin_password
(cd /app/frontend && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3000) &
frontend=$!
nginx -g 'daemon off;' &
proxy=$!

# One service gone means a broken preview: stop the rest so Fly restarts the
# Machine. The seeder is not in this list, so its exit stops nothing.
trap 'kill 0' TERM INT
wait -n "$gateway" "$frontend" "$proxy"
echo "a preview process exited; stopping the Machine" >&2
kill 0
