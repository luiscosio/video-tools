"""Flag phrasing that reads as AI-written in scripts, captions and descriptions.

Patterns follow Graphite's study of AI vs human writing
(graphite.io/five-percent/research/ai-tells, Sep 2026), translated to Spanish. They are warnings, not errors: a phrase can be right in
context, but each one deserves a second look.
"""

from __future__ import annotations

import re


def any_of(*parts: str) -> str:
    return "|".join(parts)


# (label, regex) pairs. Spanish first; English for notes and docs.
PATTERNS: list[tuple[str, str]] = [
    (
        "rating word",
        any_of(
            r"\b(fundamental(es)?|crucial(es)?|profund[oa]s?|significativ[oa]s?)\b",
            r"\b(increíblemente|realmente|verdaderamente|sumamente|enormemente|absolutamente)\b",
        ),
    ),
    (
        "definition by negation",
        any_of(
            r"\bno es (solo|sólo|simplemente|únicamente)\b",
            r"\bmás que simplemente\b",
            r"\ben lugar de simplemente\b",
            r"\bno se trata (solo|sólo) de\b",
        ),
    ),
    (
        "announced importance",
        any_of(
            r"\b(esto|eso|lo que) importa(n)? porque\b",
            r"\blo (más )?importante (aquí|es que)\b",
            r"\bcabe (destacar|señalar|mencionar)\b",
            r"\bes importante (destacar|señalar|entender)\b",
        ),
    ),
    (
        "stock transition",
        r"\b(asimismo|además,|en definitiva|en última instancia|de cara al futuro|por otro lado,|en resumen,)\b",
    ),
    (
        "marketing verb",
        r"\b(potenciar|impulsar|optimizar|desbloquear|revolucionar|transformador[ae]?s?)\b",
    ),
    ("no-tradeoff claim", r"\bsin (sacrificar|perder|renunciar a)\b"),
    ("superlative", r"\bel (único|más) [a-záéíóúñ]+ de todos\b|\bcada uno de los\b"),
    (
        "rating word (en)",
        r"\b(dependable|practical|meaningful|deliberate|profound|immense|incredibly|absolutely|remarkably|enormously)\b",
    ),
    (
        "definition by negation (en)",
        r"\bnot (simply|just|merely)\b|\brather than (merely|simply)\b|\bless like an? \w+ and more like\b",
    ),
    (
        "announced importance (en)",
        r"\bmatters (because|more than)\b|\bthe distinction matters\b",
    ),
    (
        "stock transition (en)",
        r"\b(furthermore|additionally|ultimately|looking ahead|what comes next)\b",
    ),
    ("marketing verb (en)", r"\b(streamline|unlock|elevate|amplify|leverage)\b"),
    ("no-tradeoff claim (en)", r"\bwithout (sacrificing|losing|requiring)\b"),
]
COMPILED = [(label, re.compile(rx, re.IGNORECASE)) for label, rx in PATTERNS]


QUOTED = re.compile(r"«[^»]*»|“[^”]*”|\"[^\"\n]*\"")


def find_tells(text: str) -> list[tuple[str, str]]:
    """Every (label, matched phrase) in the text, in reading order. Quoted
    passages are someone else's words and are skipped."""
    text = QUOTED.sub(" ", text)
    hits = []
    for label, rx in COMPILED:
        hits += [(m.start(), label, m.group(0)) for m in rx.finditer(text)]
    return [(label, phrase) for _, label, phrase in sorted(hits)]
