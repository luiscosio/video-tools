"""FFmpeg helpers shared by clips and edits, on Windows and macOS."""

from __future__ import annotations

import functools
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

from .assemble import _ffmpeg_bin


def ffmpeg(*args: object, cwd: Path | None = None, subtitles: bool = False) -> str:
    """Run ffmpeg and return its log. Raises with the last lines on failure.

    `subtitles` picks a build with libass, which Homebrew's default lacks.
    """
    exe = _ffmpeg_bin() if subtitles else shutil.which("ffmpeg") or "ffmpeg"
    command = [exe, "-hide_banner", "-nostdin", "-y"]
    done = subprocess.run(
        [*command, *map(str, args)],
        cwd=cwd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if done.returncode:
        raise ValueError("ffmpeg failed:\n" + "\n".join(done.stderr.splitlines()[-15:]))
    return done.stderr


def probe(path: Path) -> dict:
    """Duration, size, frame rate and number of audio tracks."""
    if not path.is_file():
        raise ValueError(f"No such file: {path}")
    done = subprocess.run(
        [
            shutil.which("ffprobe") or "ffprobe",
            *("-v", "error", "-show_format", "-show_streams", "-of", "json"),
            str(path),
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    data = json.loads(done.stdout)
    video = next((s for s in data["streams"] if s["codec_type"] == "video"), None)
    num, den = (video or {}).get("avg_frame_rate", "0/1").split("/")
    return {
        "duration": float(data["format"]["duration"]),
        "width": video["width"] if video else 0,
        "height": video["height"] if video else 0,
        "fps": float(num) / float(den) if float(den) else 0.0,
        "audio": sum(s["codec_type"] == "audio" for s in data["streams"]),
    }


@functools.cache
def encoder() -> str:
    """The GPU H.264 encoder if one works here, else libx264."""
    names = ["h264_videotoolbox"] if sys.platform == "darwin" else ["h264_nvenc"]
    for name in names:
        try:
            ffmpeg(
                *("-f", "lavfi", "-i", "color=s=640x360:d=0.1", "-pix_fmt", "yuv420p"),
                *("-c:v", name, "-f", "null", "-"),
            )
            return name
        except ValueError:
            continue
    return "libx264"


def video_args(quality: int) -> list[str]:
    """Encoder options. `quality` is a CRF-like number, lower is better."""
    name = encoder()
    if name == "h264_nvenc":
        rate = ["-preset", "p5", "-rc", "vbr", "-cq", str(quality), "-b:v", "0"]
        rate += ["-maxrate", "60M", "-bufsize", "120M"]
    elif name == "h264_videotoolbox":
        rate = ["-q:v", str(max(1, 100 - 2 * quality))]
    else:
        rate = ["-preset", "medium", "-crf", str(quality)]
    return ["-c:v", name, *rate, "-pix_fmt", "yuv420p"]


def loudness(path: Path, track: int = 0, filters: str = "anull") -> float:
    """Integrated loudness in LUFS. Silence reads as -70."""
    log = ffmpeg(
        *("-i", path, "-map", f"0:a:{track}"),
        *("-af", f"{filters},ebur128=framelog=quiet", "-f", "null", "-"),
    )
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1])


def loudnorm(path: Path, target: float) -> str:
    """A loudnorm filter with measured values, so it applies one steady gain."""
    base = f"loudnorm=I={target}:TP=-1.5:LRA=11"
    log = ffmpeg("-i", path, "-af", f"{base}:print_format=json", "-f", "null", "-")
    m = json.loads(re.findall(r"\{[^{}]*\}", log)[-1])
    if m["input_i"] == "-inf":
        return "anull"
    return (
        f"{base}:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
        f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
        f":offset={m['target_offset']},aresample=48000"
    )
