"""Find where a pause fits in a finished take."""

from __future__ import annotations

import numpy as np

RATE = 44100


def quiet_point(mono, start: float, end: float) -> float:
    """Middle of the longest quiet run between two spoken characters."""
    hop = RATE // 200
    first, last = int(start * RATE), int(end * RATE)
    levels = [
        float(np.sqrt(np.mean(mono[i : i + hop] ** 2)))
        for i in range(first, max(first + 1, last - hop), hop)
    ]
    floor = min(levels) * 1.6 + 1e-4
    best = run = 0
    middle = int(np.argmin(levels))
    for i, level in enumerate([*levels, np.inf]):
        if level <= floor:
            run += 1
            continue
        if run > best:
            best, middle = run, i - run // 2 - 1
        run = 0
    return (first + middle * hop) / RATE


def plan(alignment: dict, breaths: list[dict], mono) -> list[tuple[float, float, int]]:
    """(time, seconds of silence, first character that moves) per pause."""
    text = "".join(alignment["characters"])
    starts = alignment["character_start_times_seconds"]
    ends = alignment["character_end_times_seconds"]
    cuts, cursor = [], 0
    for breath in breaths:
        at = text.find(breath["after"], cursor)
        if at < 0:
            raise ValueError(f"Pause phrase isn't in the script: {breath['after']!r}")
        last = cursor = at + len(breath["after"])
        following = next(i for i in range(last, len(text)) if text[i].isalnum())
        # Alignment can swallow the pause into its neighbours; look a bit wider.
        low = max(starts[last - 2], ends[last - 2] - 0.25)
        when = quiet_point(mono, low, starts[following] + 0.08)
        cuts.append((when, breath["seconds"], following))
    return cuts


def soften(piece, *, tail: bool = True):
    """Fade the 8 ms on each side of a pause so the join can't click."""
    n = RATE // 125
    ramp, piece = np.linspace(0, 1, n), piece.astype(float)
    piece[:n] *= ramp
    if tail:
        piece[-n:] *= ramp[::-1]
    return piece
