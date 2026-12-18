"""Listening, second option: NaijaVox 2.0 (Apache-2.0), Whisper large-v3 tuned on
Nigerian English, Pidgin, Hausa, Yorùbá and Igbo.

https://huggingface.co/Axiveri/NaijaVox-2.0 — used exactly as its model card
shows: the language is forced with the decoder prompt
<|startoftranscript|> <|lang|> <|transcribe|> <|notimestamps|>. The prompt's
token ids are read from the model's own tokenizer.json, because the card warns
that the <|pcm|> and <|ig|> tokens don't always survive the usual loader.

The store's food names (special_words) go in front, as Whisper's "previous
text": <|startofprev|> garri, ororo, Indomie… <|startoftranscript|> … That is
how Whisper is told which spellings to expect; it biases, it doesn't force.
"""

from __future__ import annotations

import os

import numpy as np

from ..text import strip_tags

LANG_TOKENS = {"en": "<|en|>", "pcm": "<|pcm|>", "ha": "<|ha|>", "yo": "<|yo|>", "ig": "<|ig|>"}
PROMPT_TOKENS = ("<|startoftranscript|>", "<|transcribe|>", "<|notimestamps|>")
PREV_TOKEN = "<|startofprev|>"
# Whisper's decoder holds 448 positions; the hints may take this many of them.
# Measured on English shop phrases (eval/, 2026-12-18), word errors / food words
# heard: no hints 62% / 27%, 60 tokens 55% / 41%, 120 tokens 53% / 45%. All of
# the store's 60 names (180 tokens) broke it: 69% / 29%, and in Hausa, Yorùbá
# and Igbo it answered with nothing or with the hints themselves. Real Nigerian
# English was unharmed at 120 (2.9% word errors, 3.0% without). Putting the
# rarer words first did worse (57% / 41%), so the store's order is kept.
MAX_HINT_TOKENS = 120
DECODER_POSITIONS = 448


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
        for token in (*PROMPT_TOKENS, PREV_TOKEN, *LANG_TOKENS.values()):
            token_id = self._tokenizer.token_to_id(token)
            if token_id is None:
                raise RuntimeError(f"NaijaVox's tokenizer has no {token}")
            ids[token] = token_id
        start, transcribe, no_timestamps = (ids[t] for t in PROMPT_TOKENS)
        self._start = start
        self._prev = ids[PREV_TOKEN]
        langs = {**LANG_TOKENS, "en": LANG_TOKENS[en_as]}
        self._prompts = {lang: [start, ids[token], transcribe, no_timestamps] for lang, token in langs.items()}

    def _hint_ids(self, hints) -> list[int]:
        words = [w for w in hints if w]
        if not words:
            return []
        tokens = self._tokenizer.encode(" " + ", ".join(words) + ".", add_special_tokens=False).ids
        return [self._prev, *tokens[:MAX_HINT_TOKENS]]

    def transcribe(self, samples: np.ndarray, rate: int, language: str, hints=()) -> str:
        torch = self._torch
        features = self._features(samples, sampling_rate=rate, return_tensors="pt").input_features
        features = features.to(self._device, self._dtype)
        prompt = self._hint_ids(hints) + self._prompts[language]
        ids = torch.tensor([prompt], device=self._device)
        with torch.inference_mode():
            out = self._model.generate(
                input_features=features, decoder_input_ids=ids, max_new_tokens=DECODER_POSITIONS - len(prompt)
            )
        tokens = out[0].tolist()
        # generate() may hand back the hints with the transcript: keep what
        # follows <|startoftranscript|> (its tags are special and drop out).
        if self._start in tokens:
            tokens = tokens[tokens.index(self._start) :]
        text = self._tokenizer.decode(tokens, skip_special_tokens=True)
        return strip_tags(text)
