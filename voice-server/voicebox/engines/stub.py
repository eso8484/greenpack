"""Stand-in engines: no models, no GPU. For tests and for trying the plumbing.

Their output is plainly fake ("stub transcript …", a tone), so a stub server can
never be mistaken for a working one.
"""

from __future__ import annotations

import numpy as np


class StubASR:
    name = "stub"

    def __init__(self) -> None:
        self.calls: list[tuple[int, int, str]] = []
        self.hints: list[tuple[str, ...]] = []

    def transcribe(self, samples: np.ndarray, rate: int, language: str, hints=()) -> str:
        self.calls.append((len(samples), rate, language))
        self.hints.append(tuple(hints))
        return f"stub transcript ({language}, {len(samples) / rate:.1f} s)"


class StubMT:
    name = "stub"

    def translate(self, texts: list[str], source: str, target: str) -> list[str]:
        return [f"({source}→{target}) {text}" for text in texts]


class StubTTS:
    name = "stub"
    sample_rate = 24_000

    def synthesize(self, text: str, language: str) -> np.ndarray:
        words = max(1, len(text.split()))
        seconds = min(0.3 * words, 20.0)
        t = np.arange(int(seconds * self.sample_rate), dtype=np.float32) / self.sample_rate
        return (0.2 * np.sin(2 * np.pi * 220.0 * t)).astype(np.float32)
