"""Listening: Meta's Omnilingual ASR (Apache-2.0, 1,600+ languages).

https://github.com/facebookresearch/omnilingual-asr — the default listener. Its
weights are fetched by fairseq2 into FAIRSEQ2_CACHE_DIR the first time the
pipeline is built (fetch_models.py does that once, at setup).
"""

from __future__ import annotations

import mmap

import numpy as np

from ..text import strip_tags

# Codes from omnilingual_asr's lang_ids.py. "en" is set by OMNI_LANG_EN.
LANG_CODES = {"ha": "hau_Latn", "yo": "yor_Latn", "ig": "ibo_Latn"}


class OmnilingualASR:
    def __init__(self, model_card: str, device: str, en_code: str):
        import torch
        from fairseq2.data.tokenizers.hub import load_tokenizer
        from fairseq2.models.hub import load_model
        from omnilingual_asr.models.inference.pipeline import ASRInferencePipeline

        self._torch = torch
        dtype = torch.bfloat16 if device.startswith("cuda") else torch.float32
        # Read the checkpoint straight from disk instead of copying it into RAM
        # first: the 7B one (31 GB, float32) is bigger than the box's RAM
        # (23 GB). A shared mapping, because Linux refuses a private one larger
        # than RAM + swap. Loading only copies out of it (set_model_state's
        # copy_), so the file is never written; ./models must be writable,
        # which it is (fetch_models writes there).
        with torch.serialization.set_default_mmap_options(mmap.MAP_SHARED):
            model = load_model(model_card, device=torch.device(device), dtype=dtype, mmap=True)
        tokenizer = load_tokenizer(model_card)
        self._pipe = ASRInferencePipeline(model_card=None, model=model, tokenizer=tokenizer, device=device, dtype=dtype)
        self._codes = {**LANG_CODES, "en": en_code}
        self.name = f"omnilingual:{model_card}"

    def transcribe(self, samples: np.ndarray, rate: int, language: str, hints=()) -> str:
        # Omnilingual's decoder takes no text prompt, so `hints` are not used.
        with self._torch.inference_mode():
            out = self._pipe.transcribe(
                [{"waveform": samples, "sample_rate": rate}],
                lang=[self._codes[language]],
                batch_size=1,
            )
        return strip_tags(out[0]) if out else ""
