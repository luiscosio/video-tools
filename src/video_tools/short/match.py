"""Match an approved script against a transcript that tokenizes differently.

Whisper can split one spoken word across several tokens ("inteligencia"
-> "intel igen cia") and writes spoken numbers as digits ("noventa y seis por
ciento" -> "96 %"). Comparing those streams word-for-word under-scores any
number-dense episode even when the delivery is correct.

Both sides are therefore folded first: Spanish and English number words are composed into
the value they name ("noventa y seis" -> 96, "dos mil veinticinco" -> 2025,
"seis punto cinco" -> 6.5) and percent markers are dropped. The folded streams
are then matched in order, allowing a run of script words to correspond to a
run of transcript tokens so subword splits do not cost a match.
"""

from __future__ import annotations

import difflib
import re
import unicodedata

_UNITS: dict[str, int] = {
    "cero": 0,
    "uno": 1,
    "un": 1,
    "una": 1,
    "dos": 2,
    "tres": 3,
    "cuatro": 4,
    "cinco": 5,
    "seis": 6,
    "siete": 7,
    "ocho": 8,
    "nueve": 9,
    "diez": 10,
    "once": 11,
    "doce": 12,
    "trece": 13,
    "catorce": 14,
    "quince": 15,
    "dieciseis": 16,
    "diecisiete": 17,
    "dieciocho": 18,
    "diecinueve": 19,
    "veinte": 20,
    "veintiuno": 21,
    "veintidos": 22,
    "veintitres": 23,
    "veinticuatro": 24,
    "veinticinco": 25,
    "veintiseis": 26,
    "veintisiete": 27,
    "veintiocho": 28,
    "veintinueve": 29,
    "treinta": 30,
    "cuarenta": 40,
    "cincuenta": 50,
    "sesenta": 60,
    "setenta": 70,
    "ochenta": 80,
    "noventa": 90,
}
_SCALES: dict[str, int] = {"cien": 100, "ciento": 100, "mil": 1000}
_ENGLISH_UNITS: dict[str, int] = {
    word: value
    for value, word in enumerate(
        [
            "zero",
            "one",
            "two",
            "three",
            "four",
            "five",
            "six",
            "seven",
            "eight",
            "nine",
            "ten",
            "eleven",
            "twelve",
            "thirteen",
            "fourteen",
            "fifteen",
            "sixteen",
            "seventeen",
            "eighteen",
            "nineteen",
        ]
    )
} | {
    word: 10 * value
    for value, word in enumerate(
        ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"],
        2,
    )
}
# (units, scales, decimal words, the "and" inside numbers). Kept apart because
# "once" is eleven in one language and an ordinary word in the other.
_NUMBERS = {
    "es": (_UNITS, _SCALES, {"punto", "."}, "y"),
    "en": (_ENGLISH_UNITS, {"hundred": 100, "thousand": 1000}, {"point", "."}, "and"),
}
_PERCENT = {"%", "porciento", "percent"}


def _strip_accents(value: str) -> str:
    folded = unicodedata.normalize("NFD", value)
    return "".join(c for c in folded if unicodedata.category(c) != "Mn")


def _key(token: str) -> str:
    """Lowercase, accent-free, alphanumeric-only form of a token."""
    return re.sub(r"[^a-z0-9]+", "", _strip_accents(token).lower())


def _classify(token: str, language: str) -> tuple[str, object]:
    units, scales, decimal, glue = _NUMBERS.get(language, _NUMBERS["en"])
    raw = _strip_accents(token).lower().strip()
    key = _key(token)
    if raw in decimal or key in decimal:
        return ("decimal", None)
    if not key:
        return ("skip", None)
    if key in _PERCENT:
        return ("skip", None)
    if key == glue:
        return ("glue", None)
    if key in units:
        return ("unit", units[key])
    if key in scales:
        return ("scale", scales[key])
    if key.isdigit():
        return ("digits", int(key))
    return ("word", key)


def _compose(values: list[tuple[str, object]]) -> int:
    """Combine number words into the value they name."""
    total = 0
    current = 0
    for kind, value in values:
        assert isinstance(value, int)
        if kind == "scale":
            current = (current or 1) * value
            if value >= 1000:
                total += current
                current = 0
        else:
            current += value
    return total + current


def fold(tokens: list[str], language: str = "es") -> list[str]:
    """Normalize a token stream, composing spoken numbers into their value."""
    if language == "en":  # twenty-three
        tokens = [part for token in tokens for part in token.split("-")]
    # "23.5%" is a figure, a decimal point and another figure.
    tokens = [
        part
        for token in tokens
        for part in re.sub(r"(\d)\.(\d)", r"\1 . \2", token).split()
    ]
    classified = [_classify(token, language) for token in tokens]
    # "por ciento" is a percent marker, not the word "por" plus the scale 100.
    collapsed: list[tuple[str, object]] = []
    position = 0
    while position < len(classified):
        kind, value = classified[position]
        is_por = kind == "word" and value == "por"
        following = classified[position + 1] if position + 1 < len(classified) else None
        if (
            is_por
            and following is not None
            and following[0] == "scale"
            and following[1] == 100
        ):
            position += 2
            continue
        collapsed.append((kind, value))
        position += 1
    classified = collapsed

    result: list[str] = []
    index = 0
    while index < len(classified):
        kind, value = classified[index]
        if kind in {"skip", "glue"}:
            index += 1
            continue
        if kind == "word":
            result.append(str(value))
            index += 1
            continue
        if kind == "decimal":
            index += 1
            continue

        # A numeric run: consume number parts, allowing "y" or "and" between them.
        parts: list[tuple[str, object]] = []
        digit_run = kind == "digits"
        while index < len(classified):
            inner_kind, inner_value = classified[index]
            if inner_kind in {"unit", "scale", "digits"}:
                parts.append((inner_kind, inner_value))
                index += 1
            elif inner_kind == "glue" and parts:
                index += 1
            else:
                break
        # Two adjacent bare digit tokens are separate figures, not a sum.
        whole = (
            str(parts[0][1]) if digit_run and len(parts) == 1 else str(_compose(parts))
        )
        if digit_run and len(parts) > 1:
            whole = "".join(str(part[1]) for part in parts)

        # Optional decimal tail.
        if index < len(classified) and classified[index][0] == "decimal":
            look = index + 1
            tail: list[tuple[str, object]] = []
            while look < len(classified) and classified[look][0] in {
                "unit",
                "scale",
                "digits",
            }:
                tail.append(classified[look])
                look += 1
            if tail:
                fraction = (
                    "".join(str(part[1]) for part in tail)
                    if all(part[0] == "digits" for part in tail)
                    else str(_compose(tail))
                )
                whole = f"{whole}.{fraction}"
                index = look
        result.append(whole)
    return result


def match_ratio(
    script: list[str], transcript: list[str], language: str = "es"
) -> float:
    """Fraction of the approved script the transcript accounts for.

    Compared over the folded character stream rather than token by token:
    Whisper splits words across tokens, so token alignment punishes
    correct delivery. Characters are insertion- and deletion-aware, so
    dropped, added, or replaced content still costs proportionally.
    """
    left = "".join(fold(script, language))
    right = "".join(fold(transcript, language))
    if not left:
        return 0.0
    matcher = difflib.SequenceMatcher(None, left, right, autojunk=False)
    matched = sum(block.size for block in matcher.get_matching_blocks())
    return min(matched / len(left), 1.0)


def words(text: str) -> list[str]:
    return re.findall(r"\S+", text)
