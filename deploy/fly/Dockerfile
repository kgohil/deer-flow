# One image for a per-PR Fly.io preview: the backend image plus the built
# frontend and nginx. Build it with the bake file, which supplies the
# `backend`, `frontend`, `nginx` and `skills` contexts:
#
#   docker buildx bake -f deploy/fly/docker-bake.hcl preview
#
# Production stays on the separate backend and frontend images.
FROM frontend AS frontend

FROM backend

RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx openssl \
    && rm -rf /var/lib/apt/lists/*

# The backend image already carries Node.js (same major as the frontend build).
COPY --from=frontend /app/frontend /app/frontend
COPY --from=skills . /app/skills/public
COPY --from=nginx nginx.conf /etc/nginx/nginx.conf.template
# The repository example names placeholder modules the Gateway cannot import.
COPY deploy/fly/extensions_config.preview.json /app/extensions_config.preview.json
COPY deploy/fly/config.preview.yaml /app/backend/config.yaml
COPY deploy/fly/entrypoint.sh /usr/local/bin/preview-entrypoint

ENV CI=true \
    NODE_ENV=production \
    DEER_FLOW_PROJECT_ROOT=/app \
    DEER_FLOW_HOME=/app/backend/.deer-flow \
    DEER_FLOW_CONFIG_PATH=/app/backend/config.yaml \
    DEER_FLOW_EXTENSIONS_CONFIG_PATH=/app/backend/.deer-flow/extensions_config.json \
    DEER_FLOW_INTERNAL_GATEWAY_BASE_URL=http://127.0.0.1:8001 \
    AUTH_TRUSTED_PROXIES=127.0.0.1

EXPOSE 2026
CMD ["preview-entrypoint"]
