"""Draw an episode with its look, then add voice and music."""

from __future__ import annotations

import importlib.util
import json
import math
import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from ..files import ignore_in_dropbox
from ..media import ffmpeg, loudnorm
from . import check, voice
from .episode import LOOKS, SQUARE, Episode, read, write

PROJECT = Path(__file__).resolve().parents[3] / "remotion"
FPS = 30
# Draw on the graphics card, through ANGLE. Three times faster than the CPU.
GPU = "--gl=angle"
# The picture is drawn at 1440 wide. YouTube gets it as is and the 1080 master
# is scaled down from it.
SCALE = 4 / 3
CONCURRENCY = os.environ.get("VIDEO_TOOLS_CONCURRENCY") or str(
    min(8, max(4, (os.cpu_count() or 4) // 4))
)
AUDIO = ["-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-ac", "2"]
AUDIO += ["-movflags", "+faststart"]


def install() -> None:
    """Install the drawing side the first time it's needed."""
    if not (PROJECT / "package.json").is_file():
        raise ValueError("Shorts need the video-tools checkout, not the package alone")
    modules = PROJECT / "node_modules"
    if (modules / "@remotion" / "cli").is_dir():
        return
    pnpm = shutil.which("pnpm")
    if not pnpm or not shutil.which("node"):
        raise ValueError("Shorts need Node and pnpm (https://pnpm.io/installation)")
    # Remotion downloads its browser to .remotion.
    for folder in (modules, PROJECT.parent / ".remotion"):
        folder.mkdir(exist_ok=True)
        ignore_in_dropbox(folder)
    subprocess.run([pnpm, "install", "--frozen-lockfile"], cwd=PROJECT, check=True)


def _remotion(art: Path, *args: object) -> None:
    cli = PROJECT / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
    subprocess.run(
        [shutil.which("node") or "node", str(cli), *map(str, args)],
        cwd=PROJECT,
        env={**os.environ, "VIDEO_TOOLS_ART": str(art)},
        check=True,
    )


def typecheck(art: Path) -> None:
    """Catch mistakes in the episode's art before a long render."""
    folder = art.parent.as_posix()
    config = PROJECT / "node_modules" / ".art-tsconfig.json"
    paths = {"@looks/*": ["../src/looks/*"], "*": ["./@types/*", "./*"]}
    options = {"typeRoots": ["./@types"], "paths": paths}
    write(
        config,
        {
            "extends": "../tsconfig.json",
            "compilerOptions": options,
            "include": ["../src/looks", folder],
        },
    )
    tsc = PROJECT / "node_modules" / "typescript" / "bin" / "tsc"
    done = subprocess.run(
        [shutil.which("node") or "node", str(tsc), "--noEmit", "-p", str(config)],
        cwd=PROJECT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if done.returncode:
        raise ValueError(f"The art doesn't compile:\n{done.stdout[:3000]}")


def _digits(words: list[dict], pairs: list[list[str]]) -> list[dict]:
    """Show spoken numbers as digits, sharing out the time they take."""

    def bare(text: str) -> str:
        return re.sub(r"[.,;:!?]+$", "", text).lower()

    swaps = [(a.lower().split(), b.split()) for a, b in pairs]
    out, i = [], 0
    while i < len(words):
        for spoken, shown in swaps:
            part = words[i : i + len(spoken)]
            if [bare(w["t"]) for w in part] == spoken:
                tail = part[-1]["t"][len(bare(part[-1]["t"])) :]
                start, step = part[0]["s"], (part[-1]["e"] - part[0]["s"]) / len(shown)
                for j, text in enumerate(shown):
                    end = tail if j == len(shown) - 1 else ""
                    a, b = start + step * j, start + step * (j + 1)
                    out.append({"t": text + end, "s": round(a, 3), "e": round(b, 3)})
                i += len(spoken)
                break
        else:
            out.append(words[i])
            i += 1
    return out


def _timeline(ep: Episode, timing: dict) -> dict:
    """The square looks' own format: scenes with spoken and shown words."""
    scenes = []
    for s in timing["scenes"]:
        words = [
            {"t": w["text"], "s": round(w["start_s"], 3), "e": round(w["end_s"], 3)}
            for w in timing["words"]
            if w["scene_id"] == s["id"]
        ]
        shown = _digits(words, ep.data.get("caption_digits") or [])
        view = {"vs": round(s["start_s"], 3), "ve": round(s["end_s"], 3)}
        edges = {"s": words[0]["s"], "e": words[-1]["e"]}
        scenes.append({"id": s["id"], **edges, **view, "words": words, "caps": shown})
    duration = round(scenes[-1]["e"] + 2.5, 3)  # hold the last picture
    scenes[-1]["ve"] = duration
    scenes[0]["caps"][0]["s"] = 0.0  # the first frame is often the preview
    return {"title": ep.data["title"], "duration": duration, "scenes": scenes}


def props(ep: Episode, base: str, options: dict) -> dict:
    """Everything the look needs to draw the episode."""
    if not ep.timing.is_file() or not ep.cards.is_file():
        raise ValueError(f"{ep.slug} has no narration yet: run the voice step")
    timing = read(ep.timing)
    if base in SQUARE:
        timeline = _timeline(ep, timing)
        found = {"timeline": timeline, "duration": timeline["duration"]}
        return {**found, "scenes": timing["scenes"], **options.get("props", {})}
    measured = {s["id"]: s for s in timing["scenes"]}
    scenes = []
    for s in ep.data["scenes"]:
        words = [w for w in timing["words"] if w["scene_id"] == s["id"]]
        scenes.append({"note": "", **s, **measured[s["id"]], "words": words})
    series = {"name": ep.brand.get("name", ep.tenant.name)}
    series["handle"] = ep.brand.get("handle", "")
    series |= {k: ep.text[k] for k in ("tagline", "follow") if k in ep.text}
    return {
        "slug": ep.slug,
        "title": ep.data["title"],
        "cover": ep.data.get("cover", ""),
        "duration": timing["audio_duration_s"],
        "scenes": scenes,
        "cards": read(ep.cards)["cards"],
        "series": series,
        "cta": ep.text.get("cta", ""),
        **{k: ep.data[k] for k in ("motion", "clickHz") if k in ep.data},
        **options.get("props", {}),
    }


def _score(ep: Episode, base: str, found: dict, spoken: Path, target: Path) -> None:
    from . import score

    own = ep.path / "score.py"
    if own.is_file():
        spec = importlib.util.spec_from_file_location("episode_score", own)
        assert spec and spec.loader
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        score.compose(found, spoken, target, effects=module.effects, music=module.music)
    elif base in SQUARE:
        score.pad(found, target)
    else:
        score.tonal(found, target, base)


def _mix(ep: Episode, base: str, found: dict, out: Path) -> Path:
    """Voice and music at the loudness the networks play at."""
    spoken, music, mix = out / "voice.wav", out / "score.wav", out / "mix.wav"
    same = ["-ar", 48000, "-ac", 2]
    ffmpeg("-i", ep.voice, "-af", loudnorm(ep.voice, -14), *same, spoken)
    _score(ep, base, found, spoken, music)
    voice_in = f"[0:a]apad=whole_dur={found['duration']}"
    if base in SQUARE:
        graph = f"{voice_in},asplit=2[v][k];[1:a]lowpass=f=1400,volume=-19dB[m];"
        graph += "[m][k]sidechaincompress=threshold=0.03:ratio=3:attack=40:release=600"
        graph += "[d];[v][d]amix=inputs=2:duration=first:normalize=0[a]"
    else:
        graph = f"{voice_in}[v];[v][1:a]amix=inputs=2:duration=first:normalize=0[a]"
    ffmpeg(
        "-i", spoken, "-i", music, "-filter_complex", graph, "-map", "[a]", *same, mix
    )
    final = out / "sound.wav"
    ffmpeg("-i", mix, "-af", loudnorm(mix, -14), *same, final)
    for path in (spoken, mix):
        path.unlink()
    return final


def _contact_sheet(out: Path, video: Path, found: dict, size: tuple[int, int]) -> None:
    from PIL import Image, ImageDraw

    marks = [(0.0, "opening")]
    for s in found["scenes"]:
        marks.append((s["start_s"] + s["duration_s"] * 0.56, s["id"]))
    marks.append((found["duration"] - 1.3, "end"))
    w, h = 360, round(360 * size[1] / size[0])
    sheet = Image.new("RGB", (w * 4, (h + 26) * math.ceil(len(marks) / 4)), "#20262a")
    draw = ImageDraw.Draw(sheet)
    frame = out / "frame.png"
    for i, (second, label) in enumerate(marks):
        cut = ["-ss", f"{second:.3f}", "-i", video, "-frames:v", 1]
        ffmpeg(*cut, "-vf", f"scale={w}:{h}", frame)
        x, y = i % 4 * w, i // 4 * (h + 26)
        with Image.open(frame) as image:
            sheet.paste(image, (x, y + 26))
        draw.text((x + 9, y + 7), f"{label} | {second:.1f}s", fill="white")
    frame.unlink()
    sheet.save(out / "contact.jpg", quality=94)


def _setup(ep: Episode, look: str | None, label: str | None):
    install()
    name, base, options = ep.look(look)
    art = ep.art(base)
    typecheck(art)
    out = ep.out / (f"{name}--{label}" if label else name)
    out.mkdir(exist_ok=True)
    found = props(ep, base, options)
    write(out / "props.json", found)
    return art, base, out, found


def stills(ep: Episode, look: str | None = None) -> Path:
    """One small picture per scene, to review the art in seconds."""
    art, _, out, found = _setup(ep, look, None)
    folder = out / "stills"
    folder.mkdir(exist_ok=True)
    shared = ["Episode", f"--props={out / 'props.json'}", "--log=error"]
    bundle = out / "bundle"
    _remotion(
        art,
        *("bundle", "src/index.tsx", f"--out-dir={bundle}"),
        *(f"--public-dir={ep.public()}", "--log=error"),
    )

    def draw(job: tuple[int, dict]) -> None:
        i, s = job
        frame = round((s["start_s"] + s["duration_s"] * 0.6) * FPS)
        target = folder / f"{i:02d}-{s['id']}.png"
        # Each one starts its own server, so give each its own port.
        flags = [f"--frame={frame}", f"--port={4100 + i}", "--scale=0.5"]
        _remotion(
            art,
            "still",
            bundle,
            shared[0],
            target,
            *shared[1:],
            *flags,
            GPU,
        )

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(draw, enumerate(found["scenes"])))
    shutil.rmtree(bundle)
    return folder


def render(
    ep: Episode, look: str | None = None, *, label: str | None = None, draft: bool
) -> Path:
    if not draft:
        errors, _ = check.script(ep)
        if errors:
            raise ValueError("The script isn't ready:\n- " + "\n- ".join(errors))
        voice.approved(ep)
    art, base, out, found = _setup(ep, look, label)
    size = LOOKS[base]
    picture = out / ("draft-picture.mp4" if draft else "picture.mp4")
    shared = [f"--public-dir={ep.public()}", "--log=error", GPU]
    quality = [f"--scale={SCALE}", "--video-bitrate=20M"]
    if draft:
        quality = ["--scale=0.5", "--crf=18"]
    print(f"Drawing {ep.slug}, {found['duration']:.1f} s", flush=True)
    _remotion(
        art,
        *("render", "src/index.tsx", "Episode", picture),
        *(f"--props={out / 'props.json'}", "--codec=h264", "--muted"),
        *("--pixel-format=yuv420p", "--color-space=bt709"),
        *(f"--concurrency={CONCURRENCY}", *quality, *shared),
    )
    sound = _mix(ep, base, found, out)
    both = ["-i", picture, "-i", sound, "-map", "0:v", "-map", "1:a"]
    if draft:
        target = out / "draft.mp4"
        ffmpeg(*both, "-c:v", "copy", *AUDIO, target)
        picture.unlink()
        return target
    # The networks encode uploads again, so give them plenty of detail.
    target = out / "master.mp4"
    colors = ["-colorspace", "bt709", "-color_primaries", "bt709"]
    ffmpeg(
        *(*both, "-vf", f"scale={size[0]}:{size[1]}:flags=lanczos"),
        *("-c:v", "libx264", "-preset", "slow", "-profile:v", "high"),
        *("-pix_fmt", "yuv420p", "-b:v", "12M", "-maxrate", "16M", "-bufsize", "24M"),
        *(*colors, "-color_trc", "bt709", *AUDIO, target),
    )
    ffmpeg(*both, "-c:v", "copy", *AUDIO, out / "master-1440.mp4")
    picture.unlink()
    write(out / "master-qa.json", check.master(target, size, found["duration"]))
    cover = out / "cover-props.json"
    cover.write_text(json.dumps({**found, "coverMode": True}), encoding="utf-8")
    _remotion(
        art,
        *("still", "src/index.tsx", "Episode", out / "cover.png"),
        *(f"--props={cover}", "--frame=0", *shared),
    )
    cover.unlink()
    shutil.copy2(ep.out / "captions.srt", out / "captions.srt")
    _contact_sheet(out, target, found, size)
    return target
