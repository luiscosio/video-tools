"""The narration: ElevenLabs with the tenant's voice, or your own recording.

Both end in the same files: creator-voice.wav, narration-timing.json, captions
and voice-qa.json, the check that the audio says what the script says.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from ..media import ffmpeg, probe
from ..transcribe import transcribe
from . import captions, timing
from .episode import Episode, read, write
from .match import match_ratio

# These models read [directions] in the text and take a language code.
EXPRESSIVE = {"eleven_v3", "eleven_v4"}
FORMATS = ("mp3_44100_192", "mp3_44100_128")  # the first needs a paid tier
LEADING_PAD_S = 0.10
TRAILING_PAD_S = 0.35  # so the last word isn't cut by frame rounding
MINIMUM_MATCH = 0.95
RATE = 44100


def _request(ep: Episode, model: str) -> dict:
    parts = []
    for scene in ep.data["scenes"]:
        text = scene["narration"].strip()
        if not text:
            raise ValueError(f"Scene {scene['id']!r} has no narration yet")
        if model in EXPRESSIVE and scene.get("voice_direction"):
            text = f"[{scene['voice_direction']}] {text}"
        parts.append(text)
    settings: dict = {"stability": 0.5}
    if model not in EXPRESSIVE:
        settings = {"stability": 0.52, "similarity_boost": 0.78, "style": 0.0}
        settings |= {"use_speaker_boost": True, "speed": 1.0}
    payload = {
        "text": "\n\n".join(parts),
        "model_id": model,
        "voice_settings": settings,
        "apply_text_normalization": "auto",
    }
    if model in EXPRESSIVE:
        payload["language_code"] = ep.language
    return payload


def _call(voice: str, key: str, payload: dict) -> dict:
    for fmt in FORMATS:
        request = urllib.request.Request(
            "https://api.elevenlabs.io/v1/text-to-speech/"
            f"{urllib.parse.quote(voice)}/with-timestamps?output_format={fmt}",
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json", "xi-api-key": key},
        )
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                return json.loads(response.read())
        except urllib.error.HTTPError as exc:
            body = exc.read().decode(errors="replace")
            if exc.code == 403 and "output_format" in body and fmt != FORMATS[-1]:
                continue
            raise ValueError(f"ElevenLabs answered {exc.code}: {body[:300]}") from None
    raise ValueError("ElevenLabs returned no audio")


def synthesize(ep: Episode, take: int, *, force: bool = False) -> Path:
    """Make one take. A take of the same script and voice is reused, not paid again."""
    model = os.environ.get("ELEVENLABS_MODEL_ID") or "eleven_v4"
    audio = ep.out / f"creator-voice-take{take}.mp3"
    meta = audio.with_suffix(".alignment.json")
    payload = _request(ep, model)
    if audio.is_file() and meta.is_file() and not force:
        old = read(meta)
        if old.get("script") == payload["text"] and old.get("voice_id") in ep.voices:
            print(f"take {take}: already made, reusing it")
            return audio
        raise ValueError(
            f"{audio.name} is from another script or voice. Use --take with a new "
            "number to keep it, or --force to replace it."
        )
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key or not ep.voices:
        raise ValueError(
            f"Put ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in "
            f"{ep.tenant.path / '.env'}, or in video-tools/.env for every tenant."
        )
    result = _call(ep.voices[0], key, payload)
    audio.write_bytes(base64.b64decode(result["audio_base64"]))
    write(
        meta,
        {
            "alignment": result["alignment"],
            "script": payload["text"],
            "model_id": model,
            "voice_id": ep.voices[0],
        },
    )
    return audio


def _with_breaths(ep: Episode, audio: Path, alignment: dict) -> tuple[Path, dict]:
    """Add the silences listed in `breaths`. The speech itself isn't changed."""
    import wave

    import numpy as np

    from .breaths import plan, soften

    raw = ep.out / "voice.pcm"
    ffmpeg("-i", audio, "-f", "s16le", "-ac", 1, "-ar", RATE, raw)
    samples = np.fromfile(raw, "<i2")
    raw.unlink()
    cuts = plan(alignment, ep.data["breaths"], samples / 32768)
    pieces, previous = [], 0
    for when, seconds, _ in cuts:
        at = int(when * RATE)
        pieces += [soften(samples[previous:at]), np.zeros(int(seconds * RATE))]
        previous = at
    pieces.append(soften(samples[previous:], tail=False))
    moved = dict(alignment)
    for key in ("character_start_times_seconds", "character_end_times_seconds"):
        times = np.array(alignment[key])
        index = np.arange(len(times))
        shift = sum(s * (index >= following) for _, s, following in cuts)
        moved[key] = [round(float(v), 4) for v in times + shift]
    target = ep.out / "creator-voice-breaths.wav"
    with wave.open(str(target), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(np.concatenate(pieces).astype("<i2").tobytes())
    return target, moved


def use_take(ep: Episode, take: int) -> None:
    """Make a take the episode's narration, with its exact word times."""
    audio = ep.out / f"creator-voice-take{take}.mp3"
    meta_path = audio.with_suffix(".alignment.json")
    if not audio.is_file() or not meta_path.is_file():
        raise ValueError(f"There's no take {take} for {ep.slug}")
    meta = read(meta_path)
    alignment = meta["alignment"]
    if ep.data.get("breaths"):
        audio, alignment = _with_breaths(ep, audio, alignment)
    pads = f"adelay=delays={round(LEADING_PAD_S * 1000)}:all=1"
    pads += f",apad=pad_dur={TRAILING_PAD_S}"
    ffmpeg("-i", audio, "-af", pads, "-c:a", "pcm_s16le", ep.voice)
    duration = probe(ep.voice)["duration"]
    result = timing.timing_from_alignment(
        ep.data, alignment, leading_pad_s=LEADING_PAD_S, audio_duration_s=duration
    )
    _finish(ep, result, duration, source="elevenlabs", voice_id=meta["voice_id"])


def use_recording(ep: Episode, recording: Path) -> None:
    """Make your own recording the narration."""
    probe(recording)
    ffmpeg(
        "-i", recording, "-vn", "-ar", 48000, "-ac", 1, "-c:a", "pcm_s16le", ep.voice
    )
    duration = probe(ep.voice)["duration"]
    result = timing.timing_from_transcript(
        episode=ep.data,
        transcript=[
            timing.TranscriptWord(w["text"], w["start"], w["end"])
            for w in _listen(ep)["words"]
        ],
        audio_duration_s=duration,
        minimum_match=0.7,
    )
    _finish(ep, result, duration, source="creator-recorded", voice_id=None)


def _listen(ep: Episode) -> dict:
    """What Whisper hears in the narration, kept until the narration changes."""
    path = ep.out / "voice-transcript.json"
    digest = fingerprint(ep.voice)
    if path.is_file() and (old := read(path)).get("audio_sha256") == digest:
        return old
    data = transcribe(ep.voice, path, language=ep.language)
    write(path, {**data, "audio_sha256": digest})
    return data


def _finish(
    ep: Episode, result: dict, duration: float, *, source: str, voice_id: str | None
) -> None:
    data = {
        "episode_slug": ep.slug,
        "audio_duration_s": round(duration, 6),
        "voice_source": source,
        "voice_id": voice_id,
        **result,
    }
    write(ep.timing, data)
    make_captions(ep)
    check(ep)


def make_captions(ep: Episode) -> None:
    if not ep.timing.is_file():
        raise ValueError(f"{ep.slug} has no narration yet: run the voice step")
    limits = ep.data.get("captions") or {}
    captions.keep_together(ep.brand.get("keep_together") or [])
    captions.keep_together(ep.data.get("keep_together") or [])
    words = read(ep.timing)["words"]
    cards = captions.build(
        words, limits.get("max_words", 6), limits.get("max_characters", 36)
    )
    write(ep.cards, {"cards": cards})
    (ep.out / "captions.srt").write_text(captions.srt(cards), encoding="utf-8")
    print(f"{len(cards)} caption cards")


def fingerprint(path: Path) -> str:
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def check(ep: Episode) -> None:
    """Listen to the narration and compare it with the script."""
    data = read(ep.timing)
    script = [w.text for w in timing.script_words(ep.data["scenes"])]
    heard = [w["text"] for w in _listen(ep)["words"]]
    ratio = match_ratio(script, heard, ep.language)
    write(
        ep.out / "voice-qa.json",
        {
            "audio_sha256": fingerprint(ep.voice),
            "match_ratio": round(ratio, 6),
            "voice_source": data.get("voice_source"),
            "voice_id": data.get("voice_id"),
        },
    )
    print(f"voice matches {ratio:.1%} of the script")
    if ratio < MINIMUM_MATCH:
        raise ValueError(
            f"The narration matches {ratio:.1%} of the script and needs "
            f"{MINIMUM_MATCH:.0%}. Listen to {ep.voice}."
        )


def approved(ep: Episode) -> None:
    """Refuse a final render unless this exact audio passed the check."""
    path = ep.out / "voice-qa.json"
    if not ep.voice.is_file():
        raise ValueError(f"{ep.slug} has no narration yet: run the voice step")
    report = read(path) if path.is_file() else {}
    if report.get("audio_sha256") != fingerprint(ep.voice):
        check(ep)
        report = read(path)
    if float(report["match_ratio"]) < MINIMUM_MATCH:
        raise ValueError(f"The narration only matches {report['match_ratio']:.1%}")
    recorded = report.get("voice_source") == "creator-recorded"
    if not recorded and ep.voices and report.get("voice_id") not in ep.voices:
        raise ValueError(f"The narration uses a voice {ep.tenant.name} doesn't allow")
