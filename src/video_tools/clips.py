"""Find the moments worth posting in a long recording, then cut them."""

from __future__ import annotations

import array
import math
import re
import statistics
import subprocess
from pathlib import Path

import yaml

from . import edit, transcribe

HOP = 0.5  # seconds per loudness sample
SHORTEST, LONGEST = 15.0, 45.0
EXCITED = re.compile(
    r"\b(ja(ja)+|wow|guau|no manches|no mames|órale|híjole|increíble|cuidado|"
    r"ay+|uy+|vamos|lo logré|gané|perdí|qué (padre|bonito|miedo|horror)|"
    r"mira|oh+|haha+|omg|no way|let's go|insane|watch out|yes+)\b",
    re.IGNORECASE,
)


def levels(media: Path, track: int) -> list[float]:
    """Voice loudness in dB for every half second."""
    raw = subprocess.run(
        [
            *("ffmpeg", "-v", "error", "-nostdin", "-i", str(media)),
            *("-map", f"0:a:{track}", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"),
        ],
        capture_output=True,
        check=True,
    ).stdout
    samples = array.array("h", raw[: len(raw) // 2 * 2])
    size = int(8000 * HOP)
    out = []
    for i in range(0, len(samples), size):
        block = samples[i : i + size]
        power = sum(x * x for x in block) / len(block)
        out.append(10 * math.log10(float(power) / 32768**2 + 1e-9))
    return out


def score(text: str, start: float, end: float, loud: list[float]) -> float:
    """Raised voice, reactions, questions and steady talk all count."""
    window = loud[int(start / HOP) : int(end / HOP) + 1]
    if not window or not loud:
        return 0.0
    usual = statistics.median(loud)
    spread = statistics.pstdev(loud) or 1.0
    peaks = sorted(window)[-max(1, len(window) // 10) :]
    raised = (statistics.mean(peaks) - usual) / spread
    length = end - start
    pace = min(len(text.split()) / length / 2.5, 1.0)
    reactions = len(EXCITED.findall(text)) + 0.5 * len(re.findall(r"[!?]", text))
    return raised + 1.5 * pace + 2.0 * min(reactions / length * 10, 1.5)


def candidates(transcript: dict, loud: list[float], count: int) -> list[dict]:
    """The best windows that start and end on a sentence and don't overlap."""
    lines, found = transcript["segments"], []
    for i, first in enumerate(lines):
        for j in range(i, len(lines)):
            length = lines[j]["end"] - first["start"]
            if length > LONGEST:
                break
            if length >= SHORTEST:
                text = " ".join(x["text"] for x in lines[i : j + 1])
                value = score(text, first["start"], lines[j]["end"], loud)
                found.append((value, first["start"], lines[j]["end"], text))
    picked: list[tuple] = []
    for item in sorted(found, reverse=True):
        if all(item[2] <= p[1] or item[1] >= p[2] for p in picked):
            picked.append(item)
        if len(picked) == count:
            break
    return [
        {
            "id": f"clip-{n:02}",
            "start": round(max(0.0, a - 0.3), 2),
            "end": round(b + 0.5, 2),
            "score": round(value, 2),
            "text": text,
        }
        for n, (value, a, b, text) in enumerate(sorted(picked, key=lambda p: p[1]), 1)
    ]


def suggest(media: Path, folder: Path, *, count: int, defaults: dict) -> Path:
    """Write clips.yaml with suggestions. Edit it, then run `clips make`."""
    path = folder / "clips.yaml"
    if path.exists():
        raise ValueError(f"{path} already exists. Rename or delete it first")
    audio = defaults.get("audio") or {"mix": 0}
    track = audio.get("voice", audio.get("mix", 0))
    transcript = transcribe.cached(
        media, folder, language=defaults.get("language"), track=track
    )
    data = {
        "source": str(media),
        "format": "vertical",
        "captions": "words",
        **{k: v for k, v in defaults.items() if k in edit.KEYS},
        "clips": candidates(transcript, levels(media, track), count),
    }
    path.write_text(
        "# Suggestions. Fix the times, add a title, delete what you don't want.\n"
        + yaml.safe_dump(data, allow_unicode=True, sort_keys=False, width=88),
        encoding="utf-8",
    )
    return path


def make(path: Path, *, only: set[str] | None, cache: Path) -> list[Path]:
    """Render every clip in a clips.yaml next to it."""
    data = edit.load(path)
    clips = data.pop("clips", None) or []
    ids = [str(c.get("id", "")) for c in clips]
    if len(ids) != len(set(ids)) or not all(
        re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", i) for i in ids
    ):
        raise ValueError("Every clip needs its own id, made of letters and digits")
    if only and only - set(ids):
        raise ValueError(f"No such clip: {', '.join(sorted(only - set(ids)))}")
    done = []
    for clip in clips:
        if only and clip["id"] not in only:
            continue
        one = {k: v for k, v in clip.items() if k in edit.KEYS and k != "text"}
        if "segments" not in one:
            keep = ("start", "end", "speed", "layout")
            one["segments"] = [{k: clip[k] for k in keep if k in clip}]
        target = path.parent / f"{clip['id']}.mp4"
        done.append(edit.render({**data, **one}, path.parent, target, cache=cache))
        print(target)
    return done
