"""Word-timed transcripts with faster-whisper, on the GPU when there is one."""

from __future__ import annotations

import importlib.util
import json
import os
import sys
import tempfile
from pathlib import Path

from .media import ffmpeg


def _gpu_libraries() -> None:
    """Let Windows find the CUDA libraries that uv installed as wheels."""
    if sys.platform != "win32":
        return
    for name in ("nvidia.cublas", "nvidia.cudnn"):
        spec = importlib.util.find_spec(name)
        for root in (spec.submodule_search_locations or []) if spec else []:
            folder = Path(root) / "bin"
            if folder.is_dir():
                os.add_dll_directory(str(folder))
                os.environ["PATH"] = f"{folder}{os.pathsep}{os.environ['PATH']}"


def transcribe(
    media: Path,
    output: Path,
    *,
    language: str | None = None,
    track: int = 0,
    model: str | None = None,
) -> dict:
    """Write {language, duration, segments, words} to `output` and return it."""
    if importlib.util.find_spec("faster_whisper") is None:
        raise ValueError("Transcription needs the clips extra: uv sync --extra clips")
    _gpu_libraries()
    import ctranslate2
    import numpy as np
    from faster_whisper import WhisperModel

    gpu = ctranslate2.get_cuda_device_count() > 0
    name = model or ("large-v3" if gpu else "large-v3-turbo")
    whisper = WhisperModel(
        name,
        device="cuda" if gpu else "cpu",
        compute_type="float16" if gpu else "int8",
    )
    with tempfile.TemporaryDirectory(prefix="video-tools-") as tmp:
        raw = Path(tmp) / "audio.pcm"
        ffmpeg(
            *("-i", media, "-map", f"0:a:{track}"),
            *("-ac", "1", "-ar", "16000", "-f", "s16le", raw),
        )
        # VAD and no conditioning keep Whisper from inventing text in silence.
        # Passing samples skips PyAV, whose newer versions break faster-whisper.
        samples = np.fromfile(raw, np.int16).astype(np.float32) / 32768
        found, info = whisper.transcribe(
            samples,
            language=language,
            word_timestamps=True,
            vad_filter=True,
            condition_on_previous_text=False,
        )
        segments, words = [], []
        for s in found:
            segments.append(
                {
                    "start": round(float(s.start), 3),
                    "end": round(float(s.end), 3),
                    "text": s.text.strip(),
                }
            )
            words += [
                {
                    "start": round(float(w.start), 3),
                    "end": round(float(w.end), 3),
                    "text": w.word.strip(),
                }
                for w in s.words or []
                if w.word.strip()
            ]
            if words:
                words[-1]["last"] = True  # captions break here
    data = {
        "media": media.name,
        "track": track,
        "model": name,
        "language": info.language,
        "duration": round(info.duration, 3),
        "segments": segments,
        "words": words,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    return data


def cached(media: Path, folder: Path, *, language: str | None, track: int) -> dict:
    """The transcript for this file and track, made once and reused."""
    path = folder / f"transcript-track{track}.json"
    if path.is_file() and path.stat().st_mtime > media.stat().st_mtime:
        return json.loads(path.read_text(encoding="utf-8"))
    return transcribe(media, path, language=language, track=track)
