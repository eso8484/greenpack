"""Settings, read once from the environment.

The server refuses to start without a long random key (VOICE_API_KEY): it sits
on the open internet, and a GPU answering anyone's audio is a bill and a
privacy problem. setup.sh makes the key.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Mapping

# The store's four voice languages. Pidgin is spoken into "en".
LANGUAGES = ("en", "ha", "yo", "ig")

MIN_KEY_LENGTH = 32

ASR_ENGINES = ("omnilingual", "naijavox", "stub")
MT_ENGINES = ("madlad", "stub")
TTS_ENGINES = ("yarngpt", "stub")

# YarnGPT2's speakers. The model card lists the local voices from most to least
# stable; these defaults are the first of each.
DEFAULT_VOICES = {"en": "idera", "ha": "hausa_female1", "yo": "yoruba_female2", "ig": "igbo_female2"}


class ConfigError(Exception):
    pass


@dataclass(frozen=True)
class Settings:
    api_key: str
    # The default listener; asr_by_language says which one each language uses
    # (ASR_ENGINE_EN … ASR_ENGINE_IG override it, like TTS_VOICE_*).
    asr_engine: str = "omnilingual"
    asr_overrides: Mapping[str, str] = field(default_factory=dict)
    mt_engine: str = "madlad"
    tts_engine: str = "yarngpt"
    models_dir: str = "/models"
    device: str = "auto"
    # Omnilingual ASR: the model card, and which language code "en" means.
    # eng_Latn writes English spelling; pcm_Latn writes Pidgin as Pidgin.
    omni_model: str = "omniASR_LLM_1B_v2"
    omni_lang_en: str = "eng_Latn"
    # NaijaVox: which language token "en" means (<|en|> or <|pcm|>).
    naijavox_lang_en: str = "en"
    voices: Mapping[str, str] = field(default_factory=lambda: dict(DEFAULT_VOICES))
    # Sentences spoken together. 1 is the default: batching made YarnGPT2 cut
    # Yoruba sentences short, and with CUDA graphs one at a time is faster anyway.
    tts_batch: int = 1
    # Replay YarnGPT2's decoding step as one CUDA graph over a fixed-size cache
    # (GraphDecoder in engines/yarngpt.py). Speaking was CPU-bound: ~5x faster
    # on an A6000 with an old Xeon. TTS_CUDA_GRAPHS=off falls back to generate().
    tts_cuda_graphs: bool = True
    # Put known food words into English before MADLAD translates Hausa,
    # Yorùbá or Igbo to English (voicebox/glossary.py). MT_GLOSSARY=off skips it.
    mt_glossary: bool = True
    # Beam search for MADLAD: 1 = greedy. Beams kept more shop words in the
    # English (Hausa 75% → 85% with the glossary) for little extra time.
    mt_beams: int = 4
    # How long a request waits for the GPU before answering 429 (busy).
    busy_wait_seconds: float = 10.0
    max_audio_seconds: float = 32.0
    min_audio_seconds: float = 0.5
    silent_peak: float = 0.01
    max_upload_bytes: int = 4 * 1024 * 1024
    max_json_bytes: int = 64 * 1024
    max_translate_chars: int = 2000
    max_speech_chars: int = 1500

    @property
    def asr_by_language(self) -> dict[str, str]:
        return {lang: self.asr_overrides.get(lang, self.asr_engine) for lang in LANGUAGES}


def _choice(env: Mapping[str, str], name: str, default: str, allowed: tuple[str, ...]) -> str:
    value = (env.get(name) or default).strip().lower()
    if value not in allowed:
        raise ConfigError(f"{name} must be one of {', '.join(allowed)} (got {value!r})")
    return value


def _number(env: Mapping[str, str], name: str, default: float, low: float, high: float) -> float:
    raw = (env.get(name) or "").strip()
    if not raw:
        return default
    try:
        value = float(raw)
    except ValueError as err:
        raise ConfigError(f"{name} must be a number (got {raw!r})") from err
    if not low <= value <= high:
        raise ConfigError(f"{name} must be between {low:g} and {high:g} (got {value:g})")
    return value


def load_settings(env: Mapping[str, str] | None = None, *, require_key: bool = True) -> Settings:
    """`require_key=False` is for the setup tools, which never serve requests."""
    env = os.environ if env is None else env

    key = (env.get("VOICE_API_KEY") or "").strip()
    if require_key and len(key) < MIN_KEY_LENGTH:
        raise ConfigError(
            f"VOICE_API_KEY must be at least {MIN_KEY_LENGTH} characters. "
            "Run setup.sh, or make one with: openssl rand -hex 32"
        )

    asr_overrides = {}
    for lang in LANGUAGES:
        if (env.get(f"ASR_ENGINE_{lang.upper()}") or "").strip():
            asr_overrides[lang] = _choice(env, f"ASR_ENGINE_{lang.upper()}", "", ASR_ENGINES)

    voices = dict(DEFAULT_VOICES)
    for lang in LANGUAGES:
        name = (env.get(f"TTS_VOICE_{lang.upper()}") or "").strip().lower()
        if name:
            voices[lang] = name

    device = (env.get("VOICE_DEVICE") or "auto").strip().lower()
    if device not in ("auto", "cpu") and not device.startswith("cuda"):
        raise ConfigError(f"VOICE_DEVICE must be auto, cpu or cuda[:N] (got {device!r})")

    naijavox_en = (env.get("NAIJAVOX_LANG_EN") or "en").strip().lower()
    if naijavox_en not in ("en", "pcm"):
        raise ConfigError(f"NAIJAVOX_LANG_EN must be en or pcm (got {naijavox_en!r})")

    return Settings(
        api_key=key,
        asr_engine=_choice(env, "ASR_ENGINE", "omnilingual", ASR_ENGINES),
        asr_overrides=asr_overrides,
        mt_engine=_choice(env, "MT_ENGINE", "madlad", MT_ENGINES),
        tts_engine=_choice(env, "TTS_ENGINE", "yarngpt", TTS_ENGINES),
        models_dir=(env.get("MODELS_DIR") or "/models").strip(),
        device=device,
        omni_model=(env.get("OMNI_MODEL") or "omniASR_LLM_1B_v2").strip(),
        omni_lang_en=(env.get("OMNI_LANG_EN") or "eng_Latn").strip(),
        naijavox_lang_en=naijavox_en,
        voices=voices,
        tts_batch=int(_number(env, "TTS_BATCH", 1, 1, 32)),
        tts_cuda_graphs=(env.get("TTS_CUDA_GRAPHS") or "on").strip().lower() not in ("0", "off", "false", "no"),
        mt_glossary=(env.get("MT_GLOSSARY") or "on").strip().lower() not in ("0", "off", "false", "no"),
        mt_beams=int(_number(env, "MT_BEAMS", 4, 1, 8)),
        busy_wait_seconds=_number(env, "BUSY_WAIT_SECONDS", 10.0, 0.0, 120.0),
        max_audio_seconds=_number(env, "MAX_AUDIO_SECONDS", 32.0, 1.0, 40.0),
    )
