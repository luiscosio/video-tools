"""Original music and effects, synthesized and cut to the measured words.

An episode with its own `score.py` defines `effects(props, rng)` and
`music(props, length)` from the sounds here. Others get `tonal` or `pad`.
"""

import json
import math
import re
import wave

import numpy as np

RATE = 48000


def noise_band(rng, n, low, high):
    spectrum = np.fft.rfft(rng.normal(0, 1, n))
    hz = np.fft.rfftfreq(n, 1 / RATE)
    spectrum[(hz < low) | (hz > high)] = 0
    out = np.fft.irfft(spectrum, n)
    return out / (np.abs(out).max() + 1e-9)


def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def sweep(t, start, end, rate):
    hz = end + (start - end) * np.exp(-t * rate)
    return np.sin(2 * np.pi * np.cumsum(hz) / RATE)


def impact(rng, size=1.0):
    t = clock(1.1)
    boom = sweep(t, 150, 38, 16) * np.exp(-t * 4.2)
    return size * (
        0.75 * boom + 0.3 * noise_band(rng, len(t), 90, 2600) * np.exp(-t * 26)
    )


def stamp(rng, size=1.0):
    t = clock(0.32)
    body = sweep(t, 260, 85, 40) * np.exp(-t * 20)
    return size * (
        0.55 * body + 0.4 * noise_band(rng, len(t), 500, 5200) * np.exp(-t * 60)
    )


def whoosh(rng, seconds=0.42, size=1.0):
    t = clock(seconds)
    shape = np.sin(np.pi * (t / seconds) ** 1.7) ** 2
    return size * 0.32 * noise_band(rng, len(t), 350, 5200) * shape


def riser(rng, seconds, size=1.0):
    t = clock(seconds)
    k = t / seconds
    tone = np.sin(2 * np.pi * np.cumsum(110 * 2 ** (k * 2)) / RATE)
    return size * k**2.2 * (0.16 * tone + 0.2 * noise_band(rng, len(t), 900, 7000))


def ping(hz, size=1.0, decay=11, seconds=0.5):
    t = clock(seconds)
    tone = np.sin(2 * np.pi * hz * t) + 0.35 * np.sin(2 * np.pi * hz * 2.01 * t)
    return size * 0.16 * tone * np.exp(-t * decay)


def alarm(size=1.0):
    t = clock(1.0)
    gate = np.sin(2 * np.pi * 4 * t) > 0
    gate = np.convolve(gate, np.ones(480) / 480, mode="same")
    return size * 0.07 * np.sin(2 * np.pi * 740 * t) * gate * np.exp(-t * 1.6)


def patter(rng, seconds, per_second, size=1.0):
    out = np.zeros(int(seconds * RATE) + RATE // 4)
    for _ in range(int(seconds * per_second)):
        t = clock(0.045)
        tick = np.sin(2 * np.pi * rng.uniform(240, 620) * t) * np.exp(-t * 110)
        at = int(rng.uniform(0, seconds) * RATE)
        out[at : at + len(tick)] += tick * rng.uniform(0.3, 1)
    return size * 0.07 * out


def cue_finder(props):
    scenes = {s["id"]: s for s in props["scenes"]}

    def cue(scene, word, nth=0):
        hits = [
            w["start_s"]
            for w in scenes[scene]["words"]
            if re.sub(r"[^\w]", "", w["text"]).casefold() == word.casefold()
        ]
        return hits[nth]

    return cue, {k: v["start_s"] for k, v in scenes.items()}


def voice_envelope(path, length):
    with wave.open(str(path)) as f:
        raw = np.frombuffer(f.readframes(f.getnframes()), dtype="<i2")
        mono = raw.reshape(-1, f.getnchannels()).mean(axis=1) / 32768
    mono = np.pad(mono, (0, max(0, length - len(mono))))[:length]
    window = int(0.12 * RATE)
    total = np.cumsum(np.pad(mono**2, (window, 0)))
    return np.sqrt(np.maximum(0, (total[window:] - total[:-window]) / window))


def write_wav(path, signal, rate=48000):
    with wave.open(str(path), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes((np.clip(signal, -0.95, 0.95) * 32767).astype("<i2").tobytes())


def compose(props, voice, output, *, effects, music):
    rng = np.random.default_rng(700)
    length = int(np.ceil(props["duration"] * RATE))
    env = np.clip(voice_envelope(voice, length) / 0.12, 0, 1)
    left = 1.4 * music(props, length) * (1 - 0.5 * env)
    right = left.copy()
    fx = effects(props, rng)
    for i, (at, _, sound) in enumerate(fx):
        first = max(0, int(at * RATE))
        n = min(len(sound), length - first)
        duck = 1 - 0.35 * env[first : first + n]
        pan = 0.12 * (-1) ** i
        left[first : first + n] += 0.36 * (1 - pan) * sound[:n] * duck
        right[first : first + n] += 0.36 * (1 + pan) * sound[:n] * duck
    stereo = np.clip(np.stack([left, right], axis=1), -0.95, 0.95)
    with wave.open(str(output), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes((stereo * 32767).astype("<i2").tobytes())
    events = [
        {"time_s": round(at, 3), "effect": name}
        for at, name, _ in sorted(fx, key=lambda e: e[0])
    ]
    output.with_suffix(".json").write_text(
        json.dumps({"source": "original procedural score", "events": events}, indent=2)
        + "\n"
    )


def tonal(props, output, look):
    """A restrained original tonal bed and short sounds attached to semantic cues."""
    rate = RATE
    length = math.ceil(props["duration"] * rate)
    clock = np.arange(length) / rate
    signal = np.zeros(length, dtype=np.float64)
    # Open fifths with a slow envelope. No suspense risers or trailer drums.
    for hz, gain in [(130.8128, 0.0019), (195.9977, 0.0013), (261.6256, 0.0008)]:
        signal += (
            gain * np.sin(2 * np.pi * hz * clock) * (0.8 + 0.2 * np.sin(clock * 0.3))
        )
    signal *= np.minimum(1, clock / 2) * np.minimum(
        1, (props["duration"] - clock) / 1.8
    )
    events = []
    for i, s in enumerate(props["scenes"]):
        if i == 0:
            continue
        phrase = s.get("cue") or ""
        start = s["start_s"]
        if phrase:
            parts = phrase.casefold().split()
            for j in range(len(s["words"])):
                got = [
                    re.sub(r"[^\w]", "", w["text"]).casefold()
                    for w in s["words"][j : j + len(parts)]
                ]
                if got == parts:
                    start = s["words"][j]["start_s"]
                    break
        # Quiet wood-like click, followed by a brief tonal confirmation.
        n = int(0.16 * rate)
        local = np.arange(n) / rate
        hz = props.get("clickHz", 415)
        cue = 0.012 * np.sin(2 * np.pi * hz * local) * np.exp(-local * 38)
        cue += 0.004 * np.sin(2 * np.pi * hz * 2.71 * local) * np.exp(-local * 75)
        offset = int(start * rate)
        count = min(n, length - offset)
        signal[offset : offset + count] += cue[:count]
        events.append({"scene": s["id"], "cue": phrase, "time_s": start})
    if look in {"paper", "desk"}:
        # Deterministic paper slips and stamp landings follow the same measured
        # words as the collage. These are original effects, with no speech.
        rng = np.random.default_rng(706)
        for scene in props["scenes"]:
            for phrase in scene.get("sfx_cues", []):
                matches = [
                    w
                    for w in scene["words"]
                    if re.sub(r"[^\w]", "", w["text"]).casefold() == phrase.casefold()
                ]
                if not matches:
                    continue
                start = matches[0]["start_s"]
                n = int(0.19 * rate)
                local = np.arange(n) / rate
                noise = rng.normal(0, 1, n)
                noise = np.convolve(noise, np.ones(5) / 5, mode="same")
                slip = (
                    0.018
                    * noise
                    * np.sin(np.pi * np.arange(n) / n) ** 2
                    * np.exp(-local * 9)
                )
                offset = int(start * rate)
                count = min(n, length - offset)
                signal[offset : offset + count] += slip[:count]
                events.append(
                    {
                        "scene": scene["id"],
                        "cue": phrase,
                        "time_s": start,
                        "effect": "original paper slip",
                    }
                )
    stereo = np.stack([signal, signal * 0.97], axis=1)
    write_wav(output, stereo)
    output.with_suffix(".json").write_text(
        json.dumps({"source": "original procedural score", "events": events}, indent=2)
        + "\n"
    )


def pad(props, output):
    """A slow four-chord bed for square explainers. It ducks under the voice."""
    seconds = props["duration"]
    t = np.arange(int(seconds * RATE)) / RATE
    chords = [
        [110.0, 164.81, 220.0, 261.63, 329.63],
        [87.31, 130.81, 220.0, 261.63, 349.23],
        [130.81, 196.0, 261.63, 329.63, 392.0],
        [98.0, 146.83, 196.0, 246.94, 293.66],
    ]
    bar = 9.0
    out = np.zeros((len(t), 2))
    for k in range(int(seconds / bar) + 2):
        env = np.clip(1 - np.abs((t - (k + 0.5) * bar) / bar), 0, 1) ** 1.5
        if not env.any():
            continue
        for j, hz in enumerate(chords[k % 4]):
            for side, detune in enumerate((0.9985, 1.0015)):
                w = 2 * np.pi * hz * detune * t
                tone = np.sin(w + j) + 0.25 * np.sin(2 * w + 2 * j)
                slow = 2 * np.pi * (0.07 + 0.02 * j) * t + side
                gain = (0.9 if j < 2 else 0.6) * (0.8 + 0.2 * np.sin(slow))
                out[:, side] += env * tone * gain
    fade = np.clip(np.minimum(t / 2.0, (seconds - t) / 3.0), 0, 1)[:, None]
    write_wav(output, out / np.abs(out).max() * 0.5 * fade)
