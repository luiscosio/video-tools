import itertools
import json
import subprocess
import sys

import pytest

from video_tools import assemble, clips, edit, files, media, tenants


@pytest.fixture
def home(tmp_path, monkeypatch):
    monkeypatch.setenv("VIDEO_TENANTS", str(tmp_path / "tenants"))
    folder = tmp_path / "tenants" / "acme"
    (folder / "video").mkdir(parents=True)
    (folder / "tenant.yaml").write_text(
        "name: Acmé\nprojects:\n  default:\n    path: video\n"
        f"    run: ['{sys.executable}', '-c', "
        '\'import sys,os; open("ran.txt","w").write(sys.argv[1])\']\n',
        encoding="utf-8",
    )
    return folder


@pytest.fixture
def recording(tmp_path):
    """Four seconds of video with a mix, a voice and a loud game track."""
    path = tmp_path / "año nuevo.mp4"
    tone = "sine=frequency={}:duration=4,volume={}"
    media.ffmpeg(
        *("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=4"),
        *("-f", "lavfi", "-i", tone.format(300, 1)),
        *("-f", "lavfi", "-i", tone.format(400, 0.2)),
        *("-f", "lavfi", "-i", tone.format(900, 4)),
        *("-map", "0", "-map", "1", "-map", "2", "-map", "3"),
        *("-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", path),
    )
    return path


def words(*items):
    return [{"start": a, "end": b, "text": t} for a, b, t in items]


def test_tenant_runs_its_own_project(home):
    tenant = tenants.load("acme")
    assert tenant.name == "Acmé"
    assert tenants.run(tenant, "default", ["check"]) == 0
    assert (home / "video" / "ran.txt").read_text() == "check"


@pytest.mark.parametrize("slug", ["../acme", "Acme", "nobody"])
def test_unknown_or_unsafe_tenant_is_refused(home, slug):
    with pytest.raises(ValueError):
        tenants.load(slug)


def test_env_file_never_overrides_the_environment(tmp_path, monkeypatch):
    monkeypatch.setenv("VT_KEPT", "shell")
    monkeypatch.delenv("VT_NEW", raising=False)
    (tmp_path / ".env").write_text('VT_KEPT=file\nexport VT_NEW="a=b"\n# no\n')
    tenants.load_env(tmp_path / ".env", tmp_path / "missing")
    import os

    assert (os.environ["VT_KEPT"], os.environ.pop("VT_NEW")) == ("shell", "a=b")


@pytest.mark.parametrize(
    ("value", "expected"), [(12.5, 12.5), ("1:23.5", 83.5), ("1:02:03", 3723)]
)
def test_times(value, expected):
    assert edit.seconds(value) == expected


def test_words_follow_cuts_and_speed(tmp_path):
    src = tmp_path / "a.mp4"
    segs = [edit.Segment(src, 10, 12), edit.Segment(src, 20, 24, speed=2)]
    said = words((10.5, 11, "uno"), (15, 16, "fuera"), (22, 23, "dos"))
    placed = edit.timeline(segs, {src: said})
    assert [(w["text"], w["start"], w["end"]) for w in placed] == [
        ("uno", 0.5, 1),
        ("dos", 3, 3.5),
    ]


def test_long_pauses_are_cut(tmp_path):
    seg = edit.Segment(tmp_path / "a.mp4", 0, 10)
    parts = edit.without_silence(seg, words((1, 2, "a"), (6, 7, "b")), 1.2)
    assert [(p.start, p.end) for p in parts] == [(0.75, 2.25), (5.75, 7.25)]


def test_captions_break_at_sentences_and_escape_braces():
    said = words((0, 1, "Hola."), (1, 2, "{\\b1}x"))
    assert len(edit.cards(said, 4, 40)) == 2
    text = edit.subtitles(said, (1080, 1920), "words", None)
    assert "{\\b1}" not in text


def test_suggestions_prefer_reactions_and_never_overlap():
    lines = [
        {"start": t, "end": t + 9, "text": "¡Guau, no manches!" if t == 60 else "eh"}
        for t in range(0, 120, 10)
    ]
    loud = [-20.0 if 60 <= i / 2 < 69 else -50.0 for i in range(240)]
    found = clips.candidates({"segments": lines}, loud, 3)
    best = max(found, key=lambda c: c["score"])
    assert best["start"] <= 60 <= best["end"]
    assert all(a["end"] <= b["start"] + 1 for a, b in itertools.pairwise(found))


def test_edit_renders_vertical_split_with_balanced_audio(recording, tmp_path):
    spec = {
        "source": recording.name,
        "format": "vertical",
        "audio": {"voice": 1, "game": 2},
        "camera": {"x": 0, "y": 180, "w": 320, "h": 180},
        "title": "Prueba: 'uno', dos",
        "segments": [{"start": 0, "end": 1.5}, {"start": 2, "end": 4, "speed": 2}],
    }
    out = edit.render(spec, tmp_path, tmp_path / "out.mp4", cache=tmp_path)
    info = media.probe(out)
    assert (info["width"], info["height"], info["audio"]) == (1080, 1920, 1)
    assert info["duration"] == pytest.approx(2.5, abs=0.15)


def test_edit_refuses_to_overwrite_its_source(recording, tmp_path):
    with pytest.raises(ValueError, match="overwrite"):
        edit.render({"source": recording.name}, tmp_path, recording, cache=tmp_path)


def test_misspelled_key_is_reported(recording, tmp_path):
    spec = {"source": recording.name, "caption": "words"}
    with pytest.raises(ValueError, match="caption"):
        edit.render(spec, tmp_path, tmp_path / "o.mp4", cache=tmp_path)


def test_subtitle_filter_accepts_awkward_paths(tmp_path):
    folder = tmp_path / "it's, [a] test"
    folder.mkdir()
    srt = folder / "a.srt"
    srt.write_text("1\n00:00:00,000 --> 00:00:01,000\nHola\n", encoding="utf-8")
    media.ffmpeg(
        *("-f", "lavfi", "-i", "color=s=320x180:d=0.2"),
        *("-vf", f"subtitles={assemble._escape(srt)}", "-f", "null", "-"),
        subtitles=True,
    )


def test_client_adapters_do_not_see_the_new_modules():
    """Projects extend their package with PIPELINE_PATH only."""
    code = (
        "import json,types,video_tools as v,pkgutil;"
        "print(json.dumps([m.name for m in pkgutil.iter_modules([v.PIPELINE_PATH])]))"
    )
    done = subprocess.run(
        [sys.executable, "-c", code], capture_output=True, text=True, check=True
    )
    assert not {"edit", "clips", "tenants", "main"} & set(json.loads(done.stdout))


def test_reads_narration_saved_by_older_versions_on_windows(tmp_path):
    for encoding in ("utf-8", "cp1252"):
        path = tmp_path / f"{encoding}.json"
        path.write_text("así", encoding=encoding)
        assert files.read_text(path) == "así"
