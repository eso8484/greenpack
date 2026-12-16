"""Listening, second option: NaijaVox 2.0 (Apache-2.0), Whisper large-v3 tuned on
Nigerian English, Pidgin, Hausa, Yorùbá and Igbo.

https://huggingface.co/Axiveri/NaijaVox-2.0 — used exactly as its model card
shows: the language is forced with the decoder prompt
<|startoftranscript|> <|lang|> <|transcribe|> <|notimestamps|>. The prompt's
token ids are read from the model's own tokenizer.json, because the card warns
that the <|pcm|> and <|ig|> tokens don't always survive the usual loader.
"""

from __future__ import annotations

import os

import numpy as np

from ..text import strip_tags

LANG_TOKENS = {"en": "<|en|>", "pcm": "<|pcm|>", "ha": "<|ha|>", "yo": "<|yo|>", "ig": "<|ig|>"}
PROMPT_TOKENS = ("<|startoftranscript|>", "<|transcribe|>", "<|notimestamps|>")


class NaijaVoxASR:
    name = "naijavox-2.0"

    def __init__(self, path: str, device: str, en_as: str = "en"):
        import torch
        from tokenizers import Tokenizer
        from transformers import WhisperFeatureExtractor, WhisperForConditionalGeneration

        self._torch = torch
        self._device = device
        self._dtype = torch.float16 if device.startswith("cuda") else torch.float32
        self._model = (
            WhisperForConditionalGeneration.from_pretrained(path, torch_dtype=self._dtype, use_safetensors=True)
            .to(device)
            .eval()
        )
        self._features = WhisperFeatureExtractor.from_pretrained(path)
        self._tokenizer = Tokenizer.from_file(os.path.join(path, "tokenizer.json"))
        ids = {}
        for token in (*PROMPT_TOKENS, *LANG_TOKENS.values()):
            token_id = self._tokenizer.token_to_id(token)
            if token_id is None:
                raise RuntimeError(f"NaijaVox's tokenizer has no {token}")
            ids[token] = token_id
        start, transcribe, no_timestamps = (ids[t] for t in PROMPT_TOKENS)
        langs = {**LANG_TOKENS, "en": LANG_TOKENS[en_as]}
        self._prompts = {lang: [start, ids[token], transcribe, no_timestamps] for lang, token in langs.items()}

    def transcribe(self, samples: np.ndarray, rate: int, language: str) -> str:
        torch = self._torch
        features = self._features(samples, sampling_rate=rate, return_tensors="pt").input_features
        features = features.to(self._device, self._dtype)
        prompt = torch.tensor([self._prompts[language]], device=self._device)
        with torch.inference_mode():
            # Whisper's decoder holds 448 positions; the prompt takes 4 of them.
            out = self._model.generate(input_features=features, decoder_input_ids=prompt, max_new_tokens=440)
        text = self._tokenizer.decode(out[0].tolist(), skip_special_tokens=True)
        return strip_tags(text)
