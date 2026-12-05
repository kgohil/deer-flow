#!/usr/bin/env bash
#
# Starts one DeerFlow preview inside a single Fly Machine: nginx on :2026 in
# front of the Gateway (:8001) and the frontend (:3000), both on loopback.
#
#   entrypoint.sh                       start the preview
#   entrypoint.sh render-nginx <conf>   print the preview nginx config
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
unset PREVIEW_PASSWORD
render_nginx /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf
nginx -t

(cd /app/backend && PYTHONPATH=. exec uv run --no-sync uvicorn app.gateway.app:app --host 127.0.0.1 --port 8001 --timeout-graceful-shutdown 10) &
(cd /app/frontend && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3000) &
nginx -g 'daemon off;' &

# One process gone means a broken preview: stop the rest so Fly restarts the Machine.
trap 'kill 0' TERM INT
wait -n
echo "a preview process exited; stopping the Machine" >&2
kill 0
