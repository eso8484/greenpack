"""Translating: Google's MADLAD-400 3B (Apache-2.0, 400+ languages).

https://huggingface.co/google/madlad400-3b-mt — a T5 model told the target
language by a "<2xx>" prefix ("<2en> Ina son shinkafa"). It finds the source
language itself. Sentences are translated together, one batch per request.

Into English, the food words it gets wrong are put into English first
(glossary.py): it read "shinkafa" (rice) as "oats".
"""

from __future__ import annotations

from ..glossary import from_english_words, to_english_words
from ..text import split_sentences, strip_tags


class MadladMT:
    name = "madlad400-3b-mt"

    def __init__(self, path: str, device: str, glossary: bool = True, beams: int = 1):
        import torch
        from transformers import AutoTokenizer, T5ForConditionalGeneration

        self._torch = torch
        self._device = device
        self._glossary = glossary
        self._beams = max(1, beams)
        if device.startswith("cuda") and torch.cuda.is_bf16_supported():
            dtype = torch.bfloat16
        else:
            dtype = torch.float32
        self._tokenizer = AutoTokenizer.from_pretrained(path)
        self._model = (
            T5ForConditionalGeneration.from_pretrained(path, torch_dtype=dtype, use_safetensors=True)
            .to(device)
            .eval()
        )

    def translate(self, texts: list[str], source: str, target: str) -> list[str]:
        # Each text is cut into sentences, all of them go through in one batch,
        # and each text is put back together from its own sentences.
        pieces: list[str] = []
        owners: list[int] = []
        for i, text in enumerate(texts):
            if self._glossary and target == "en":
                text = to_english_words(text, source)
            elif self._glossary and source == "en":
                text = from_english_words(text, target)
            for sentence in split_sentences(text, max_chars=400):
                pieces.append(f"<2{target}> {sentence}")
                owners.append(i)
        if not pieces:
            return ["" for _ in texts]

        torch = self._torch
        batch = self._tokenizer(pieces, return_tensors="pt", padding=True, truncation=True, max_length=256)
        batch = batch.to(self._device)
        longest = int(batch["input_ids"].shape[1])
        # Beams only into English: out of English, beam search left a Yorùbá
        # reply mostly untranslated (it found copying the English likelier).
        # no_repeat_ngram_size: a Yorùbá reply once came back as one word 22
        # times over, which would have been read aloud; 4 stops it and changed
        # nothing else we measured.
        beams = self._beams if target == "en" else 1
        with torch.inference_mode():
            out = self._model.generate(
                **batch,
                max_new_tokens=min(512, 2 * longest + 16),
                num_beams=beams,
                no_repeat_ngram_size=4,
                do_sample=False,
            )
        decoded = self._tokenizer.batch_decode(out, skip_special_tokens=True)

        joined: list[list[str]] = [[] for _ in texts]
        for owner, sentence in zip(owners, decoded):
            sentence = strip_tags(sentence)
            if sentence:
                joined[owner].append(sentence)
        return [" ".join(parts) for parts in joined]
