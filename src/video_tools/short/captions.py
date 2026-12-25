"""Short caption cards that break where a reader would."""

from __future__ import annotations

import re

TERMINAL_PUNCTUATION = re.compile(r"[.!?…][”\"']?$")


CLAUSE_PUNCTUATION = re.compile(r"[,;:][”\"']?$")


WEAK_ENDINGS = {
    "a",
    "al",
    "con",
    "de",
    "del",
    "el",
    "en",
    "la",
    "las",
    "los",
    "o",
    "para",
    "por",
    "que",
    "sin",
    "su",
    "sus",
    "un",
    "una",
    "y",
}


BREAK_BEFORE = {
    "aunque",
    "cuando",
    "entonces",
    "fuera",
    "hasta",
    "mientras",
    "pero",
    "porque",
    "puede",
    "pueden",
    "podría",
    "podrían",
    "sería",
    "si",
}


# Terms and names that never split across two cards. A tenant or an episode can
# add its own with `keep_together`.
NO_BREAK_PAIRS = {("ciencia", "ficción"), ("inteligencia", "artificial")}


# Cards shorter than this flash too quickly to read; they merge with a
# neighboring card in the same scene when the combined card stays legible.
MIN_CARD_SECONDS = 0.9


def stamp(seconds: float) -> str:
    milliseconds = max(0, round(seconds * 1000))
    hours, remainder = divmod(milliseconds, 3_600_000)
    minutes, remainder = divmod(remainder, 60_000)
    secs, millis = divmod(remainder, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"


def _word_text(word: dict) -> str:
    return str(word["text"])


def _normalized_token(word: dict) -> str:
    return re.sub(r"^[¿¡(\"']+|[,;:.!?…\)\"']+$", "", _word_text(word)).casefold()


def _fits(
    group: list[dict], candidate: dict, max_words: int, max_characters: int
) -> bool:
    combined = [*group, candidate]
    return (
        len(combined) <= max_words
        and len(" ".join(_word_text(word) for word in combined)) <= max_characters
    )


def _protected_pair(left: dict, right: dict) -> bool:
    return (_normalized_token(left), _normalized_token(right)) in NO_BREAK_PAIRS


def _group_fits(group: list[dict], max_words: int, max_characters: int) -> bool:
    return (
        len(group) <= max_words
        and len(" ".join(_word_text(word) for word in group)) <= max_characters
    )


def _preferred_split(group: list[dict]) -> int | None:
    """Return a semantic split index, keeping weak connector words off card endings."""
    for index in range(len(group) - 1, 2, -1):
        previous = group[index - 1]
        current = group[index]
        if _protected_pair(previous, current):
            continue
        if CLAUSE_PUNCTUATION.search(_word_text(previous)):
            return index
        if _normalized_token(current) in BREAK_BEFORE:
            return index
    return None


def semantic_word_cards(
    words: list[dict],
    max_words: int,
    max_characters: int = 58,
) -> list[list[dict]]:
    """Group timed words into short clauses instead of arbitrary word-count slices."""
    result: list[list[dict]] = []
    current: list[dict] = []
    current_scene = None

    def flush() -> None:
        nonlocal current
        if current:
            result.append(current)
            current = []

    for word in words:
        scene_id = word.get("scene_id")
        if current and scene_id != current_scene:
            flush()
        current_scene = scene_id

        if current and not _fits(current, word, max_words, max_characters):
            split_at = _preferred_split(current)
            if split_at is not None:
                result.append(current[:split_at])
                current = current[split_at:]
            if current and not _fits(current, word, max_words, max_characters):
                carried: list[dict] = []
                if len(current) > 1 and _protected_pair(current[-1], word):
                    carried.append(current.pop())
                flush()
                current.extend(carried)

        current.append(word)
        token = _word_text(word)
        if (
            TERMINAL_PUNCTUATION.search(token)
            or CLAUSE_PUNCTUATION.search(token)
            and len(current) >= 3
        ):
            flush()

    flush()

    # A max-length split can leave a connector alone at the end. Move it forward
    # when doing so remains inside both card limits.
    for index in range(len(result) - 1):
        left = result[index]
        right = result[index + 1]
        while (
            len(left) > 3
            and _normalized_token(left[-1]) in WEAK_ENDINGS
            and not _protected_pair(left[-2], left[-1])
            and _fits(right, left[-1], max_words, max_characters)
        ):
            right.insert(0, left.pop())
    _merge_brief_cards(result, max_words, max_characters)
    return result


def _timed(group: list[dict]) -> bool:
    return all("start_s" in word and "end_s" in word for word in group)


def _merge_brief_cards(
    result: list[list[dict]],
    max_words: int,
    max_characters: int,
) -> None:
    """Fold cards that flash by too quickly into a same-scene neighbor.

    A merged card may exceed the word maximum by two and the character
    maximum by twelve: reading load matters less than a caption that
    disappears before it can be read at all.
    """
    merge_words = max_words + 2
    merge_characters = max_characters + 12
    index = 0
    while index < len(result):
        group = result[index]
        if len(result) < 2 or not _timed(group):
            index += 1
            continue
        duration = float(group[-1]["end_s"]) - float(group[0]["start_s"])
        if duration >= MIN_CARD_SECONDS:
            index += 1
            continue
        scene = group[0].get("scene_id")
        follower = result[index + 1] if index + 1 < len(result) else None
        if (
            follower is not None
            and follower[0].get("scene_id") == scene
            and _group_fits(group + follower, merge_words, merge_characters)
        ):
            result[index + 1] = group + follower
            del result[index]
            continue
        leader = result[index - 1] if index > 0 else None
        if (
            leader is not None
            and leader[-1].get("scene_id") == scene
            and _group_fits(leader + group, merge_words, merge_characters)
        ):
            leader.extend(group)
            del result[index]
            continue
        # When neither whole neighbor fits, move its last word into the brief
        # card. Preserve the actual word times, names, and a readable leader.
        while (
            leader is not None
            and len(leader) > 1
            and leader[-1].get("scene_id") == scene
            and float(group[-1]["end_s"]) - float(group[0]["start_s"])
            < MIN_CARD_SECONDS
            and not _protected_pair(leader[-2], leader[-1])
            and float(leader[-2]["end_s"]) - float(leader[0]["start_s"])
            >= MIN_CARD_SECONDS
            and _group_fits([leader[-1], *group], merge_words, merge_characters)
        ):
            group.insert(0, leader.pop())
        index += 1


def display_windows(groups: list[list[dict]]) -> list[tuple[float, float]]:
    """Card display times: word timing padded to a minimum readable duration.

    A card that could not merge still lingers up to MIN_CARD_SECONDS, clamped
    so it never overlaps the next card.
    """
    windows: list[tuple[float, float]] = []
    for index, group in enumerate(groups):
        start = float(group[0]["start_s"])
        end = max(start, float(group[-1]["end_s"]))
        padded = max(end, start + MIN_CARD_SECONDS)
        if index + 1 < len(groups):
            next_start = float(groups[index + 1][0]["start_s"])
            padded = min(padded, max(end, next_start - 0.04))
        windows.append((start, padded))
    return windows


def keep_together(phrases: list[str]) -> None:
    for phrase in phrases:
        left, right = phrase.casefold().split()
        NO_BREAK_PAIRS.add((left, right))


def build(words: list[dict], max_words: int, max_characters: int) -> list[dict]:
    """Caption cards with the time each one is on screen."""
    groups = semantic_word_cards(words, max_words, max_characters)
    return [
        {
            "start_s": start,
            "end_s": end,
            "scene_id": group[0].get("scene_id"),
            "words": [
                {
                    "text": _word_text(w),
                    "start_s": float(w["start_s"]),
                    "end_s": float(w["end_s"]),
                }
                for w in group
            ],
        }
        for group, (start, end) in zip(groups, display_windows(groups), strict=True)
    ]


def srt(cards: list[dict]) -> str:
    return "\n".join(
        f"{i}\n{stamp(c['start_s'])} --> {stamp(c['end_s'])}\n"
        + " ".join(w["text"] for w in c["words"])
        + "\n"
        for i, c in enumerate(cards, 1)
    )
