"""Listening: Meta's Omnilingual ASR (Apache-2.0, 1,600+ languages).

https://github.com/facebookresearch/omnilingual-asr — the default listener. Its
weights are fetched by fairseq2 into FAIRSEQ2_CACHE_DIR the first time the
pipeline is built (fetch_models.py does that once, at setup).
"""

from __future__ import annotations

import numpy as np

from ..text import strip_tags

# Codes from omnilingual_asr's lang_ids.py. "en" is set by OMNI_LANG_EN.
LANG_CODES = {"ha": "hau_Latn", "yo": "yor_Latn", "ig": "ibo_Latn"}


class OmnilingualASR:
    def __init__(self, model_card: str, device: str, en_code: str):
        import torch
        from omnilingual_asr.models.inference.pipeline import ASRInferencePipeline

        self._torch = torch
        dtype = torch.bfloat16 if device.startswith("cuda") else torch.float32
        self._pipe = ASRInferencePipeline(model_card=model_card, device=device, dtype=dtype)
        self._codes = {**LANG_CODES, "en": en_code}
        self.name = f"omnilingual:{model_card}"

    def transcribe(self, samples: np.ndarray, rate: int, language: str) -> str:
        with self._torch.inference_mode():
            out = self._pipe.transcribe(
                [{"waveform": samples, "sample_rate": rate}],
                lang=[self._codes[language]],
                batch_size=1,
            )
        return strip_tags(out[0]) if out else ""
