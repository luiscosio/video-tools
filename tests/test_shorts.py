"""Shorts: timing, captions, voice check, prose and episode files."""

import unittest

import numpy as np
import pytest

from video_tools import main, tenants
from video_tools.short import (
    breaths,
    captions,
    check,
    episode,
    prose,
    render,
    score,
    voice,
)
from video_tools.short.match import match_ratio, words
from video_tools.short.timing import (
    TranscriptWord,
    align_sequences,
    keys_match,
    normalize,
    timing_from_alignment,
    timing_from_transcript,
)

case = unittest.TestCase()


def timed_words(
    text: str,
    *,
    scene_id: str = "hook",
    seconds_per_word: float = 0.4,
) -> list[dict]:
    return [
        {
            "text": token,
            "scene_id": scene_id,
            "start_s": index * seconds_per_word,
            "end_s": (index + 1) * seconds_per_word,
        }
        for index, token in enumerate(text.split())
    ]


def test_cards_are_clause_aware_and_respect_limits():
    groups = captions.semantic_word_cards(
        timed_words(
            "Hace cinco años esto sonaba absurdo, pero la imitación siguió "
            "mejorando hasta superar pruebas difíciles."
        ),
        10,
        58,
    )
    rendered = [" ".join(word["text"] for word in group) for group in groups]
    case.assertEqual(
        rendered,
        [
            "Hace cinco años esto sonaba absurdo,",
            "pero la imitación siguió mejorando",
            "hasta superar pruebas difíciles.",
        ],
    )
    case.assertTrue(all(len(group) <= 10 for group in groups))
    case.assertTrue(all(len(text) <= 58 for text in rendered))


def test_cards_do_not_end_on_weak_connector():
    groups = captions.semantic_word_cards(
        timed_words(
            "El sistema aprende a diseñar la herramienta que después mejora "
            "el proceso completo y produce otro sistema."
        ),
        7,
        58,
    )
    weak = captions.WEAK_ENDINGS
    for group in groups[:-1]:
        case.assertNotIn(captions._normalized_token(group[-1]), weak)


def test_scene_boundaries_are_never_crossed():
    words = timed_words("Primera escena sin punto", scene_id="uno")
    words.extend(timed_words("Segunda escena completa.", scene_id="dos"))
    groups = captions.semantic_word_cards(words, 10, 58)
    case.assertTrue(
        all(len({word["scene_id"] for word in group}) == 1 for group in groups)
    )


def test_protected_pairs_stay_on_one_card():
    groups = captions.semantic_word_cards(
        timed_words(
            "Explico cosas interesantes, raras y poco conocidas sobre "
            "seguridad, inteligencia artificial y otras cosas del futuro."
        ),
        10,
        58,
    )
    rendered = [" ".join(word["text"] for word in group) for group in groups]
    for text in rendered:
        lowered = text.casefold()
        case.assertFalse(
            lowered.endswith("inteligencia"),
            f"'inteligencia artificial' was split across cards: {rendered}",
        )


def test_brief_cards_merge_into_a_same_scene_neighbor():
    words = [
        {"text": "Hey.", "scene_id": "hook", "start_s": 0.30, "end_s": 0.58},
        {"text": "Este", "scene_id": "hook", "start_s": 0.63, "end_s": 0.82},
        {"text": "video", "scene_id": "hook", "start_s": 0.82, "end_s": 1.10},
        {"text": "es", "scene_id": "hook", "start_s": 1.10, "end_s": 1.24},
        {"text": "parte", "scene_id": "hook", "start_s": 1.24, "end_s": 1.70},
    ]
    groups = captions.semantic_word_cards(words, 10, 58)
    case.assertEqual(len(groups), 1)
    duration = groups[0][-1]["end_s"] - groups[0][0]["start_s"]
    case.assertGreaterEqual(duration, captions.MIN_CARD_SECONDS)


def test_brief_cards_never_merge_across_scenes():
    words = [
        {"text": "Corto.", "scene_id": "uno", "start_s": 0.0, "end_s": 0.4},
        {"text": "Segunda", "scene_id": "dos", "start_s": 0.5, "end_s": 0.9},
        {"text": "escena", "scene_id": "dos", "start_s": 0.9, "end_s": 1.4},
        {"text": "completa.", "scene_id": "dos", "start_s": 1.4, "end_s": 2.1},
    ]
    groups = captions.semantic_word_cards(words, 10, 58)
    case.assertTrue(
        all(len({word["scene_id"] for word in group}) == 1 for group in groups)
    )


def test_dense_speech_keeps_brief_tail_readable_without_losing_words():
    words = [
        {
            "text": token,
            "scene_id": "access",
            "start_s": i * 0.31,
            "end_s": (i + 1) * 0.31,
        }
        for i, token in enumerate(
            [
                "de",
                "las",
                "empresas",
                "con",
                "acceso",
                "continuo",
                "comparable",
                "al",
                "de",
                "empleados.",
            ]
        )
    ]
    words += [
        {
            "text": token,
            "scene_id": "access",
            "start_s": 3.1 + i * 0.31,
            "end_s": 3.41 + i * 0.31,
        }
        for i, token in enumerate(
            [
                "Que",
                "revisen",
                "el",
                "entrenamiento",
                "y",
                "publiquen",
                "problemas",
                "aunque",
                "incomoden.",
            ]
        )
    ]
    groups = captions.semantic_word_cards(words, 7, 42)
    case.assertEqual([word for group in groups for word in group], words)
    for start, end in captions.display_windows(groups):
        case.assertGreaterEqual(end - start, 0.9 - 1e-6)


def test_display_windows_pad_brief_cards_without_overlap():
    groups = [
        [{"text": "¿Listos?", "scene_id": "a", "start_s": 0.0, "end_s": 0.4}],
        [{"text": "Empezamos.", "scene_id": "a", "start_s": 2.0, "end_s": 2.6}],
    ]
    windows = captions.display_windows(groups)
    case.assertAlmostEqual(windows[0][1] - windows[0][0], captions.MIN_CARD_SECONDS)
    case.assertLessEqual(windows[0][1], groups[1][0]["start_s"])
    crowded = [
        [{"text": "Sí.", "scene_id": "a", "start_s": 0.0, "end_s": 0.3}],
        [{"text": "Sigue.", "scene_id": "a", "start_s": 0.4, "end_s": 1.5}],
    ]
    crowded_windows = captions.display_windows(crowded)
    case.assertLessEqual(crowded_windows[0][1], 0.4)


def test_cards_carry_word_times_and_become_subtitles():
    cards = captions.build(timed_words("Una historia corta que termina bien."), 10, 58)
    assert all(w["start_s"] <= w["end_s"] for card in cards for w in card["words"])
    assert captions.srt(cards).startswith("1\n00:00:00,000 --> ")


EPISODE = {
    "slug": "test",
    "language": "es",
    "format": {"fps": 30},
    "scenes": [
        {"id": "hook", "duration_s": 2, "narration": "¿Qué pasaría ahora?"},
        {"id": "close", "duration_s": 2, "narration": "Sígueme para aprender."},
    ],
}


def test_normalize_spanish():
    case.assertEqual(normalize("¿Qué, pasaría?"), "quepasaria")
    case.assertEqual(normalize("auto-mejora"), "automejora")


def test_accent_case_and_minor_whisper_error_match():
    case.assertTrue(keys_match(normalize("CÓMPUTO"), normalize("coputo")))


def test_compound_drift_matches_without_internal_punctuation():
    pairs = align_sequences(["automejora"], ["automejora"])
    case.assertEqual(pairs, [(0, 0)])


def test_global_alignment_survives_inserted_fillers():
    pairs = align_sequences(
        ["que", "pasaria", "ahora"],
        ["que", "eh", "o", "sea", "pasaria", "ahora"],
    )
    case.assertEqual(pairs, [(0, 0), (1, 4), (2, 5)])


def test_transcript_timing_uses_approved_spelling():
    transcript = [
        TranscriptWord("que", 0.0, 0.3),
        TranscriptWord("pasaria", 0.3, 0.8),
        TranscriptWord("ahora", 0.8, 1.2),
        TranscriptWord("sigueme", 2.0, 2.5),
        TranscriptWord("para", 2.5, 2.8),
        TranscriptWord("aprender", 2.8, 3.4),
    ]
    timing = timing_from_transcript(
        episode=EPISODE,
        transcript=transcript,
        audio_duration_s=4.0,
        minimum_match=0.7,
    )
    case.assertEqual(
        [word["text"] for word in timing["words"]],
        ["¿Qué", "pasaría", "ahora?", "Sígueme", "para", "aprender."],
    )
    case.assertEqual(timing["scenes"][1]["start_s"], 2.0)


def test_inserted_filler_does_not_shift_next_scene_boundary():
    clean = [
        TranscriptWord("que", 0.0, 0.3),
        TranscriptWord("pasaria", 0.3, 0.8),
        TranscriptWord("ahora", 0.8, 1.2),
        TranscriptWord("sigueme", 2.0, 2.5),
        TranscriptWord("para", 2.5, 2.8),
        TranscriptWord("aprender", 2.8, 3.4),
    ]
    with_filler = [
        *clean[:3],
        TranscriptWord("eh", 1.5, 1.7),
        TranscriptWord("o", 1.7, 1.8),
        TranscriptWord("sea", 1.8, 1.95),
        *clean[3:],
    ]
    clean_timing = timing_from_transcript(
        episode=EPISODE,
        transcript=clean,
        audio_duration_s=4.0,
        minimum_match=0.7,
    )
    filler_timing = timing_from_transcript(
        episode=EPISODE,
        transcript=with_filler,
        audio_duration_s=4.0,
        minimum_match=0.7,
    )
    case.assertEqual(
        clean_timing["scenes"][1]["start_s"],
        filler_timing["scenes"][1]["start_s"],
    )


def test_dropped_word_stays_inside_its_scene():
    episode = {
        **EPISODE,
        "scenes": [
            {"id": "first", "duration_s": 2, "narration": "Cómputo seguro ahora"},
            {
                "id": "second",
                "duration_s": 2,
                "narration": "Control humano siempre",
            },
        ],
    }
    transcript = [
        TranscriptWord("coputo", 0.0, 0.4),
        TranscriptWord("ahora", 1.0, 1.3),
        TranscriptWord("control", 2.0, 2.4),
        TranscriptWord("humano", 2.4, 2.8),
        TranscriptWord("siempre", 2.8, 3.2),
    ]
    timing = timing_from_transcript(
        episode=episode,
        transcript=transcript,
        audio_duration_s=4.0,
        minimum_match=0.6,
    )
    missing = next(word for word in timing["words"] if word["text"] == "seguro")
    first = timing["scenes"][0]
    case.assertGreaterEqual(missing["start_s"], first["start_s"])
    case.assertLessEqual(missing["end_s"], first["end_s"])


def test_skipped_line_keeps_contiguous_monotonic_boundaries():
    episode = {
        **EPISODE,
        "scenes": [
            {"id": "one", "duration_s": 2, "narration": "uno dos"},
            {"id": "skipped", "duration_s": 2, "narration": "tres cuatro cinco"},
            {"id": "three", "duration_s": 2, "narration": "seis siete"},
        ],
    }
    transcript = [
        TranscriptWord("uno", 0.0, 0.3),
        TranscriptWord("dos", 0.3, 0.7),
        TranscriptWord("seis", 4.0, 4.3),
        TranscriptWord("siete", 4.3, 4.7),
    ]
    timing = timing_from_transcript(
        episode=episode,
        transcript=transcript,
        audio_duration_s=6.0,
        minimum_match=0.4,
    )
    scenes = timing["scenes"]
    case.assertEqual(scenes[0]["end_s"], scenes[1]["start_s"])
    case.assertEqual(scenes[1]["end_s"], scenes[2]["start_s"])
    case.assertGreater(scenes[1]["duration_s"], 0)
    skipped_words = [word for word in timing["words"] if word["scene_id"] == "skipped"]
    case.assertTrue(
        all(
            scenes[1]["start_s"]
            <= word["start_s"]
            < word["end_s"]
            <= scenes[1]["end_s"]
            for word in skipped_words
        )
    )


def test_empty_transcript_uses_length_proportional_splits():
    timing = timing_from_transcript(
        episode=EPISODE,
        transcript=[],
        audio_duration_s=4.0,
        minimum_match=0.7,
    )
    case.assertEqual(timing["match_ratio"], 0.0)
    case.assertEqual(timing["scenes"][0]["start_s"], 0.0)
    case.assertEqual(timing["scenes"][-1]["end_s"], 4.0)
    case.assertTrue(all(scene["duration_s"] > 0 for scene in timing["scenes"]))


def test_every_scene_and_word_has_at_least_one_frame():
    timing = timing_from_transcript(
        episode=EPISODE,
        transcript=[],
        audio_duration_s=4.0,
        minimum_match=0.7,
    )
    frame = 1 / EPISODE["format"]["fps"]
    case.assertTrue(all(scene["duration_s"] >= frame for scene in timing["scenes"]))
    case.assertTrue(
        all(word["end_s"] - word["start_s"] >= frame - 1e-6 for word in timing["words"])
    )


def test_alignment_gives_exact_times():
    script = "\n\n".join(scene["narration"] for scene in EPISODE["scenes"])
    n = len(script)
    alignment = {
        "characters": list(script),
        "character_start_times_seconds": [i * 0.1 for i in range(n)],
        "character_end_times_seconds": [(i + 1) * 0.1 for i in range(n)],
    }
    total = n * 0.1 + 0.45
    found = timing_from_alignment(
        EPISODE, alignment, leading_pad_s=0.1, audio_duration_s=total
    )
    assert found["scenes"][-1]["end_s"] == round(total, 6)
    assert found["words"][0]["start_s"] == pytest.approx(0.1)
    changed = {**EPISODE, "scenes": [{"id": "x", "narration": "Otra cosa"}]}
    with pytest.raises(ValueError, match="new take"):
        timing_from_alignment(
            changed, alignment, leading_pad_s=0.1, audio_duration_s=total
        )


def test_identical_streams_match_fully():
    script = words("la informacion cambia el tablero")
    case.assertEqual(match_ratio(script, list(script)), 1.0)


def test_subword_tokenization_still_matches():
    script = words("explico inteligencia artificial")
    heard = words("expl ico intel igen cia artificial")
    case.assertGreaterEqual(match_ratio(script, heard), 0.99)


def test_spoken_numbers_match_transcribed_digits():
    script = words("chantajeo el noventa y seis por ciento de los intentos")
    heard = words("chantajeó el 96 % de los intentos")
    case.assertGreaterEqual(match_ratio(script, heard), 0.99)


def test_decimal_spoken_as_words_matches_digits():
    script = words("seis punto cinco por ciento")
    heard = words("6 . 5 %")
    case.assertGreaterEqual(match_ratio(script, heard), 0.99)


def test_missing_sentence_is_still_penalized():
    script = words(
        "el modelo cancelo la alerta de emergencia y nadie pudo detenerlo "
        "porque no existia una linea roja definida"
    )
    heard = words("el modelo cancelo la alerta de emergencia")
    case.assertLess(match_ratio(script, heard), 0.6)


def test_replaced_content_is_penalized():
    script = words("claude opus cuatro chantajeo en el noventa y seis por ciento")
    heard = words("gemini flash colaboro en el doce por ciento")
    case.assertLess(match_ratio(script, heard), 0.75)


def test_wrong_number_is_penalized():
    script = words("chantajeo el noventa y seis por ciento")
    heard = words("chantajeó 12 %")
    case.assertLess(match_ratio(script, heard), 0.8)


def test_empty_transcript_scores_zero():
    case.assertEqual(match_ratio(words("una frase cualquiera"), []), 0.0)


def test_english_numbers_match_digits():
    script = words(
        "it copied twenty-three point five percent and one hundred and two files"
    )
    assert match_ratio(script, words("it copied 23.5% and 102 files"), "en") > 0.95


def test_once_is_a_word_in_english():
    assert match_ratio(words("only once"), words("only 11"), "en") < 0.9


def labels(text):
    return [label for label, _ in prose.find_tells(text)]


def test_spanish_tells_are_found():
    case.assertEqual(
        labels("Esto es fundamental. No es solo un modelo. Cabe destacar que mejora."),
        ["rating word", "definition by negation", "announced importance"],
    )


def test_quoted_words_are_someone_elses():
    case.assertEqual(
        prose.find_tells("Dijo: «Realmente creemos que podría pasar»."), []
    )


def test_plain_sentences_pass():
    case.assertEqual(
        prose.find_tells("Anthropic lanzó un modelo. OpenAI respondió."), []
    )


def test_english_tells_are_found():
    case.assertIn("definition by negation (en)", labels("It is not simply a tool."))


@pytest.fixture
def tenant(tmp_path, monkeypatch):
    monkeypatch.setenv("VIDEO_TENANTS", str(tmp_path / "tenants"))
    monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
    monkeypatch.delenv("ELEVENLABS_VOICE_ID", raising=False)
    folder = tmp_path / "tenants" / "acme"
    folder.mkdir(parents=True)
    (folder / "tenant.yaml").write_text(
        "name: Acmé\nbrand:\n  handle: '@acme'\n  voices: [mine]\n"
        "  text:\n    en:\n      cta: Follow for more.\n",
        encoding="utf-8",
    )
    return tenants.load("acme")


@pytest.fixture
def started(tenant):
    path = episode.create(tenant, "first", "First one", "paper", "en") / "episode.json"
    data = episode.read(path)
    data["scenes"][0]["narration"] = "Someone left a note."
    data["scenes"][1]["narration"] = "Nobody knows who wrote it."
    episode.write(path, data)
    return episode.Episode(tenant, "first")


def narrate(ep):
    """Fake take: silence with a tenth of a second per character."""
    text = voice._request(ep, "eleven_v2")["text"]
    n = len(text)
    voice.ffmpeg(
        *("-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", n * 0.1),
        ep.out / "creator-voice-take1.mp3",
    )
    alignment = {
        "characters": list(text),
        "character_start_times_seconds": [i * 0.1 for i in range(n)],
        "character_end_times_seconds": [(i + 1) * 0.1 for i in range(n)],
    }
    meta = {"alignment": alignment, "script": text, "voice_id": "mine"}
    episode.write(ep.out / "creator-voice-take1.alignment.json", meta)
    spoken = {"words": [{"text": w, "start": 0, "end": 0} for w in text.split()]}
    return lambda media, path, language: spoken


def test_new_episode_passes_once_written(tenant):
    episode.create(tenant, "empty", "Empty", "blueprint", "en")
    errors, _ = check.script(episode.Episode(tenant, "empty"))
    assert errors == ["hook: no narration", "idea: no narration"]


def test_claims_need_a_source(started):
    started.data["claims"] = [{"text": "It happened", "source_ids": ["S1"]}]
    assert "without a listed source" in check.script(started)[0][0]


def test_a_take_becomes_props(started, monkeypatch):
    monkeypatch.setattr(voice, "transcribe", narrate(started))
    voice.synthesize(started, 1)  # already there, so no key is needed
    voice.use_take(started, 1)
    voice.approved(started)
    found = render.props(started, "paper", {"props": {"motion": "slow"}})
    assert found["series"]["handle"] == "@acme"
    assert found["cta"] == "Follow for more."
    assert found["motion"] == "slow"
    assert [s["id"] for s in found["scenes"]] == ["hook", "idea", "closing"]
    square = render.props(started, "blueprint", {})
    assert square["duration"] == square["timeline"]["scenes"][-1]["ve"]
    assert square["timeline"]["scenes"][0]["caps"][0]["s"] == 0


def test_breaths_move_only_what_follows(started, monkeypatch):
    monkeypatch.setattr(voice, "transcribe", narrate(started))
    voice.use_take(started, 1)
    before = {w["text"]: w["start_s"] for w in episode.read(started.timing)["words"]}
    started.data["breaths"] = [{"after": "a note.", "seconds": 0.5}]
    voice.use_take(started, 1)
    after = {w["text"]: w["start_s"] for w in episode.read(started.timing)["words"]}
    assert after["left"] == pytest.approx(before["left"], abs=0.01)
    assert after["knows"] == pytest.approx(before["knows"] + 0.5, abs=0.01)


def test_another_voice_or_script_is_refused(started, monkeypatch):
    monkeypatch.setattr(voice, "transcribe", narrate(started))
    voice.use_take(started, 1)
    report = episode.read(started.out / "voice-qa.json")
    episode.write(started.out / "voice-qa.json", {**report, "voice_id": "other"})
    with pytest.raises(ValueError, match="doesn't allow"):
        voice.approved(started)
    started.data["scenes"][0]["narration"] = "Changed."
    with pytest.raises(ValueError, match="another script"):
        voice.synthesize(started, 1)


def test_a_new_take_needs_a_key(started):
    with pytest.raises(ValueError, match="ELEVENLABS_API_KEY"):
        voice.synthesize(started, 2)


def test_a_wrong_reading_fails(started, monkeypatch):
    narrate(started)
    heard = {"words": [{"text": "nothing", "start": 0, "end": 1}]}
    monkeypatch.setattr(voice, "transcribe", lambda *a, **k: heard)
    with pytest.raises(ValueError, match="needs 95%"):
        voice.use_take(started, 1)


def test_looks_reuse_art_and_unknown_ones_fail(started):
    started.data["looks"] = {"workshop": {"uses": "paper", "props": {"a": 1}}}
    assert started.look("workshop")[:2] == ("workshop", "paper")
    with pytest.raises(ValueError, match="Unknown look"):
        started.look("sepia")
    with pytest.raises(ValueError, match="no scenes"):
        started.art("cinema")


def test_public_folder_collects_assets_and_media(started):
    for path in (started.tenant.path / "assets/a.svg", started.out / "media/b.png"):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("x", encoding="utf-8")
    public = started.public()
    assert (public / "a.svg").is_file() and (public / "media/b.png").is_file()


def test_music_fits_the_video(tmp_path):
    scene = {"id": "a", "start_s": 0.0, "end_s": 3.0, "duration_s": 3.0, "words": []}
    found = {"duration": 3.0, "scenes": [scene]}
    for name, make in (("pad", score.pad), ("tonal", score.tonal)):
        path = tmp_path / f"{name}.wav"
        make(found, path, *(["paper"] if name == "tonal" else []))
        assert voice.probe(path)["duration"] == pytest.approx(3.0, abs=0.01)


def test_spoken_numbers_can_show_as_digits():
    spoken = [{"t": t, "s": i, "e": i + 1} for i, t in enumerate(["twenty", "three."])]
    assert render._digits(spoken, [["twenty three", "23"]]) == [
        {"t": "23.", "s": 0.0, "e": 2.0}
    ]


def test_quiet_point_finds_the_gap():
    t = np.arange(breaths.RATE) / breaths.RATE
    voice_like = np.sin(2 * np.pi * 200 * t) * ((t < 0.4) | (t > 0.6))
    assert breaths.quiet_point(voice_like, 0.2, 0.8) == pytest.approx(0.5, abs=0.02)


def test_short_command_lists_and_needs_a_tenant(started, monkeypatch, capsys):
    command = ["video-tools", "--tenant", "acme", "short", "list"]
    monkeypatch.setattr("sys.argv", command)
    with pytest.raises(SystemExit) as done:
        main.main()
    assert not done.value.code
    assert "First one" in capsys.readouterr().out
    monkeypatch.setattr("sys.argv", ["video-tools", "short", "list"])
    with pytest.raises(SystemExit) as refused:
        main.main()
    assert refused.value.code == 2
