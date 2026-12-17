"""The plain helpers: WAV parsing, MP3 encoding, text for speech."""

from __future__ import annotations

import numpy as np
import pytest

from voicebox.audio import AudioError, check_clip, encode_mp3, encode_wav, ffmpeg_available, read_wav, resample
from voicebox.text import normalize_for_speech, split_sentences, strip_tags, yarn_words


def test_wav_round_trip():
    x = (0.5 * np.sin(np.linspace(0, 200, 16_000))).astype(np.float32)
    samples, rate = read_wav(encode_wav(x, 16_000))
    assert rate == 16_000
    assert np.max(np.abs(samples - x)) < 1e-3


def test_truncated_wav_is_refused():
    data = encode_wav(np.zeros(16_000, dtype=np.float32), 16_000)
    with pytest.raises(AudioError) as err:
        read_wav(data[:30])
    assert err.value.status == 415


def test_check_clip_limits():
    rate = 16_000
    loud = np.full(rate, 0.5, dtype=np.float32)
    assert check_clip(loud, rate, min_seconds=0.5, max_seconds=32, silent_peak=0.01) == 1.0
    with pytest.raises(AudioError):
        check_clip(np.zeros(rate, dtype=np.float32), rate, min_seconds=0.5, max_seconds=32, silent_peak=0.01)


def test_resample_lengths():
    x = np.zeros(44_100, dtype=np.float32)
    assert len(resample(x, 44_100)) == 16_000
    assert resample(x[:16_000], 16_000) is not None


@pytest.mark.skipif(not ffmpeg_available(), reason="ffmpeg not installed")
def test_mp3_encoding():
    x = (0.3 * np.sin(np.arange(24_000) * 0.05)).astype(np.float32)
    mp3 = encode_mp3(x, 24_000, "64k")
    assert len(mp3) > 1000
    with pytest.raises(ValueError):
        encode_mp3(x, 24_000, "999k")


def test_prices_and_units_become_words():
    assert normalize_for_speech("Your box is ₦79,400.") == "Your box is 79400 naira."
    assert normalize_for_speech("₦ 3,500 for gift wrap") == "3500 naira for gift wrap"
    assert normalize_for_speech("1,250,000 people") == "1250000 people"
    assert normalize_for_speech("25kg of rice, 100 g of milk, 5L of oil") == "25 kilograms of rice, 100 grams of milk, 5 litres of oil"
    assert normalize_for_speech("rice & beans") == "rice and beans"
    assert normalize_for_speech("2 large bags") == "2 large bags"


def test_sentences_are_split_and_long_ones_cut():
    assert split_sentences("One. Two! Three?") == ["One.", "Two!", "Three?"]
    long = "word " * 100
    parts = split_sentences(long, max_chars=50)
    assert all(len(p) <= 50 for p in parts)
    assert " ".join(parts).split() == long.split()
    assert split_sentences("  ") == []


def test_yarn_words_match_the_authors_processing():
    words = yarn_words("Ẹ kú àbọ̀! It's ₦2,000—for 2.5 kg.", romanize=lambda s: s, number_to_words=lambda n: f"<{n}>")
    # Their pipeline lowercases, turns numbers into words, then keeps only a-z.
    assert "its" in words
    assert all(w.isascii() and w.isalpha() for w in words)


def test_strip_tags():
    assert strip_tags("<|pcm|> hello <|notimestamps|>world") == "hello world"


def test_speaker_durations_accept_text_and_numbers():
    # YarnGPT2's published speaker files write durations as text ("1.00").
    from voicebox.engines.yarngpt import _seconds

    assert _seconds("1.00") == 1.0
    assert _seconds(" 0.52 ") == 0.52
    assert _seconds(0.5) == 0.5
    assert _seconds(2) == 2.0
    for bad in (None, "", "soon", True, -1, 120, [1.0]):
        assert _seconds(bad) is None
