"""One episode of one tenant: where its files are and what its brand says.

tenants/<slug>/
    tenant.yaml
    assets/                    # images any episode can use
    episodes/<episode>/
        episode.json           # script, sources, look
        art/<look>.tsx         # this episode's scenes
        score.py               # optional music and effects
    output/<episode>/          # generated, ignored by Git
        media/                 # clips and pictures the art loads
"""

from __future__ import annotations

import json
import os
import re
import shutil
from dataclasses import dataclass, field
from pathlib import Path

from ..files import ignore_in_dropbox
from ..tenants import Tenant

LOOKS = {
    # look: (frame size, extra Remotion flags)
    "directed": ((1080, 1920), []),
    "paper": ((1080, 1920), []),
    "desk": ((1080, 1920), []),
    "desk-3d": ((1080, 1920), ["--gl=angle"]),
    "cinema": ((1080, 1920), ["--gl=angle"]),
    "cardboard": ((1080, 1920), []),
    "presenter": ((1080, 1920), []),
    "blueprint": ((1080, 1080), []),
    "doodle": ((1080, 1080), []),
}
SQUARE = {"blueprint", "doodle"}


def read(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def write(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    path.write_text(text, encoding="utf-8", newline="\n")


@dataclass
class Episode:
    tenant: Tenant
    slug: str
    data: dict = field(init=False)

    def __post_init__(self) -> None:
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", self.slug):
            raise ValueError(f"Use lowercase letters, digits and hyphens: {self.slug}")
        path = self.path / "episode.json"
        if not path.is_file():
            known = ", ".join(every(self.tenant)) or "none"
            raise ValueError(
                f"{self.tenant.slug} has no episode {self.slug!r}. Known: {known}"
            )
        self.data = read(path)

    @property
    def path(self) -> Path:
        return self.tenant.path / "episodes" / self.slug

    @property
    def out(self) -> Path:
        folder = self.tenant.output / self.slug
        if not folder.is_dir():
            folder.mkdir(parents=True)
            ignore_in_dropbox(folder)
        return folder

    @property
    def voice(self) -> Path:
        return self.out / "creator-voice.wav"

    @property
    def timing(self) -> Path:
        return self.out / "narration-timing.json"

    @property
    def cards(self) -> Path:
        return self.out / "captions.cards.json"

    @property
    def language(self) -> str:
        return self.data.get("language", "es")

    @property
    def brand(self) -> dict:
        return self.tenant.config.get("brand") or {}

    @property
    def text(self) -> dict:
        """Opener, closing line and labels in the episode's language."""
        return (self.brand.get("text") or {}).get(self.language) or {}

    @property
    def voices(self) -> list[str]:
        """Voices this tenant may use, the current one first."""
        listed = [str(v) for v in self.brand.get("voices") or []]
        fallback = os.environ.get("ELEVENLABS_VOICE_ID")
        return listed or ([fallback] if fallback else [])

    def look(self, name: str | None = None) -> tuple[str, str, dict]:
        """(name, base look, options). A look can reuse another one's art."""
        name = name or self.data.get("look")
        if not name:
            raise ValueError(f"{self.slug} has no look. Set one of: {', '.join(LOOKS)}")
        options = (self.data.get("looks") or {}).get(name) or {}
        base = options.get("uses", name)
        if base not in LOOKS:
            raise ValueError(f"Unknown look {base!r}. Known: {', '.join(LOOKS)}")
        return name, base, options

    def art(self, base: str) -> Path:
        path = self.path / "art" / f"{base}.tsx"
        if not path.is_file():
            raise ValueError(
                f"{self.slug} has no scenes for {base!r}: {path} is missing"
            )
        return path

    def public(self) -> Path:
        """The files the art can load: shared assets, then this episode's."""
        target = self.out / "public"
        for source, folder in (
            (self.tenant.path / "assets", target),
            (self.path / "assets", target),
            (self.out / "media", target / "media"),
        ):
            for item in source.rglob("*") if source.is_dir() else []:
                copy = folder / item.relative_to(source)
                if item.is_file() and (
                    not copy.is_file()
                    or copy.stat().st_mtime_ns != item.stat().st_mtime_ns
                ):
                    copy.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(item, copy)
        target.mkdir(exist_ok=True)
        return target


def every(tenant: Tenant) -> list[str]:
    folder = tenant.path / "episodes"
    return [p.parent.name for p in sorted(folder.glob("*/episode.json"))]


ART = {
    "directed": """import React from 'react';
import {directedEpisode} from '@looks/directed';
import {Text, type ShotProps} from '@looks/directed/Primitives';

const Art = ({scene}: ShotProps) => <Text y={960} size={54}>{scene.caption}</Text>;

export default directedEpisode(Art);
""",
    "paper": """import React from 'react';
import {paperEpisode, type PaperArt} from '@looks/paper';
import {Sheet, Text} from '@looks/paper/Collage';

const Art: PaperArt = ({s}) => <Sheet><Text y={310} size={42}>{s.caption}</Text></Sheet>;

export default paperEpisode(Art);
""",
    "blueprint": """import React from 'react';
import {blueprintEpisode} from '@looks/blueprint';
import {Fig} from '@looks/blueprint/kit';

const Hook: React.FC = () => <Fig label="THE HOOK" title="HOOK" />;
const Idea: React.FC = () => <Fig label="THE IDEA" title="IDEA" />;
const Closing: React.FC = () => <Fig label="THE CLOSING" title="CLOSING" />;

export default blueprintEpisode({hook: Hook, idea: Idea, closing: Closing}, {footer: ''});
""",
}


def create(tenant: Tenant, slug: str, title: str, look: str, language: str) -> Path:
    if look not in ART:
        raise ValueError(
            f"Start from {', '.join(ART)}. For {look!r}, copy the art of an episode "
            "that uses it."
        )
    path = tenant.path / "episodes" / slug
    if path.exists():
        raise ValueError(f"{path} already exists")
    text = ((tenant.config.get("brand") or {}).get("text") or {}).get(language) or {}
    scenes = [
        {"id": name, "narration": "", "headline": "", "caption": "", "visual": ""}
        for name in ("hook", "idea", "closing")
    ]
    scenes[-1]["narration"] = text.get("cta", "")
    write(
        path / "episode.json",
        {
            "slug": slug,
            "title": title,
            "language": language,
            "look": look,
            "cover": title.upper(),
            "captions": {"max_words": 6, "max_characters": 34},
            "scenes": scenes,
            "sources": [],
            "claims": [],
        },
    )
    art = path / "art" / f"{look}.tsx"
    art.parent.mkdir()
    art.write_text(ART[look], encoding="utf-8", newline="\n")
    return path
