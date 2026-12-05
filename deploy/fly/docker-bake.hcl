# Builds the per-PR preview image from the repository root:
#
#   docker buildx bake -f deploy/fly/docker-bake.hcl preview
#
# The backend and frontend targets reuse the production Dockerfiles, so a
# preview runs the same code a release image would.

variable "IMAGE" { default = "deer-flow-preview:local" }
variable "PLATFORM" { default = "linux/amd64" }
# Shown on the About page and, once the backend image accepts it, on /health.
variable "RELEASE" { default = "" }

target "backend" {
  context    = "."
  dockerfile = "backend/Dockerfile"
  platforms  = [PLATFORM]
  args = {
    # Same extras as the published image (backend/tests/test_helm_contracts.py).
    UV_EXTRAS         = "postgres,opensandbox"
    DEER_FLOW_RELEASE = RELEASE
  }
}

target "frontend" {
  context    = "."
  dockerfile = "frontend/Dockerfile"
  target     = "builder"
  platforms  = [PLATFORM]
  args = {
    # The preview runs the build on the backend image, which is Debian. An
    # Alpine build carries musl-only native modules.
    NODE_IMAGE  = "node:22-bookworm-slim"
    APP_VERSION = RELEASE
  }
}

target "preview" {
  context    = "."
  dockerfile = "deploy/fly/Dockerfile"
  platforms  = [PLATFORM]
  tags       = [IMAGE]
  contexts = {
    backend  = "target:backend"
    frontend = "target:frontend"
    # .dockerignore keeps docker/ and skills/ out of the root context.
    nginx  = "docker/nginx"
    skills = "skills/public"
  }
}
