"""Text helpers shared by the engines. Plain Python, no models."""

from __future__ import annotations

import re
from typing import Callable

_SENTENCE_END = re.compile(r"(?<=[.!?…])\s+")
_TAG = re.compile(r"<\|[^|<>]{0,40}\|>")


def split_sentences(text: str, max_chars: int = 220) -> list[str]:
    """Sentences, with any sentence longer than `max_chars` cut at a comma or a space."""
    out: list[str] = []
    for part in _SENTENCE_END.split(text.strip()):
        part = part.strip()
        while len(part) > max_chars:
            window = part[:max_chars]
            cut = max(window.rfind(", "), window.rfind("; "), window.rfind(": "))
            if cut < max_chars // 3:
                cut = window.rfind(" ")
            if cut <= 0:
                cut = max_chars
            else:
                cut += 1
            out.append(part[:cut].strip())
            part = part[cut:].strip()
        if part:
            out.append(part)
    return out


def normalize_for_speech(text: str) -> str:
    """Make prices and units sayable: "₦79,400" → "79400 naira", "25 kg" → "25 kilograms"."""
    text = re.sub(
        r"₦\s?(\d[\d,]*(?:\.\d+)?)",
        lambda m: m.group(1).replace(",", "") + " naira",
        text,
    )
    text = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text)
    text = re.sub(r"\b(\d+(?:\.\d+)?)\s?kg\b", r"\1 kilograms", text, flags=re.IGNORECASE)
    text = re.sub(r"\b(\d+(?:\.\d+)?)\s?g\b", r"\1 grams", text)
    text = re.sub(r"\b(\d+(?:\.\d+)?)\s?(?:l|L|litres?|liters?)\b", r"\1 litres", text)
    text = text.replace("&", " and ").replace("%", " percent")
    return re.sub(r"\s+", " ", text).strip()


def strip_tags(text: str) -> str:
    """Remove any <|special|> tokens a model left in its text."""
    return re.sub(r"\s+", " ", _TAG.sub(" ", text)).strip()


def yarn_words(
    text: str,
    romanize: Callable[[str], str],
    number_to_words: Callable[[str], str],
) -> list[str]:
    """The words YarnGPT2 reads, made exactly as its own AudioTokenizerV2.process_text makes them."""
    text = romanize(text)
    text = re.sub(r"\d+(\.\d+)?", lambda m: number_to_words(m.group()), text.lower())
    text = re.sub(r"[-_/,\.\\]", " ", text)
    text = re.sub(r"[^a-z\s]", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text.split()
