# Fly.io pull request previews

Every pull request from a branch of this repository gets its own running
DeerFlow at `https://vexton-deerflow-pr-<number>.fly.dev`. The link appears on
the pull request as the `preview-pr-<number>` environment. A push redeploys it,
and closing or merging the pull request destroys the app and its data.

A preview is for looking at a change and for developing the Vexton integration
against a matching Vexton preview. It is not the pre-production environment.

## What runs

One Machine (`shared-cpu-2x`, 2 GB) runs nginx, the Gateway and the frontend
from one image. `docker-bake.hcl` builds that image from the production
`backend/Dockerfile` and `frontend/Dockerfile`, then adds nginx and
`entrypoint.sh`. `config.preview.yaml` is the whole configuration: one Gemini
model, the local sandbox, SQLite. Accounts and threads live on a 1 GB volume, so
they survive the Machine stopping when idle.

## Access

A preview is on the public internet, a fresh instance lets the first visitor
create the admin account, and the agent runs shell commands inside the
container. Each preview therefore sits behind one HTTP Basic password:

- User `preview`, password from the `PREVIEW_PASSWORD` secret.
- The entrypoint refuses to start without it.
- Only `GET /health` is open, so a deploy can read which build is running.
- nginx removes the `Authorization` header before the app sees it, because the
  Gateway skips its CSRF check for requests that carry one. Personal access
  tokens sent as `Authorization: Bearer` therefore do not work on a preview.
  Server-to-server callers send the Basic password and
  `X-DeerFlow-Internal-Token`.

Type the password into the browser's prompt. A URL of the form
`https://preview:<password>@host/` loads the page but the browser then refuses
the page's own `fetch()` calls, and the UI reports the Gateway as unavailable.

Each preview creates its admin account itself when it boots. After the wall, log
in with the `PREVIEW_ADMIN_EMAIL` address (default `admin@vexton.ai`) and the
same `PREVIEW_PASSWORD`. Use `/setup` only when the container log reports that
admin seeding failed.

## One-time setup

Repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `FLY_API_TOKEN` | A Fly.io org deploy token: `fly tokens create org` |
| `PREVIEW_PASSWORD` | The shared preview password |
| `PREVIEW_GEMINI_API_KEY` | A Gemini key with a low spend cap, used only by previews |

Optional repository variables: `FLY_ORG` (default `personal`) and `FLY_REGION`
(default `iad`). The container also reads the optional environment variable
`PREVIEW_ADMIN_EMAIL` (default `admin@vexton.ai`); the workflow does not pass
it, so set it on the Fly app or with `docker run -e` to change the login.

## Try the image locally

```bash
PLATFORM=linux/arm64 docker buildx bake -f deploy/fly/docker-bake.hcl preview --load
docker run --rm --init -p 2026:2026 -e PREVIEW_PASSWORD=change-me -e GEMINI_API_KEY=... deer-flow-preview:local
```

Use `PLATFORM=linux/amd64` on an Intel machine. Open `http://localhost:2026`.

## Cost

A running preview costs about $13.39 a month; a stopped one costs only its
image and volume storage. Machines stop after a few idle minutes and start on
the next request, which takes some seconds.
