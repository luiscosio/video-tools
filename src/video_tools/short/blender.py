"""Run an episode's Blender scene. Blender comes as a Python package.

`episodes/<episode>/art/blender.py` gets the timing and writes pictures or
video to the episode's media folder, where any look can load them.
"""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

from .episode import Episode, write
from .render import props

BPY = "bpy==5.3.1"
KIT = Path(__file__).resolve().parents[3] / "blender"


def run(ep: Episode, extra: list[str]) -> Path:
    scene = ep.path / "art" / "blender.py"
    if not scene.is_file():
        raise ValueError(f"{ep.slug} has no Blender scene: {scene} is missing")
    media = ep.out / "media"
    media.mkdir(exist_ok=True)
    command = [shutil.which("uv") or "uv", "run", "--no-project", "--python", "3.13"]
    command += ["--with", BPY, "python", str(scene), "--output", str(media)]
    if ep.timing.is_file():
        timing = ep.out / "blender-props.json"
        write(timing, props(ep, "directed", {}))
        command += ["--props", str(timing)]
    env = {k: v for k, v in os.environ.items() if k != "VIRTUAL_ENV"}
    env["PYTHONPATH"] = str(KIT)
    subprocess.run([*command, *extra], env=env, check=True)
    return media
