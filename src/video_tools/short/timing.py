"""When each word and scene happens, measured from the narration."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from itertools import pairwise


@dataclass
class TranscriptWord:
    text: str
    start_s: float
    end_s: float


@dataclass
class ScriptWord:
    text: str
    key: str
    scene_index: int


def normalize(value: str) -> str:
    folded = unicodedata.normalize("NFD", value)
    without_marks = "".join(
        character for character in folded if unicodedata.category(character) != "Mn"
    )
    return re.sub(r"[^a-z0-9]+", "", without_marks.lower())


def edit_distance(left: str, right: str) -> int:
    if left == right:
        return 0
    if not left:
        return len(right)
    if not right:
        return len(left)
    previous = list(range(len(right) + 1))
    for row, left_character in enumerate(left, start=1):
        current = [row]
        for column, right_character in enumerate(right, start=1):
            current.append(
                min(
                    current[-1] + 1,
                    previous[column] + 1,
                    previous[column - 1] + (left_character != right_character),
                )
            )
        previous = current
    return previous[-1]


def keys_match(left: str, right: str) -> bool:
    if left == right:
        return True
    shortest = min(len(left), len(right))
    return shortest >= 5 and edit_distance(left, right) <= 1


def script_words(scenes: list[dict]) -> list[ScriptWord]:
    result: list[ScriptWord] = []
    for scene_index, scene in enumerate(scenes):
        for match in re.finditer(r"\S+", scene["narration"]):
            key = normalize(match.group())
            if key:
                result.append(ScriptWord(match.group(), key, scene_index))
    return result


def align_sequences(script: list[str], transcript: list[str]) -> list[tuple[int, int]]:
    if not script or not transcript:
        return []
    match_score, mismatch_score, gap_score = 2, -1, -1
    rows, columns = len(script) + 1, len(transcript) + 1
    score = [[0] * columns for _ in range(rows)]
    source = [[0] * columns for _ in range(rows)]
    for row in range(1, rows):
        score[row][0] = row * gap_score
        source[row][0] = 1
    for column in range(1, columns):
        score[0][column] = column * gap_score
        source[0][column] = 2
    for row in range(1, rows):
        for column in range(1, columns):
            diagonal = score[row - 1][column - 1] + (
                match_score
                if keys_match(script[row - 1], transcript[column - 1])
                else mismatch_score
            )
            up = score[row - 1][column] + gap_score
            left = score[row][column - 1] + gap_score
            best, direction = diagonal, 0
            if up > best:
                best, direction = up, 1
            if left > best:
                best, direction = left, 2
            score[row][column] = best
            source[row][column] = direction

    pairs: list[tuple[int, int]] = []
    row, column = len(script), len(transcript)
    while row > 0 or column > 0:
        if row == 0:
            column -= 1
            continue
        if column == 0:
            row -= 1
            continue
        direction = source[row][column]
        if direction == 0:
            if keys_match(script[row - 1], transcript[column - 1]):
                pairs.append((row - 1, column - 1))
            row -= 1
            column -= 1
        elif direction == 1:
            row -= 1
        else:
            column -= 1
    return list(reversed(pairs))


def scene_boundaries(
    *,
    scenes: list[dict],
    written: list[ScriptWord],
    observed: list[dict],
    audio_duration_s: float,
    fps: int,
) -> list[float]:
    frame = 1.0 / max(fps, 1)
    minimum_scene_spans = [
        max(
            frame,
            frame * sum(1 for word in written if word.scene_index == scene_index),
        )
        for scene_index in range(len(scenes))
    ]
    if sum(minimum_scene_spans) > audio_duration_s + 1e-6:
        raise ValueError(
            "The narration is too short to give every approved word at least one frame."
        )

    counts = [
        max(1, sum(1 for word in written if word.scene_index == scene_index))
        for scene_index in range(len(scenes))
    ]
    starts: list[float | None] = [None] * len(scenes)
    starts[0] = 0.0
    for index, slot in enumerate(observed):
        if index > 0 and slot["matches"]:
            starts[index] = min(max(float(slot["start_s"]), 0.0), audio_duration_s)

    anchors = [index for index, value in enumerate(starts) if value is not None]
    for anchor_position, anchor in enumerate(anchors):
        next_anchor = (
            anchors[anchor_position + 1]
            if anchor_position + 1 < len(anchors)
            else len(scenes)
        )
        interval_end = (
            float(starts[next_anchor])
            if next_anchor < len(scenes)
            else audio_duration_s
        )
        interval_start = float(starts[anchor])
        weights = counts[anchor:next_anchor]
        total_weight = sum(weights)
        cursor = interval_start
        for index in range(anchor + 1, next_anchor):
            cursor += (interval_end - interval_start) * counts[index - 1] / total_weight
            starts[index] = cursor

    resolved = [float(value or 0.0) for value in starts]
    boundaries = [*resolved, audio_duration_s]
    for index in range(1, len(boundaries)):
        minimum = boundaries[index - 1] + minimum_scene_spans[index - 1]
        boundaries[index] = max(boundaries[index], minimum)
    boundaries[-1] = audio_duration_s
    for index in range(len(boundaries) - 2, -1, -1):
        maximum = boundaries[index + 1] - minimum_scene_spans[index]
        boundaries[index] = min(boundaries[index], maximum)
    boundaries[0] = 0.0
    return boundaries


def enforce_word_frames(
    *,
    words: list[dict],
    scenes: list[dict],
    fps: int,
) -> None:
    frame = 1.0 / max(fps, 1)
    by_scene: dict[str, list[dict]] = {}
    for word in words:
        by_scene.setdefault(str(word["scene_id"]), []).append(word)
    for scene in scenes:
        scene_words = by_scene.get(str(scene["id"]), [])
        start_bound = float(scene["start_s"])
        end_bound = float(scene["end_s"])
        if len(scene_words) * frame > end_bound - start_bound + 1e-6:
            raise ValueError(
                f"Scene {scene['id']!r} is too short to display every caption word "
                "for at least one frame."
            )
        cursor = start_bound
        for position, word in enumerate(scene_words):
            remaining = len(scene_words) - position - 1
            latest_end = end_bound - remaining * frame
            start_s = min(max(float(word["start_s"]), cursor), latest_end - frame)
            end_s = min(max(float(word["end_s"]), start_s + frame), latest_end)
            word["start_s"] = round(start_s, 6)
            word["end_s"] = round(end_s, 6)
            cursor = end_s


def timing_from_transcript(
    *,
    episode: dict,
    transcript: list[TranscriptWord],
    audio_duration_s: float,
    minimum_match: float,
) -> dict:
    scenes = episode["scenes"]
    written = script_words(scenes)
    pairs = align_sequences(
        [word.key for word in written],
        [normalize(word.text) for word in transcript],
    )
    match_ratio = len(pairs) / max(len(written), 1)
    if transcript and match_ratio < minimum_match:
        raise ValueError(
            f"Only {match_ratio:.1%} of the approved script aligned to the recording; "
            "check that the recording follows the script."
        )

    word_times: list[dict | None] = [None] * len(written)
    observed = [
        {"start_s": float("inf"), "end_s": float("-inf"), "matches": 0} for _ in scenes
    ]
    for script_index, transcript_index in pairs:
        heard = transcript[transcript_index]
        word_times[script_index] = {
            "start_s": heard.start_s,
            "end_s": heard.end_s,
            "matched": True,
        }
        slot = observed[written[script_index].scene_index]
        slot["start_s"] = min(slot["start_s"], heard.start_s)
        slot["end_s"] = max(slot["end_s"], heard.end_s)
        slot["matches"] += 1

    fps = int(episode.get("format", {}).get("fps", 30) or 30)
    frame = 1.0 / max(fps, 1)
    boundaries = scene_boundaries(
        scenes=scenes,
        written=written,
        observed=observed,
        audio_duration_s=audio_duration_s,
        fps=fps,
    )

    scene_timings: list[dict] = []
    for index, scene in enumerate(scenes):
        start_s = boundaries[index]
        end_s = boundaries[index + 1]
        scene_word_count = sum(1 for word in written if word.scene_index == index)
        scene_timings.append(
            {
                "id": scene["id"],
                "start_s": round(start_s, 6),
                "end_s": round(end_s, 6),
                "duration_s": round(end_s - start_s, 6),
                "matched_words": int(observed[index]["matches"]),
                "script_words": scene_word_count,
                "matched": bool(observed[index]["matches"]),
            }
        )

    for index, word in enumerate(written):
        if word_times[index] is not None:
            continue
        scene_index = word.scene_index
        scene = scene_timings[scene_index]
        previous = index - 1
        while previous >= 0 and written[previous].scene_index == scene_index:
            if word_times[previous] is not None:
                break
            previous -= 1
        following = index + 1
        while (
            following < len(written) and written[following].scene_index == scene_index
        ):
            if word_times[following] is not None:
                break
            following += 1
        previous_in_scene = (
            previous >= 0
            and written[previous].scene_index == scene_index
            and word_times[previous] is not None
        )
        following_in_scene = (
            following < len(written)
            and written[following].scene_index == scene_index
            and word_times[following] is not None
        )
        start_bound = (
            float(word_times[previous]["end_s"])
            if previous_in_scene
            else float(scene["start_s"])
        )
        end_bound = (
            float(word_times[following]["start_s"])
            if following_in_scene
            else float(scene["end_s"])
        )
        slots = following - previous - 1
        slot = max(0.0, end_bound - start_bound) / max(slots, 1)
        offset = index - previous - 1
        start_s = start_bound + slot * offset
        word_times[index] = {
            "start_s": start_s,
            "end_s": start_s + slot,
            "matched": False,
        }

    for scene_index, scene in enumerate(scene_timings):
        indices = [
            index
            for index, word in enumerate(written)
            if word.scene_index == scene_index
        ]
        cursor = float(scene["start_s"])
        scene_end = float(scene["end_s"])
        for position, word_index in enumerate(indices):
            remaining = len(indices) - position - 1
            latest_end = scene_end - remaining * frame
            timing = word_times[word_index]
            assert timing is not None
            preferred_start = float(timing["start_s"])
            preferred_end = float(timing["end_s"])
            start_s = min(max(preferred_start, cursor), latest_end - frame)
            end_s = min(max(preferred_end, start_s + frame), latest_end)
            timing["start_s"] = start_s
            timing["end_s"] = end_s
            cursor = end_s

    words_output = [
        {
            "text": word.text,
            "start_s": round(float(timing["start_s"]), 6),
            "end_s": round(float(timing["end_s"]), 6),
            "scene_id": scenes[word.scene_index]["id"],
            "matched": bool(timing["matched"]),
        }
        for word, timing in zip(written, word_times)
        if timing is not None
    ]
    enforce_word_frames(words=words_output, scenes=scene_timings, fps=fps)
    return {
        "source": "transcript",
        "match_ratio": round(match_ratio, 6),
        "scenes": scene_timings,
        "words": words_output,
        "transcript": [
            {
                "text": word.text,
                "start_s": round(word.start_s, 6),
                "end_s": round(word.end_s, 6),
            }
            for word in transcript
        ],
    }


def timing_from_alignment(
    episode: dict, alignment: dict, *, leading_pad_s: float, audio_duration_s: float
) -> dict:
    """Exact word times from the character alignment ElevenLabs returns."""
    aligned_text = "".join(alignment["characters"])
    starts = alignment["character_start_times_seconds"]
    ends = alignment["character_end_times_seconds"]

    scene_timings: list[dict] = []
    words_output: list[dict] = []
    raw_cursor = 0
    scene_ranges: list[tuple[float, float, int]] = []
    for scene in episode["scenes"]:
        scene_id = scene["id"]
        narration = scene["narration"]
        narration_start = aligned_text.find(narration, raw_cursor)
        if narration_start < 0:
            raise ValueError(
                f"Scene {scene_id!r} changed after this voice was made. Make a new take."
            )
        narration_end = narration_start + len(narration)
        raw_cursor = narration_end
        scene_ranges.append(
            (
                float(starts[narration_start]) + leading_pad_s,
                float(ends[narration_end - 1]) + leading_pad_s,
                narration_start,
            )
        )

    boundaries = [0.0]
    for previous, current in pairwise(scene_ranges):
        boundaries.append((previous[1] + current[0]) / 2)
    boundaries.append(float(audio_duration_s))

    for scene_index, scene in enumerate(episode["scenes"]):
        scene_id = scene["id"]
        narration = scene["narration"]
        narration_start = scene_ranges[scene_index][2]
        scene_start = boundaries[scene_index]
        scene_end = boundaries[scene_index + 1]
        for match in re.finditer(r"\S+", narration):
            first_character = narration_start + match.start()
            last_character = narration_start + match.end() - 1
            start_s = float(starts[first_character]) + leading_pad_s
            end_s = float(ends[last_character]) + leading_pad_s
            words_output.append(
                {
                    "text": match.group(),
                    "start_s": round(min(max(start_s, scene_start), scene_end), 6),
                    "end_s": round(
                        min(max(end_s, start_s, scene_start), scene_end),
                        6,
                    ),
                    "scene_id": scene_id,
                    "matched": True,
                }
            )
        word_count = len(re.findall(r"\S+", narration))
        scene_timings.append(
            {
                "id": scene_id,
                "start_s": round(scene_start, 6),
                "end_s": round(scene_end, 6),
                "duration_s": round(scene_end - scene_start, 6),
                "matched_words": word_count,
                "script_words": word_count,
                "matched": True,
            }
        )
    fps = int(episode.get("format", {}).get("fps", 30) or 30)
    enforce_word_frames(words=words_output, scenes=scene_timings, fps=fps)
    return {
        "source": "elevenlabs-alignment",
        "match_ratio": 1.0,
        "scenes": scene_timings,
        "words": words_output,
    }
