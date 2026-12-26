"""video-tools: walkthroughs, shorts, clips and edits, for one or many tenants."""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from . import tenants

NEW = ("tenants", "run", "transcribe", "clips", "edit", "short")


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="video-tools", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("tenants", help="list tenants and their projects")
    run = sub.add_parser("run", help="run a tenant project's own command")
    run.add_argument("slug")
    run.add_argument("--project", default="default")
    run.add_argument("args", nargs=argparse.REMAINDER)
    text = sub.add_parser("transcribe", help="word-timed transcript as JSON")
    text.add_argument("media", type=Path)
    text.add_argument("--language")
    text.add_argument("--track", type=int, default=0)
    text.add_argument("--output", type=Path)
    clips = sub.add_parser("clips", help="suggest and cut short clips")
    kinds = clips.add_subparsers(dest="action", required=True)
    find = kinds.add_parser("suggest")
    find.add_argument("media", type=Path)
    find.add_argument("--count", type=int, default=5)
    make = kinds.add_parser("make")
    make.add_argument("file", type=Path)
    make.add_argument("--only", action="append")
    cut = sub.add_parser("edit", help="render an edit file")
    cut.add_argument("file", type=Path)
    short = sub.add_parser("short", help="narrated shorts, in any look")
    steps = short.add_subparsers(dest="action", required=True)
    steps.add_parser("list", help="this tenant's episodes")
    new = steps.add_parser("new", help="start an episode")
    new.add_argument("slug")
    new.add_argument("title")
    new.add_argument("--look", default="paper")
    new.add_argument("--language", default="es")
    for name, text in {
        "check": "check the script",
        "voice": "narrate it with ElevenLabs (costs credits) or a recording",
        "captions": "rebuild the captions",
        "stills": "one picture per scene",
        "render": "the finished video",
        "blender": "render the episode's Blender scene",
    }.items():
        step = steps.add_parser(name, help=text)
        step.add_argument("slug")
        if name == "voice":
            step.add_argument("--take", type=int, default=1)
            step.add_argument("--force", action="store_true")
            step.add_argument("--recording", type=Path)
        if name in ("stills", "render"):
            step.add_argument("--look")
        if name == "render":
            step.add_argument("--draft", action="store_true")
            step.add_argument("--label", help="render beside the main cut")
        if name == "blender":
            step.add_argument("args", nargs=argparse.REMAINDER)
    return parser


def _short(args: argparse.Namespace, tenant: tenants.Tenant | None) -> int:
    from .short import blender, check, episode, render, voice

    if tenant is None:
        raise ValueError("Shorts belong to a tenant: video-tools --tenant <slug> short")
    if args.action == "list":
        for slug in episode.every(tenant):
            data = episode.Episode(tenant, slug).data
            print(f"{slug:<28} {data.get('look', '-'):<10} {data['title']}")
        return 0
    if args.action == "new":
        print(episode.create(tenant, args.slug, args.title, args.look, args.language))
        return 0
    ep = episode.Episode(tenant, args.slug)
    if args.action == "check":
        errors, warnings = check.script(ep)
        for kind, found in (("error", errors), ("warning", warnings)):
            for line in found:
                print(f"{kind}: {line}")
        print(f"{len(errors)} errors, {len(warnings)} warnings")
        return 1 if errors else 0
    if args.action == "voice":
        if args.recording:
            voice.use_recording(ep, args.recording.resolve())
        else:
            voice.synthesize(ep, args.take, force=args.force)
            voice.use_take(ep, args.take)
        print(ep.voice)
    elif args.action == "captions":
        voice.make_captions(ep)
    elif args.action == "stills":
        print(render.stills(ep, args.look))
    elif args.action == "render":
        print(render.render(ep, args.look, label=args.label, draft=args.draft))
    else:
        rest = args.args[1:] if args.args[:1] == ["--"] else args.args
        print(blender.run(ep, rest))
    return 0


def _new(args: argparse.Namespace, tenant: tenants.Tenant | None) -> int:
    from . import clips, edit, transcribe

    if args.command == "short":
        return _short(args, tenant)
    output = tenant.output if tenant else Path.cwd() / "output"

    def source(path: Path) -> Path:
        """A file as given, or by name from the tenant's input folder."""
        if tenant and not path.exists() and (tenant.path / "input" / path).exists():
            path = tenant.path / "input" / path
        return path.resolve()

    defaults = (tenant.config.get("clips") or {}) if tenant else {}
    if args.command == "tenants":
        for t in tenants.everyone():
            print(f"{t.slug:<20} {t.name}")
            for name in t.config.get("projects") or {}:
                folder, command = t.project(name)
                state = "" if folder.is_dir() else "  (not on this computer)"
                print(f"  {name:<18} {' '.join(command)}{state}")
    elif args.command == "run":
        rest = args.args[1:] if args.args[:1] == ["--"] else args.args
        return tenants.run(tenants.load(args.slug), args.project, rest)
    elif args.command == "transcribe":
        target = args.output or output / args.media.stem / "transcript.json"
        data = transcribe.transcribe(
            source(args.media),
            target,
            language=args.language or defaults.get("language"),
            track=args.track,
        )
        print(f"{len(data['words'])} words, {data['language']}: {target}")
    elif args.command == "clips" and args.action == "suggest":
        media = source(args.media)
        folder = output / media.stem
        print(clips.suggest(media, folder, count=args.count, defaults=defaults))
    elif args.command == "clips":
        only = set(args.only) if args.only else None
        clips.make(args.file.resolve(), only=only, cache=output)
    else:
        path = source(args.file)
        spec = edit.load(path)
        target = path.parent / spec.get("output", f"{path.stem}.mp4")
        print(edit.render(spec, path.parent, target, cache=output, defaults=defaults))
    return 0


def main() -> None:
    argv = sys.argv[1:]
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    try:
        tenant = None
        if argv[:1] == ["--tenant"]:
            if len(argv) < 3:
                raise ValueError("--tenant needs a slug and a command")
            tenant = tenants.load(argv[1])
            tenants.load_env(tenant.path / ".env")
            argv = argv[2:]
        tenants.load_env(tenants.home().parent / ".env")
        if argv and argv[0] not in NEW and not argv[0].startswith("-"):
            # A walkthrough command. The pipeline reads its folder on import.
            if tenant:
                os.chdir(tenant.path)
            sys.argv = [sys.argv[0], *argv]
            from .cli import main as walkthrough

            walkthrough()
            return
        raise SystemExit(_new(_parser().parse_args(argv), tenant))
    except subprocess.CalledProcessError as exc:
        print(f"{Path(str(exc.cmd[0])).stem} stopped with an error", file=sys.stderr)
        raise SystemExit(1) from None
    except (ValueError, OSError) as exc:
        print(exc, file=sys.stderr)
        raise SystemExit(2) from None
