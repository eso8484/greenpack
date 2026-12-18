"""The three jobs (listen, translate, speak) and the models that do them.

Each engine is a plain class with one method. The model engines import torch and
friends inside their constructors, so the stub engines (and the tests) run on a
machine with no GPU and none of those libraries.
"""

from __future__ import annotations

import logging
import os
import time
from dataclasses import dataclass
from typing import Protocol, Sequence

import numpy as np

from ..config import Settings

log = logging.getLogger("voicebox")

# Where fetch_models.py puts things, under MODELS_DIR.
MADLAD_DIR = "hf/madlad400-3b-mt"
NAIJAVOX_DIR = "hf/naijavox-2.0"
YARNGPT_DIR = "hf/yarngpt2"
WAVTOKENIZER_DIR = "wavtokenizer"
SPEAKERS_DIR = "yarngpt-speakers"


class ASR(Protocol):
    name: str

    # `hints`: words the shop expects to hear (food names, brands), from the
    # store's special_words. An engine that can't use them ignores them.
    def transcribe(self, samples: np.ndarray, rate: int, language: str, hints: Sequence[str] = ()) -> str: ...


class MT(Protocol):
    name: str

    def translate(self, texts: list[str], source: str, target: str) -> list[str]: ...


class TTS(Protocol):
    name: str
    sample_rate: int

    def synthesize(self, text: str, language: str) -> np.ndarray: ...


@dataclass
class Engines:
    asr: ASR
    mt: MT
    tts: TTS
    device: str


def pick_device(setting: str) -> str:
    if setting != "auto":
        return setting
    import torch

    return "cuda" if torch.cuda.is_available() else "cpu"


def _path(settings: Settings, sub: str) -> str:
    path = os.path.join(settings.models_dir, sub)
    if not os.path.isdir(path):
        raise RuntimeError(f"{path} is missing. Run: docker compose run --rm voice python -m voicebox.fetch_models")
    return path


class RoutedASR:
    """Each language to its own listener (ASR_ENGINE_EN=naijavox, …)."""

    def __init__(self, by_language: dict[str, ASR]):
        self._by_language = by_language
        self.name = ", ".join(f"{lang}={asr.name}" for lang, asr in by_language.items())

    def transcribe(self, samples: np.ndarray, rate: int, language: str, hints: Sequence[str] = ()) -> str:
        return self._by_language[language].transcribe(samples, rate, language, hints)


def load_listeners(settings: Settings, device: str) -> ASR:
    routes = settings.asr_by_language
    loaded = {engine: load_asr(settings, engine, device) for engine in dict.fromkeys(routes.values())}
    if len(loaded) == 1:
        return next(iter(loaded.values()))
    return RoutedASR({lang: loaded[engine] for lang, engine in routes.items()})


def load_engines(settings: Settings) -> Engines:
    engines_used = (*settings.asr_by_language.values(), settings.mt_engine, settings.tts_engine)
    needs_torch = any(engine != "stub" for engine in engines_used)
    device = pick_device(settings.device) if needs_torch else "none"
    if needs_torch and device == "cpu":
        log.warning("No GPU found: the models will run on the CPU, far too slowly for shoppers.")

    started = time.monotonic()
    asr = load_listeners(settings, device)
    mt = load_mt(settings, device)
    tts = load_tts(settings, device)
    log.info("engines ready in %.0f s on %s: asr=%s mt=%s tts=%s", time.monotonic() - started, device, asr.name, mt.name, tts.name)
    return Engines(asr=asr, mt=mt, tts=tts, device=device)


def load_asr(settings: Settings, engine: str, device: str) -> ASR:
    if engine == "stub":
        from .stub import StubASR

        return StubASR()
    if engine == "omnilingual":
        from .omnilingual import OmnilingualASR

        return OmnilingualASR(settings.omni_model, device, settings.omni_lang_en)
    from .naijavox import NaijaVoxASR

    return NaijaVoxASR(_path(settings, NAIJAVOX_DIR), device, settings.naijavox_lang_en)


def load_mt(settings: Settings, device: str) -> MT:
    if settings.mt_engine == "stub":
        from .stub import StubMT

        return StubMT()
    from .madlad import MadladMT

    return MadladMT(_path(settings, MADLAD_DIR), device, glossary=settings.mt_glossary, beams=settings.mt_beams)


def load_tts(settings: Settings, device: str) -> TTS:
    if settings.tts_engine == "stub":
        from .stub import StubTTS

        return StubTTS()
    from .yarngpt import YarnTTS

    return YarnTTS(
        model_dir=_path(settings, YARNGPT_DIR),
        wavtokenizer_dir=_path(settings, WAVTOKENIZER_DIR),
        speakers_dir=_path(settings, SPEAKERS_DIR),
        device=device,
        voices=dict(settings.voices),
        batch=settings.tts_batch,
        cuda_graphs=settings.tts_cuda_graphs,
    )
