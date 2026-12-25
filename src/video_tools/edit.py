"""Cut, reframe, balance and caption recordings from a YAML file.

source: recording.mp4        # relative to this file, or absolute
format: wide                 # wide, vertical or square
language: es
audio: {voice: 1, game: 2}   # track numbers, or {mix: 0}
camera: {x: 48, y: 1572, w: 960, h: 540}
captions: words              # words, lines or none
cut_silence: 1.2             # drop pauses longer than this, in seconds
music: {file: song.mp3, volume: -24}
segments:
  - {start: "0:12", end: "0:40"}
  - {start: 95, end: 110, speed: 2, layout: game}
title: {text: Hello, seconds: 3}
output: my-edit.mp4
"""

from __future__ import annotations

import math
import tempfile
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

import yaml

from . import transcribe
from .media import ffmpeg, loudness, loudnorm, probe, video_args

SIZES = {"wide": (1920, 1080), "vertical": (1080, 1920), "square": (1080, 1080)}
LAYOUTS = ("full", "game", "split", "camera", "fit")
KEYS = {
    *("source", "format", "language", "audio", "camera", "captions", "cut_silence"),
    *("music", "segments", "title", "output", "loudness", "fps", "text"),
}
VOICE_LUFS = -18.0
GAME_LUFS = -28.0


def seconds(value: float | str) -> float:
    """12.5, "1:23.5" or "1:02:03" in seconds."""
    total = 0.0
    for part in str(value).split(":"):
        total = total * 60 + float(part)
    if not math.isfinite(total) or total < 0:
        raise ValueError(f"Not a time: {value!r}")
    return total


@dataclass
class Segment:
    source: Path
    start: float
    end: float
    speed: float = 1.0
    layout: str | None = None

    @property
    def length(self) -> float:
        return (self.end - self.start) / self.speed


def segments(spec: dict, base: Path) -> list[Segment]:
    out = []
    for raw in spec.get("segments") or [{}]:
        name = raw.get("source") or spec.get("source")
        if not name:
            raise ValueError("Every segment needs a source")
        source = (base / Path(name).expanduser()).resolve()
        info = probe(source)
        start = seconds(raw.get("start", 0))
        end = min(seconds(raw.get("end", info["duration"])), info["duration"])
        speed = float(raw.get("speed", 1))
        if end - start < 0.1:
            raise ValueError(f"{source.name}: nothing between {start} and {end}")
        if not 0.5 <= speed <= 4:
            raise ValueError("speed must be between 0.5 and 4")
        layout = raw.get("layout")
        if layout and layout not in LAYOUTS:
            raise ValueError(f"layout must be one of {', '.join(LAYOUTS)}")
        out.append(Segment(source, start, end, speed, layout))
    return out


def without_silence(seg: Segment, words: list[dict], longest: float) -> list[Segment]:
    """Split a segment at pauses longer than `longest`, keeping some air."""
    air = min(0.25, longest / 3)
    inside = [w for w in words if w["end"] > seg.start and w["start"] < seg.end]
    if not inside:
        return [seg]
    runs = [[inside[0]["start"], inside[0]["end"]]]
    for word in inside[1:]:
        if word["start"] - runs[-1][1] > longest:
            runs.append([word["start"], word["end"]])
        else:
            runs[-1][1] = max(runs[-1][1], word["end"])
    return [
        Segment(
            seg.source,
            max(seg.start, a - air),
            min(seg.end, b + air),
            seg.speed,
            seg.layout,
        )
        for a, b in runs
    ]


def picture(layout: str, size: tuple[int, int], info: dict, camera: dict | None) -> str:
    """The filter that turns the source frame [0:v] into the output frame."""
    w, h = size
    iw, ih = info["width"], info["height"]

    def fill(tw: int, th: int, aim: float = 0.5) -> str:
        """Crop to the target shape around `aim` (0 left, 1 right), then scale."""
        cw = min(iw, ih * tw / th)
        ch = min(ih, iw * th / tw)
        x = (iw - cw) * aim
        return f"crop={cw:.0f}:{ch:.0f}:{x:.0f}:{(ih - ch) / 2:.0f},scale={tw}:{th}"

    if layout in ("split", "camera") and not camera:
        raise ValueError(f"layout {layout} needs camera: {{x, y, w, h}}")
    if layout == "camera":
        cam = "crop={w}:{h}:{x}:{y}".format(**camera)
        return f"{cam},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"
    if layout == "split":
        top = 2 * round(w * camera["h"] / camera["w"] / 2)
        cam = "crop={w}:{h}:{x}:{y}".format(**camera)
        return (
            f"split[a][b];[a]{cam},scale={w}:{top}[cam];"
            f"[b]{fill(w, h - top)}[game];[cam][game]vstack"
        )
    if layout == "fit":
        return (
            f"split[a][b];[a]scale={w}:{h}:force_original_aspect_ratio=increase,"
            f"crop={w}:{h},boxblur=30[bg];[b]scale={w}:{h}:"
            "force_original_aspect_ratio=decrease[fg];"
            "[bg][fg]overlay=(W-w)/2:(H-h)/2"
        )
    return fill(w, h)


def sound(audio: dict, tracks: int, source: Path) -> str:
    """The filter that turns the source tracks into one balanced [a] input."""
    if tracks == 0:
        return "anullsrc=r=48000:cl=stereo"
    if "voice" not in audio or tracks <= max(audio["voice"], audio.get("game", 0)):
        return f"[0:a:{min(audio.get('mix', 0), tracks - 1)}]anull"
    clean = "highpass=f=90,acompressor=threshold=-30dB:ratio=3:attack=5:release=150"
    gain = min(30.0, VOICE_LUFS - loudness(source, audio["voice"], clean))
    voice = f"[0:a:{audio['voice']}]{clean},volume={gain:.1f}dB,alimiter=limit=0.7"
    if "game" not in audio:
        return voice
    # Only ever turn the game down, and dip it further while someone talks.
    cut = min(0.0, GAME_LUFS - loudness(source, audio["game"]))
    return (
        f"{voice}:level=false,asplit=2[vox][key];"
        f"[0:a:{audio['game']}]volume={cut:.1f}dB[bed];"
        "[bed][key]sidechaincompress=threshold=0.06:ratio=4:attack=15:release=350[dip];"
        "[vox][dip]amix=inputs=2:normalize=0"
    )


def timeline(segs: list[Segment], words: dict[Path, list[dict]]) -> list[dict]:
    """Words moved from source time to output time."""
    out, clock = [], 0.0
    for seg in segs:
        for w in words.get(seg.source, []):
            middle = (w["start"] + w["end"]) / 2
            if seg.start <= middle < seg.end:
                a = max(0.0, (w["start"] - seg.start) / seg.speed)
                b = min(seg.length, (w["end"] - seg.start) / seg.speed)
                out.append({**w, "start": clock + a, "end": clock + b})
        clock += seg.length
    return out


def cards(words: list[dict], most: int, chars: int) -> list[list[dict]]:
    """Group words into captions, breaking at pauses and sentence ends."""
    groups: list[list[dict]] = []
    for word in words:
        last = groups[-1] if groups else None
        if (
            last
            and len(last) < most
            and len(" ".join(x["text"] for x in [*last, word])) <= chars
            and word["start"] - last[-1]["end"] < 0.6
            and last[-1]["text"][-1] not in ".?!"
            and not last[-1].get("last")
        ):
            last.append(word)
        else:
            groups.append([word])
    return groups


def _stamp(t: float) -> str:
    cs = max(0, round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02}:{cs // 100 % 60:02}.{cs % 100:02}"


def _safe(text: str) -> str:
    return text.replace("\\", "/").replace("{", "(").replace("}", ")")


def subtitles(
    words: list[dict], size: tuple[int, int], style: str, title: dict | None
) -> str:
    """An ASS file. `words` style lights up each word as it's spoken."""
    w, h = size
    tall = h > w
    big = round(h * (0.042 if tall else 0.055))
    low = round(h * (0.25 if tall else 0.07))
    font = "Arial Black" if style == "words" else "Arial"
    if style == "lines":
        big = round(big * 0.8)
    lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        f"PlayResX: {w}",
        f"PlayResY: {h}",
        "WrapStyle: 0",
        "",
        "[V4+ Styles]",
        (
            "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, "
            "OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, "
            "ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, "
            "MarginR, MarginV, Encoding"
        ),
        (
            f"Style: Say,{font},{big},&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,"
            f"0,0,0,0,100,100,0,0,1,{big * 0.09:.1f},0,2,60,60,{low},1"
        ),
        (
            f"Style: Title,Arial Black,{round(big * 1.05)},&H00101010,&H00101010,"
            f"&H00FFFFFF,&H00FFFFFF,0,0,0,0,100,100,0,0,3,{big * 0.3:.1f},0,8,70,70,"
            f"{round(h * (0.36 if tall else 0.08))},1"
        ),
        "",
        "[Events]",
        (
            "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, "
            "Effect, Text"
        ),
    ]

    def event(a: float, b: float, name: str, text: str) -> None:
        lines.append(f"Dialogue: 0,{_stamp(a)},{_stamp(b)},{name},,0,0,0,,{text}")

    groups = cards(words, 4, 20 if tall else 34) if style == "words" else []
    if style == "lines":
        groups = cards(words, 14, 42 if tall else 70)
    for i, group in enumerate(groups):
        following = groups[i + 1][0]["start"] if i + 1 < len(groups) else math.inf
        end = min(group[-1]["end"] + 0.35, following)
        if style == "lines":
            event(
                group[0]["start"],
                end,
                "Say",
                _safe(" ".join(x["text"] for x in group)),
            )
            continue
        for k, word in enumerate(group):
            stop = group[k + 1]["start"] if k + 1 < len(group) else end
            shown = [
                f"{{\\c&H3CD7FF&}}{_safe(x['text'])}{{\\c&HFFFFFF&}}"
                if j == k
                else _safe(x["text"])
                for j, x in enumerate(group)
            ]
            event(word["start"], stop, "Say", " ".join(shown))
    if title:
        event(0, float(title.get("seconds", 3)), "Title", _safe(title["text"]))
    return "\n".join(lines) + "\n"


def render(
    spec: dict, base: Path, output: Path, *, cache: Path, defaults: dict | None = None
) -> Path:
    """Render one edit. `base` resolves relative paths in the spec."""
    spec = {**(defaults or {}), **spec}
    if unknown := set(spec) - KEYS:
        raise ValueError(f"Unknown keys: {', '.join(sorted(unknown))}")
    shape = spec.get("format", "wide")
    if shape not in SIZES:
        raise ValueError(f"format must be one of {', '.join(SIZES)}")
    captions = spec.get("captions", "none") or "none"
    if captions not in ("words", "lines", "none"):
        raise ValueError("captions must be words, lines or none")
    title = spec.get("title")
    title = {"text": title} if isinstance(title, str) else title
    size, camera = SIZES[shape], spec.get("camera")
    audio = spec.get("audio") or {"mix": 0}
    segs = segments(spec, base)
    if output.resolve() in {s.source for s in segs}:
        raise ValueError("The output would overwrite its own source")
    infos = {s.source: probe(s.source) for s in segs}

    words: dict[Path, list[dict]] = {}
    if captions != "none" or spec.get("cut_silence"):
        for source in infos:
            words[source] = transcribe.cached(
                source,
                cache / source.stem,
                language=spec.get("language"),
                track=audio.get("voice", audio.get("mix", 0)),
            )["words"]
    if spec.get("cut_silence"):
        segs = [
            part
            for seg in segs
            for part in without_silence(
                seg, words[seg.source], float(spec["cut_silence"])
            )
        ]
    fps = float(
        spec.get("fps") or min(60, round(max(i["fps"] for i in infos.values())))
    )
    mixes = {p: sound(audio, i["audio"], p) for p, i in infos.items()}
    fallback = "split" if shape == "vertical" and camera else "full"

    with tempfile.TemporaryDirectory(prefix="video-tools-") as tmp:
        work = Path(tmp)

        def cut(item: tuple[int, Segment]) -> str:
            n, seg = item
            view = picture(seg.layout or fallback, size, infos[seg.source], camera)
            ffmpeg(
                *("-hwaccel", "auto", "-ss", f"{seg.start:.3f}"),
                *("-t", f"{seg.end - seg.start:.3f}", "-i", seg.source),
                "-filter_complex",
                f"[0:v]setpts=(PTS-STARTPTS)/{seg.speed},fps={fps},{view},"
                f"setsar=1,format=yuv420p[v];{mixes[seg.source]},"
                f"asetpts=PTS-STARTPTS,atempo={seg.speed},aresample=48000,"
                "aformat=channel_layouts=stereo[a]",
                *("-map", "[v]", "-map", "[a]", "-t", f"{seg.length:.3f}"),
                *(
                    *video_args(14),
                    "-fps_mode",
                    "cfr",
                    "-c:a",
                    "pcm_s16le",
                    work / f"{n:04}.mkv",
                ),
            )
            return f"file '{n:04}.mkv'\n"

        with ThreadPoolExecutor(3) as pool:
            listing = "".join(pool.map(cut, enumerate(segs)))
        (work / "list.txt").write_text(listing, encoding="utf-8")
        ffmpeg("-f", "concat", "-i", "list.txt", "-c", "copy", "joined.mkv", cwd=work)

        # Each cut lands on a whole frame, so place words by the real lengths.
        placed = timeline(segs, words) if captions != "none" else []
        video = "null"
        if placed or title:
            (work / "captions.ass").write_text(
                subtitles(placed, size, captions, title), encoding="utf-8"
            )
            video = "ass=captions.ass"  # relative, so no drive letter to escape
        inputs: list[object] = ["-i", "joined.mkv"]
        level = loudnorm(work / "joined.mkv", float(spec.get("loudness", -14)))
        mix = f"[0:a]{level}[a]"
        if music := spec.get("music"):
            song = (base / Path(music["file"]).expanduser()).resolve()
            probe(song)
            inputs += ["-stream_loop", "-1", "-i", song]
            total = sum(s.length for s in segs)
            mix = (
                f"[0:a]{level}[m];[1:a]volume={float(music.get('volume', -24))}dB,"
                f"afade=t=out:st={max(0, total - 1.5):.2f}:d=1.5[s];"
                "[m][s]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.84[a]"
            )
        output.parent.mkdir(parents=True, exist_ok=True)
        part = output.with_name(output.stem + ".part.mp4").resolve()
        ffmpeg(
            *(*inputs, "-filter_complex", f"[0:v]{video}[v];{mix}"),
            *("-map", "[v]", "-map", "[a]", *video_args(23), "-r", fps, "-c:a", "aac"),
            *("-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", part),
            cwd=work,
            subtitles=video != "null",
        )
        part.replace(output)
    return output


def load(path: Path) -> dict:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"{path} isn't an edit file")  # noqa: TRY004
    return data
