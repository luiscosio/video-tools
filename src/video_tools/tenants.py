"""Tenants: one folder per brand or client, kept out of this public repo.

tenants/<slug>/tenant.yaml
    name: Example
    projects:                 # optional, video projects that live elsewhere
      default:
        path: ../../../example/video
        run: [uv, run, example-video]
    clips: {...}              # optional defaults for clips and edits
    brand:                    # optional, for shorts
      name: EXAMPLE
      handle: "@example"
      voices: [voice-id]      # allowed ElevenLabs voices, the current one first
      keep_together: [ada lovelace]   # word pairs a caption never splits
      text:
        en: {opener: ..., cta: ..., tagline: ..., follow: ...}

Credentials go in tenants/<slug>/.env or the .env next to pyproject.toml.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

import yaml


def home() -> Path:
    """The tenants folder: $VIDEO_TENANTS, or the one in this checkout."""
    if value := os.environ.get("VIDEO_TENANTS"):
        return Path(value).expanduser().resolve()
    return Path(__file__).resolve().parents[2] / "tenants"


@dataclass(frozen=True)
class Tenant:
    slug: str
    path: Path
    config: dict

    @property
    def name(self) -> str:
        return self.config.get("name", self.slug)

    @property
    def output(self) -> Path:
        return self.path / "output"

    def project(self, name: str) -> tuple[Path, list[str]]:
        projects = self.config.get("projects") or {}
        if name not in projects:
            known = ", ".join(projects) or "none"
            raise ValueError(f"{self.slug} has no project {name!r}. Known: {known}")
        entry = projects[name]
        return (self.path / entry["path"]).resolve(), [str(x) for x in entry["run"]]


def load(slug: str) -> Tenant:
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug):
        raise ValueError(f"Tenant slug must be lowercase with hyphens: {slug!r}")
    path = home() / slug
    if not (path / "tenant.yaml").is_file():
        known = ", ".join(t.slug for t in everyone()) or "none"
        raise ValueError(f"No tenant {slug!r} in {home()}. Known: {known}")
    config = yaml.safe_load((path / "tenant.yaml").read_text(encoding="utf-8")) or {}
    return Tenant(slug, path, config)


def everyone() -> list[Tenant]:
    return [load(p.parent.name) for p in sorted(home().glob("*/tenant.yaml"))]


def load_env(*paths: Path) -> None:
    """Read .env files into the environment. Earlier values win."""
    for path in paths:
        if not path.is_file():
            continue
        for raw in path.read_text(encoding="utf-8").splitlines():
            line = raw.strip().removeprefix("export ")
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = (part.strip() for part in line.split("=", 1))
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            if value:
                os.environ.setdefault(key, value)


def run(tenant: Tenant, project: str, args: list[str]) -> int:
    """Run a project's own command in its folder, with its own environment."""
    folder, command = tenant.project(project)
    if not folder.is_dir():
        raise ValueError(f"{tenant.slug}/{project}: {folder} isn't on this computer")
    env = {k: v for k, v in os.environ.items() if k != "VIRTUAL_ENV"}
    exe = shutil.which(command[0]) or command[0]
    return subprocess.run(
        [exe, *command[1:], *args], cwd=folder, env=env, check=False
    ).returncode
