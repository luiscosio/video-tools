"""Checks on the script before spending on a voice, and on the finished video."""

from __future__ import annotations

import re
import subprocess
from pathlib import Path

from ..media import loudness, probe
from .episode import Episode
from .prose import find_tells


def _plain(text: str) -> str:
    return " ".join(re.findall(r"\w+", text.casefold()))


def script(ep: Episode) -> tuple[list[str], list[str]]:
    """(errors, warnings). Errors stop a final render."""
    errors, warnings = [], []
    scenes = ep.data.get("scenes") or []
    ids = [s.get("id") for s in scenes]
    if not scenes:
        return ["The episode has no scenes"], []
    if len(set(ids)) != len(ids) or not all(ids):
        errors.append("Every scene needs its own id")
    errors += [f"{s['id']}: no narration" for s in scenes if not s.get("narration")]
    spoken = _plain(" ".join(s.get("narration", "") for s in scenes))
    if (opener := ep.text.get("opener")) and _plain(opener) not in spoken:
        warnings.append("The series opener isn't spoken")
    cta = ep.text.get("cta")
    if cta and _plain(cta) not in _plain(scenes[-1].get("narration", "")):
        errors.append("The last scene doesn't say the tenant's closing line")
    known = {s.get("id") for s in ep.data.get("sources") or []}
    for claim in ep.data.get("claims") or []:
        cited = set(claim.get("source_ids") or [])
        label = str(claim.get("text") or claim.get("claim") or claim.get("id"))[:60]
        if not cited or cited - known:
            errors.append(f"Claim without a listed source: {label}")
    for scene in scenes:
        text = scene.get("narration", "")
        if re.search(r"\d", text):
            warnings.append(f"{scene['id']}: write numbers as they're spoken")
        for part in (text, scene.get("caption", ""), scene.get("headline", "")):
            for label, phrase in find_tells(part):
                warnings.append(f"{scene['id']}: sounds like AI ({label}): {phrase}")
    return errors, warnings


def _first_frame_ink(video: Path) -> float:
    """Share of the first frame that stands out from its background."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(video), "-frames:v", "1"]
        + ["-f", "rawvideo", "-pix_fmt", "gray", "-"],
        check=True,
        capture_output=True,
    ).stdout
    background = sorted(raw)[len(raw) // 2]
    return sum(abs(v - background) >= 55 for v in raw) / len(raw)


def master(video: Path, size: tuple[int, int], duration: float) -> dict:
    """Measure the finished file. Raises if it isn't fit to publish."""
    # Decode all of it, so a cut or corrupt file can't pass.
    subprocess.run(
        ["ffmpeg", "-v", "error", "-xerror", "-i", str(video), "-f", "null", "-"],
        check=True,
    )
    info = probe(video)
    lufs, ink = loudness(video), _first_frame_ink(video)
    problems = []
    if (info["width"], info["height"]) != size:
        problems.append(f"it's {info['width']}x{info['height']}, not {size}")
    if abs(info["duration"] - duration) > 0.75:
        problems.append(f"it runs {info['duration']:.1f} s, not {duration:.1f} s")
    if abs(lufs + 14) > 1:
        problems.append(f"loudness is {lufs:.1f} LUFS, not -14")
    if ink < 0.01:
        problems.append("the first frame looks empty")
    report = {**info, "lufs": lufs, "first_frame_ink": round(ink, 4)}
    if problems:
        raise ValueError(f"{video.name}: " + "; ".join(problems))
    return report
