"""video-tools: walkthroughs, clips and edits, for one or many tenants."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from . import tenants

NEW = ("tenants", "run", "transcribe", "clips", "edit")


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
    return parser


def _new(args: argparse.Namespace, tenant: tenants.Tenant | None) -> int:
    from . import clips, edit, transcribe

    output = tenant.output if tenant else Path.cwd() / "output"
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
            args.media.resolve(),
            target,
            language=args.language or defaults.get("language"),
            track=args.track,
        )
        print(f"{len(data['words'])} words, {data['language']}: {target}")
    elif args.command == "clips" and args.action == "suggest":
        media = args.media.resolve()
        folder = output / media.stem
        print(clips.suggest(media, folder, count=args.count, defaults=defaults))
    elif args.command == "clips":
        only = set(args.only) if args.only else None
        clips.make(args.file.resolve(), only=only, cache=output)
    else:
        path = args.file.resolve()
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
    except (ValueError, OSError) as exc:
        print(exc, file=sys.stderr)
        raise SystemExit(2) from None
