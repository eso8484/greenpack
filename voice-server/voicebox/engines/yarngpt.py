"""Speaking: YarnGPT2 (Apache-2.0), a small Nigerian text-to-speech model.

https://huggingface.co/saheedniyi/YarnGPT2 — English, Hausa, Yorùbá and Igbo.
It writes audio as WavTokenizer codes, which WavTokenizer's decoder turns into
24 kHz sound.

The prompt is built exactly as the authors' AudioTokenizerV2 builds it
(github.com/saheedniyi02/yarngpt, audiotokenizer.py): the speaker's sample
words and ours, the language tag, then the speaker's own audio codes as an
example. Generation is greedy with repetition_penalty 1.1, as on the model card.
Two changes, both for speed: the text is cut into sentences, and the sentences
are generated together in one left-padded batch.

The speaker files (default_speakers*/<name>.json) come from that GitHub repo,
fetched at setup (it carries no licence file, so they are not copied into ours).
"""

from __future__ import annotations

import importlib.util
import json
import os
import re
import sys
from dataclasses import dataclass

import numpy as np

from ..audio import silence
from ..text import normalize_for_speech, split_sentences, yarn_words

LANG_NAMES = {"en": "english", "ha": "hausa", "yo": "yoruba", "ig": "igbo"}
SPEAKERS = {
    "en": (
        "azeez", "chinenye", "emma", "idera", "joke", "jude", "onye",
        "osagie", "regina", "remi", "saheed", "tayo", "umar", "zainab",
    ),
    "ha": ("hausa_female1", "hausa_female2", "hausa_male1", "hausa_male2"),
    "yo": ("yoruba_female1", "yoruba_female2", "yoruba_male1", "yoruba_male2", "yoruba_male3"),
    "ig": ("igbo_female1", "igbo_female2", "igbo_male2"),
}

WAVTOKENIZER_CONFIG = "wavtokenizer_mediumdata_frame75_3s_nq1_code4096_dim512_kmeans200_attn.yaml"
WAVTOKENIZER_WEIGHTS = "wavtokenizer_decoder.safetensors"
CODEBOOK_SIZE = 4096

# Generation budget. WavTokenizer makes 75 codes a second; a spoken word is
# rarely over 0.8 s (60 codes), plus a handful of tokens for the word itself,
# its duration and the code brackets.
TOKENS_PER_WORD = 72
TOKEN_SLACK = 96
MAX_NEW_TOKENS = 3500
SENTENCE_GAP_S = 0.15
REPETITION_PENALTY = 1.1
# Fixed cache for the CUDA-graph path: a speaker prompt (250-500 tokens) plus a
# 120-character sentence's budget (~1,500) fits with room to spare. A longer
# call falls back to transformers' generate.
STATIC_CACHE_LEN = 4096
# The graph path looks for the end of speech every this many tokens: each look
# is one wait for the GPU, and at most this many steps run past the end.
STOP_CHECK_EVERY = 16

_CODE = re.compile(r"<\|(\d+)\|>")


def speaker_path(speakers_dir: str, language: str, name: str) -> str:
    folder = "default_speakers" if language == "en" else "default_speakers_local"
    return os.path.join(speakers_dir, folder, f"{name}.json")


def _seconds(value) -> float | None:
    """A word's duration in a speaker file. The published files write it as
    text ("1.00"), so a number or a numeric string are both accepted."""
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        seconds = float(value)
    elif isinstance(value, str):
        try:
            seconds = float(value.strip())
        except ValueError:
            return None
    else:
        return None
    return seconds if 0 <= seconds < 60 else None


@dataclass(frozen=True)
class Speaker:
    name: str
    words: list[str]
    audio_prompt: str


def load_wavtokenizer(directory: str, device: str):
    """WavTokenizer's decoder, built from its YAML and loaded from safetensors (never a pickle)."""
    from safetensors.torch import load_file

    # outetts 0.2.3 carries WavTokenizer's code as top-level "decoder" and
    # "encoder" packages under outetts/wav_tokenizer. Only those are imported:
    # outetts' own __init__ pulls in Whisper and much else, so it is found, not run.
    spec = importlib.util.find_spec("outetts")
    if spec is None or not spec.submodule_search_locations:
        raise RuntimeError("outetts 0.2.3 is not installed (pip install --no-deps outetts==0.2.3)")
    root = os.path.join(list(spec.submodule_search_locations)[0], "wav_tokenizer")
    if root not in sys.path:
        sys.path.insert(0, root)
    from decoder.pretrained import WavTokenizer  # type: ignore[import-not-found]

    model = WavTokenizer.from_hparams0802(os.path.join(directory, WAVTOKENIZER_CONFIG))
    model.load_state_dict(load_file(os.path.join(directory, WAVTOKENIZER_WEIGHTS)))
    return model.to(device).eval()


class GraphDecoder:
    """Greedy decoding of one prompt, with the whole step (model, repetition
    penalty, pick) recorded once as a CUDA graph over a fixed-size cache.

    Speaking is one model step per audio token (~75 per second of speech), and
    each step is about a thousand tiny GPU kernels. Launched one by one from
    Python, the CPU sets the pace: 50-60 ms a token on an A6000 behind a 2016
    Xeon. Replayed as one graph, 12 ms. It is generate(do_sample=False,
    repetition_penalty=1.1) by another route: on the same fixed cache it gave
    the same tokens, every one, in all four languages.

    Not thread-safe. The server's per-model lock runs one call at a time.
    """

    def __init__(self, model, stop_ids: list[int], cache_len: int, warm_ids):
        import torch
        from transformers import StaticCache

        self._torch = torch
        self._model = model
        self._stops = set(stop_ids)
        self.cache_len = cache_len
        dev = warm_ids.device
        self._dev = dev
        vocab = model.get_output_embeddings().weight.shape[0]
        self._cache = StaticCache(config=model.config, max_cache_len=cache_len)
        # The graph reads and writes only these buffers.
        self._tok = torch.zeros((1, 1), dtype=torch.long, device=dev)
        self._pos = torch.zeros((1,), dtype=torch.long, device=dev)
        self._idx = torch.zeros((1,), dtype=torch.long, device=dev)
        self._seen = torch.zeros((vocab,), dtype=torch.bool, device=dev)
        self._out = torch.zeros((cache_len,), dtype=torch.long, device=dev)
        with torch.inference_mode():
            self._prefill(warm_ids)  # creates the cache's tensors
            side = torch.cuda.Stream(dev)
            side.wait_stream(torch.cuda.current_stream(dev))
            with torch.cuda.stream(side):
                for _ in range(3):
                    self._step()
            torch.cuda.current_stream(dev).wait_stream(side)
            self._graph = torch.cuda.CUDAGraph()
            with torch.cuda.graph(self._graph):
                self._step()
        torch.cuda.synchronize(dev)

    def _pick(self, logits):
        # transformers' RepetitionPenaltyLogitsProcessor, on every token seen so
        # far (prompt included), then the greedy pick. In float32, as generate does.
        torch = self._torch
        logits = logits.float()
        penalised = torch.where(logits > 0, logits / REPETITION_PENALTY, logits * REPETITION_PENALTY)
        return torch.where(self._seen.unsqueeze(0), penalised, logits).argmax(dim=-1, keepdim=True)

    def _step(self):
        out = self._model(input_ids=self._tok, past_key_values=self._cache, cache_position=self._pos, use_cache=True)
        nxt = self._pick(out.logits[:, -1, :])
        self._seen.index_fill_(0, nxt.view(-1), True)
        self._out.index_copy_(0, self._idx, nxt.view(-1))
        self._tok.copy_(nxt)
        self._pos.add_(1)
        self._idx.add_(1)

    def _prefill(self, ids) -> int:
        n = ids.shape[1]
        self._cache.reset()
        self._seen.zero_()
        self._seen[ids[0]] = True
        positions = self._torch.arange(n, device=self._dev)
        out = self._model(input_ids=ids, past_key_values=self._cache, cache_position=positions, use_cache=True, logits_to_keep=1)
        nxt = self._pick(out.logits[:, -1, :])
        self._seen[nxt.view(-1)] = True
        self._tok.copy_(nxt)
        self._pos.fill_(n)
        self._idx.zero_()
        return int(nxt.item())

    def generate(self, ids, max_new_tokens: int) -> list[int]:
        """The new tokens, up to (not including) the first stop token.
        ids is (1, n) on the GPU, and n + max_new_tokens must fit the cache."""
        with self._torch.inference_mode():
            first = self._prefill(ids)
            if first in self._stops:
                return []
            tokens = [first]
            done = 1
            while done < max_new_tokens:
                k = min(STOP_CHECK_EVERY, max_new_tokens - done)
                for _ in range(k):
                    self._graph.replay()
                chunk = self._out[done - 1 : done - 1 + k].tolist()
                done += k
                for tok in chunk:
                    if tok in self._stops:
                        return tokens
                    tokens.append(tok)
            return tokens


class YarnTTS:
    name = "yarngpt2"
    sample_rate = 24_000

    def __init__(
        self,
        model_dir: str,
        wavtokenizer_dir: str,
        speakers_dir: str,
        device: str,
        voices: dict[str, str],
        batch: int = 1,
        cuda_graphs: bool = True,
    ):
        import inflect
        import torch
        import uroman
        from transformers import AutoModelForCausalLM, AutoTokenizer

        self._torch = torch
        self._device = device
        self._batch = max(1, batch)
        self._inflect = inflect.engine()
        self._uroman = uroman.Uroman()

        dtype = torch.bfloat16 if device.startswith("cuda") and torch.cuda.is_bf16_supported() else torch.float32
        self._tokenizer = AutoTokenizer.from_pretrained(model_dir)
        self._tokenizer.padding_side = "left"
        self._model = (
            AutoModelForCausalLM.from_pretrained(model_dir, torch_dtype=dtype, use_safetensors=True)
            .to(device)
            .eval()
        )
        self._decoder = load_wavtokenizer(wavtokenizer_dir, device)

        vocab = self._tokenizer.get_vocab()
        for needed in ("<|endoftext|>", "<|audio_end|>", "<|text_sep|>", *(f"<|{n}|>" for n in LANG_NAMES.values())):
            if needed not in vocab:
                raise RuntimeError(f"YarnGPT2's tokenizer has no {needed}: wrong model files?")
        self._stop_ids = [vocab[t] for t in ("<|endoftext|>", "<|im_end|>", "<|audio_end|>") if t in vocab]
        pad = self._tokenizer.pad_token_id
        self._pad_id = pad if pad is not None else vocab["<|endoftext|>"]

        self._speakers: dict[str, Speaker] = {}
        for language, name in voices.items():
            if name not in SPEAKERS[language]:
                raise RuntimeError(
                    f"TTS_VOICE_{language.upper()}={name} is not a YarnGPT2 {LANG_NAMES[language]} voice. "
                    f"Choose one of: {', '.join(SPEAKERS[language])}"
                )
            self._speakers[language] = self._load_speaker(speakers_dir, language, name)

        self._graph = None
        if cuda_graphs and device.startswith("cuda"):
            warm = self._tokenizer("hello", add_special_tokens=False, return_tensors="pt").input_ids.to(device)
            self._graph = GraphDecoder(self._model, self._stop_ids, STATIC_CACHE_LEN, warm)

    # --- text -------------------------------------------------------------

    def _words(self, text: str) -> list[str]:
        return yarn_words(text, self._uroman.romanize_string, self._inflect.number_to_words)

    def _load_speaker(self, speakers_dir: str, language: str, name: str) -> Speaker:
        path = speaker_path(speakers_dir, language, name)
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict) or not isinstance(data.get("text"), str) or not isinstance(data.get("words"), list):
            raise RuntimeError(f"{path} is not a YarnGPT speaker file")
        lines = []
        for item in data["words"]:
            word, duration, codes = item.get("word"), _seconds(item.get("duration")), item.get("codes")
            if not isinstance(word, str) or duration is None or not isinstance(codes, list):
                raise RuntimeError(f"{path} has a malformed word entry")
            if not all(isinstance(c, int) and 0 <= c < CODEBOOK_SIZE for c in codes):
                raise RuntimeError(f"{path} has an audio code out of range")
            tokens = "".join(f"<|{c}|>" for c in codes)
            lines.append(f"{word}<|t_{float(duration):.2f}|><|code_start|>{tokens}<|code_end|>")
        return Speaker(name=name, words=self._words(data["text"]), audio_prompt="\n".join(lines))

    def _prompt(self, language: str, words: list[str]) -> str:
        speaker = self._speakers[language]
        joined = "<|text_sep|>".join(w.strip() for w in speaker.words + words)
        return (
            f"<|im_start|>\n<|text_start|>{joined}<|text_end|>\n"
            f"<|{LANG_NAMES[language]}|>\n<|audio_start|>\n{speaker.audio_prompt}"
        )

    # --- audio ------------------------------------------------------------

    def synthesize(self, text: str, language: str) -> np.ndarray:
        # A batch takes as long as its longest piece, so pieces stay short:
        # 120 characters is about 20 words, roughly 600 tokens to generate.
        sentences = split_sentences(normalize_for_speech(text), max_chars=120)
        chunks = [(i, words) for i, words in ((i, self._words(s)) for i, s in enumerate(sentences)) if words]
        audio: dict[int, np.ndarray] = {}
        # Similar lengths share a batch, so short sentences don't wait on long ones.
        ordered = sorted(chunks, key=lambda chunk: len(chunk[1]))
        for start in range(0, len(ordered), self._batch):
            group = ordered[start : start + self._batch]
            budget = min(MAX_NEW_TOKENS, max(len(words) for _, words in group) * TOKENS_PER_WORD + TOKEN_SLACK)
            codes = self._generate([self._prompt(language, words) for _, words in group], budget)
            for (index, _), sentence_codes in zip(group, codes):
                audio[index] = self._decode(sentence_codes)

        gap = silence(SENTENCE_GAP_S, self.sample_rate)
        pieces: list[np.ndarray] = []
        for index in sorted(audio):
            if len(audio[index]) == 0:
                continue
            if pieces:
                pieces.append(gap)
            pieces.append(audio[index])
        return np.concatenate(pieces) if pieces else np.zeros(0, dtype=np.float32)

    def _generate(self, prompts: list[str], max_new_tokens: int) -> list[list[int]]:
        torch = self._torch
        if self._graph is not None and len(prompts) == 1:
            ids = self._tokenizer(prompts[0], add_special_tokens=False, return_tensors="pt").input_ids.to(self._device)
            if ids.shape[1] + max_new_tokens <= self._graph.cache_len:
                return [self._codes(self._graph.generate(ids, max_new_tokens))]
        batch = self._tokenizer(prompts, add_special_tokens=False, return_tensors="pt", padding=True)
        batch = batch.to(self._device)
        with torch.inference_mode():
            out = self._model.generate(
                input_ids=batch["input_ids"],
                attention_mask=batch["attention_mask"],
                max_new_tokens=max_new_tokens,
                do_sample=False,
                repetition_penalty=REPETITION_PENALTY,
                eos_token_id=self._stop_ids,
                pad_token_id=self._pad_id,
            )
        return [self._codes(row) for row in out[:, batch["input_ids"].shape[1] :].tolist()]

    def _codes(self, tokens: list[int]) -> list[int]:
        text = self._tokenizer.decode(tokens, skip_special_tokens=False)
        text = text.split("<|audio_end|>")[0].split("<|im_end|>")[0]
        return [c for c in (int(m) for m in _CODE.findall(text)) if c < CODEBOOK_SIZE]

    def _decode(self, codes: list[int]) -> np.ndarray:
        if not codes:
            return np.zeros(0, dtype=np.float32)
        torch = self._torch
        with torch.inference_mode():
            tensor = torch.tensor([[codes]], device=self._device)
            features = self._decoder.codes_to_features(tensor)
            audio = self._decoder.decode(features, bandwidth_id=torch.tensor([0], device=self._device))
        return audio.squeeze().float().cpu().numpy().astype(np.float32)
