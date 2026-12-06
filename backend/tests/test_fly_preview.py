"""Contracts for the per-PR Fly.io preview (deploy/fly, .github/workflows/fly-preview.yaml).

A preview is one public Machine that runs nginx, the Gateway and the frontend.
No PR workflow builds or boots that image, so these checks are the PR-time guard.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

from deerflow.config.app_config import AppConfig

REPO_ROOT = Path(__file__).resolve().parents[2]
FLY = REPO_ROOT / "deploy" / "fly"
ENTRYPOINT = FLY / "entrypoint.sh"
WORKFLOW = REPO_ROOT / ".github" / "workflows" / "fly-preview.yaml"

pytestmark = pytest.mark.skipif(shutil.which("bash") is None, reason="needs bash")


def _entrypoint(*args: str, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["bash", str(ENTRYPOINT), *args], capture_output=True, text=True, env={"PATH": os.environ["PATH"], **(env or {})}, timeout=30)


def _rendered_nginx() -> str:
    result = _entrypoint("render-nginx", str(REPO_ROOT / "docker" / "nginx" / "nginx.conf"))
    assert result.returncode == 0, result.stderr
    return result.stdout


# --- Access: a preview is on the public internet ---


def test_preview_refuses_to_start_without_a_password() -> None:
    # A fresh instance lets the first visitor create the admin account, and the
    # agent runs shell commands in this container. No wall, no start.
    result = _entrypoint(env={"GEMINI_API_KEY": "x"})
    assert result.returncode != 0
    assert "PREVIEW_PASSWORD" in result.stderr


def test_preview_nginx_puts_every_route_behind_the_password() -> None:
    conf = _rendered_nginx()
    server = conf[conf.index("server_name _;") :]
    assert 'auth_basic "Vexton preview";' in server.split("location", 1)[0]
    assert "auth_basic_user_file /etc/nginx/preview.htpasswd;" in server.split("location", 1)[0]
    # Liveness stays open so a deploy can read which release is running.
    assert [block for block in re.findall(r"location ([^{]+)\{\s*auth_basic off;", conf)] == ["= /health "]


def test_preview_nginx_drops_the_password_header_before_the_app_sees_it() -> None:
    # The Gateway skips its CSRF check when a request carries Authorization,
    # and the browser sends the Basic header on every preview request.
    conf = _rendered_nginx()
    passes = conf.count("proxy_pass ")
    assert passes > 10
    assert conf.count('proxy_set_header Authorization "";') == passes


def test_preview_nginx_reaches_the_services_inside_the_same_machine() -> None:
    conf = _rendered_nginx()
    assert "gateway:8001" not in conf
    assert "frontend:3000" not in conf
    assert "127.0.0.1:8001" in conf
    assert "127.0.0.1:3000" in conf
    # Docker's embedded DNS does not exist on a Fly Machine.
    assert "127.0.0.11" not in conf


# --- Configuration ---


def test_preview_config_loads_with_one_model_and_the_safe_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    config = AppConfig.from_file(str(FLY / "config.preview.yaml"))
    assert [model.name for model in config.models] == ["gemini-3.5-flash"]
    assert config.sandbox.use == "deerflow.sandbox.local:LocalSandboxProvider"
    assert config.database.backend == "sqlite"
    example = yaml.safe_load((REPO_ROOT / "config.example.yaml").read_text(encoding="utf-8"))
    preview = yaml.safe_load((FLY / "config.preview.yaml").read_text(encoding="utf-8"))
    assert preview["config_version"] == example["config_version"], "bump deploy/fly/config.preview.yaml with config.example.yaml"


def test_preview_config_holds_no_secret_value() -> None:
    text = (FLY / "config.preview.yaml").read_text(encoding="utf-8")
    assert re.findall(r"api_key:\s*(\S+)", text) == ["$GEMINI_API_KEY"]


def test_preview_extensions_config_starts_empty() -> None:
    # extensions_config.example.json names placeholder modules; the Gateway fails to start on them.
    import json

    config = json.loads((FLY / "extensions_config.preview.json").read_text(encoding="utf-8"))
    assert config == {"middlewares": [], "mcpInterceptors": [], "mcpServers": {}, "skills": {}}
    assert "extensions_config.example.json" not in (FLY / "Dockerfile").read_text(encoding="utf-8")


# --- Lifecycle ---


def _workflow() -> dict:
    return yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))


def test_preview_workflow_follows_the_pull_request_lifecycle() -> None:
    # PyYAML reads the bare ``on`` key as boolean True.
    assert _workflow()[True] == {"pull_request": {"types": ["opened", "reopened", "synchronize", "closed"]}}


def test_preview_workflow_never_runs_for_another_repository() -> None:
    # A pull request from someone else's fork must not get the Fly token or a model key.
    for name, job in _workflow()["jobs"].items():
        assert "github.event.pull_request.head.repo.full_name == github.repository" in job["if"], name


def test_preview_workflow_removes_the_app_when_the_pull_request_closes() -> None:
    jobs = _workflow()["jobs"]
    assert "github.event.action == 'closed'" in jobs["destroy"]["if"]
    assert "github.event.action != 'closed'" in jobs["deploy"]["if"]
    assert any("apps destroy" in (step.get("run") or "") for step in jobs["destroy"]["steps"])


def test_preview_workflow_keeps_secrets_out_of_the_image() -> None:
    text = WORKFLOW.read_text(encoding="utf-8")
    build_steps = [step for job in _workflow()["jobs"].values() for step in job["steps"] if "bake" in (step.get("run") or "") + str(step.get("uses") or "")]
    assert build_steps, "no image build step found"
    for step in build_steps:
        assert "secrets." not in str(step.get("with") or {}) + str(step.get("env") or {}) + (step.get("run") or "")
    assert "secrets set" in text


# --- First login: a preview arrives with its admin account ---


def _seed_admin(status: int) -> tuple[subprocess.CompletedProcess[str], list[tuple[str, dict]]]:
    import json
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    seen: list[tuple[str, dict]] = []

    class Gateway(BaseHTTPRequestHandler):
        def do_POST(self):
            seen.append((self.path, json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
            self.send_response(status)
            self.end_headers()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Gateway)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        env = {"PREVIEW_PASSWORD": 'wall "pass" $1', "PREVIEW_ADMIN_EMAIL": "owner@vexton.ai"}
        return _entrypoint("seed-admin", f"http://127.0.0.1:{server.server_port}", env=env), seen
    finally:
        server.shutdown()


def test_preview_creates_its_admin_account_with_the_wall_password():
    result, seen = _seed_admin(201)

    assert result.returncode == 0, result.stderr
    assert seen == [("/api/v1/auth/initialize", {"email": "owner@vexton.ai", "password": 'wall "pass" $1'})]
    assert "wall" not in result.stdout + result.stderr


def test_preview_restart_keeps_the_existing_admin_account():
    result, _ = _seed_admin(409)

    assert result.returncode == 0, result.stderr


def test_preview_reports_an_admin_account_it_could_not_create():
    result, _ = _seed_admin(422)

    assert result.returncode != 0
    assert "422" in result.stderr
