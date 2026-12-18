"""The HTTP contract, with stand-in engines: no models, no GPU.

  cd voice-server && python3 -m pytest -q
"""

from __future__ import annotations

import io
import threading
import wave

import numpy as np
import pytest
from starlette.testclient import TestClient

from voicebox.app import create_app
from voicebox.audio import ffmpeg_available
from voicebox.config import ConfigError, Settings, load_settings
from voicebox.engines import Engines
from voicebox.engines.stub import StubASR, StubMT, StubTTS

KEY = "k" * 40
AUTH = {"Authorization": f"Bearer {KEY}"}


def tone_wav(seconds: float = 2.0, rate: int = 16_000, channels: int = 1, amp: float = 0.3, width: int = 2) -> bytes:
    t = np.arange(int(seconds * rate)) / rate
    x = amp * np.sin(2 * np.pi * 300.0 * t)
    if width == 2:
        frames = (x * 32767).astype("<i2")
    else:
        frames = ((x + 1.0) * 127.5).astype(np.uint8)
    if channels == 2:
        frames = np.repeat(frames[:, None], 2, axis=1).reshape(-1)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(width)
        w.setframerate(rate)
        w.writeframes(frames.tobytes())
    return buf.getvalue()


def settings(**overrides) -> Settings:
    return Settings(api_key=KEY, asr_engine="stub", mt_engine="stub", tts_engine="stub", **overrides)


@pytest.fixture
def engines() -> Engines:
    return Engines(asr=StubASR(), mt=StubMT(), tts=StubTTS(), device="none")


@pytest.fixture
def client(engines):
    with TestClient(create_app(settings(), engines)) as c:
        yield c


def listen(client, data: bytes, language: str = "ha", headers=AUTH, **fields):
    return client.post(
        "/v1/transcriptions",
        files={"content": ("voice.wav", data, "audio/wav")},
        data={"language": language, **fields},
        headers=headers,
    )


# --- the key ----------------------------------------------------------------


def test_health_needs_no_key_and_says_nothing_else(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


@pytest.mark.parametrize(
    "headers",
    [{}, {"Authorization": "Bearer wrong"}, {"Authorization": f"Basic {KEY}"}, {"Authorization": "Bearer "}],
)
def test_every_v1_call_needs_the_key(client, headers):
    for method, path in [("GET", "/v1/status"), ("POST", "/v1/translate"), ("POST", "/v1/speech"), ("GET", "/v1/files")]:
        res = client.request(method, path, headers=headers)
        assert res.status_code == 401, path
        assert res.json()["error"] == "unauthorized"


def test_key_refused_before_the_body_is_read(client):
    res = client.post("/v1/transcriptions", content=b"x" * (6 * 1024 * 1024), headers={"Authorization": "Bearer nope"})
    assert res.status_code == 401


def test_status_names_the_engines(client):
    res = client.get("/v1/status", headers=AUTH)
    assert res.status_code == 200
    body = res.json()
    assert (body["asr"], body["mt"], body["tts"]) == ("stub", "stub", "stub")
    assert body["languages"] == ["en", "ha", "yo", "ig"]


# --- listening --------------------------------------------------------------


def test_transcription_matches_what_the_store_reads(client, engines):
    res = listen(client, tone_wav(2.0), "ha", special_words="ororo, elubo,Indomie,,ororo,bad\x00word")
    assert res.status_code == 200
    # The store's food names reach the listener: trimmed, de-duplicated, printable only.
    assert engines.asr.hints[-1] == ("ororo", "elubo", "Indomie")
    body = res.json()
    assert body["text"] == "stub transcript (ha, 2.0 s)"
    assert body["request_id"] == res.headers["x-request-id"]
    assert len(body["request_id"]) == 32
    assert body["duration"] == 2.0


def test_stereo_48k_is_resampled_to_16k_mono(client, engines):
    res = listen(client, tone_wav(2.0, rate=48_000, channels=2), "yo")
    assert res.status_code == 200
    assert engines.asr.calls[-1] == (32_000, 16_000, "yo")


@pytest.mark.parametrize(
    ("data", "status", "code"),
    [
        (b"not a wav at all" * 10, 415, "not_wav"),
        (tone_wav(2.0, width=1), 415, "unsupported_wav"),
        (tone_wav(33.0), 413, "too_long"),
        (tone_wav(0.3), 422, "too_short"),
        (tone_wav(2.0, amp=0.0), 422, "silent"),
    ],
)
def test_clips_we_wont_use(client, data, status, code):
    res = listen(client, data)
    assert res.status_code == status
    assert res.json()["error"] == code


def test_language_must_be_one_of_ours(client):
    for language in ["fr", "", "HAU"]:
        res = listen(client, tone_wav(), language)
        assert res.status_code == 400
        assert res.json()["error"] == "bad_language"


def test_the_recording_must_be_a_file_part(client):
    res = client.post("/v1/transcriptions", data={"language": "ha", "content": "hello"}, headers=AUTH)
    assert res.status_code == 400
    res = client.post("/v1/transcriptions", json={"language": "ha"}, headers=AUTH)
    assert res.status_code == 400


def test_upload_size_is_capped_by_header_and_by_stream(client):
    big = b"\0" * (5 * 1024 * 1024)
    res = client.post("/v1/transcriptions", content=big, headers={**AUTH, "Content-Type": "application/octet-stream"})
    assert res.status_code == 413

    def chunks():
        for _ in range(6):
            yield b"\0" * (1024 * 1024)

    res = client.post("/v1/transcriptions", content=chunks(), headers={**AUTH, "Content-Type": "multipart/form-data; boundary=x"})
    assert res.status_code == 413


# --- translating ------------------------------------------------------------


def test_translate(client):
    res = client.post("/v1/translate", json={"text": "Ina son shinkafa", "source": "ha", "target": "en"}, headers=AUTH)
    assert res.status_code == 200
    assert res.json()["text"] == "(ha→en) Ina son shinkafa"
    assert res.json()["request_id"] == res.headers["x-request-id"]


def test_translate_same_language_is_unchanged(client):
    res = client.post("/v1/translate", json={"text": "Hello", "source": "en", "target": "en"}, headers=AUTH)
    assert res.json()["text"] == "Hello"


@pytest.mark.parametrize(
    ("kwargs", "status", "code"),
    [
        ({"json": {"text": "hi", "source": "en", "target": "fr"}}, 400, "bad_language"),
        ({"json": {"text": "  ", "source": "en", "target": "ha"}}, 400, "no_text"),
        ({"json": {"text": 42, "source": "en", "target": "ha"}}, 400, "no_text"),
        ({"json": {"text": "a" * 2001, "source": "en", "target": "ha"}}, 413, "text_too_long"),
        ({"json": ["not", "an", "object"]}, 400, "bad_json"),
        ({"content": b"{broken", "headers": {"Content-Type": "application/json"}}, 400, "bad_json"),
        ({"content": b"text=hi", "headers": {"Content-Type": "application/x-www-form-urlencoded"}}, 415, "json_only"),
        ({"content": b"{}" + b" " * (70 * 1024), "headers": {"Content-Type": "application/json"}}, 413, "too_large"),
    ],
)
def test_translate_refuses(client, kwargs, status, code):
    headers = {**AUTH, **kwargs.pop("headers", {})}
    res = client.post("/v1/translate", headers=headers, **kwargs)
    assert res.status_code == status
    assert res.json()["error"] == code


# --- speaking ---------------------------------------------------------------


@pytest.mark.skipif(not ffmpeg_available(), reason="ffmpeg not installed")
def test_speech_mp3_as_the_store_asks(client):
    payload = {"text": "Your family box is ₦79,400.", "voice": "remi", "language": "en", "format": "mp3", "bitrate": "64k"}
    res = client.post("/v1/speech", json=payload, headers=AUTH)
    assert res.status_code == 200
    assert res.headers["content-type"] == "audio/mpeg"
    assert res.content[:3] == b"ID3" or res.content[0] == 0xFF
    assert len(res.content) >= 256  # the store treats less as "no audio"
    assert len(res.headers["x-request-id"]) == 32
    assert res.headers["cache-control"] == "no-store"


def test_speech_wav(client):
    res = client.post("/v1/speech", json={"text": "one two three four", "language": "yo", "format": "wav"}, headers=AUTH)
    assert res.status_code == 200
    assert res.headers["content-type"] == "audio/wav"
    with wave.open(io.BytesIO(res.content)) as w:
        assert w.getframerate() == 24_000
        assert abs(w.getnframes() / 24_000 - 1.2) < 0.01


@pytest.mark.parametrize(
    ("payload", "code"),
    [
        ({"text": "hi", "language": "xx"}, "bad_language"),
        ({"text": "hi", "language": "en", "format": "ogg"}, "bad_format"),
        ({"text": "hi", "language": "en", "bitrate": "999k"}, "bad_bitrate"),
        ({"text": "", "language": "en"}, "no_text"),
    ],
)
def test_speech_refuses(client, payload, code):
    res = client.post("/v1/speech", json=payload, headers=AUTH)
    assert res.status_code == 400
    assert res.json()["error"] == code


def test_speech_text_is_capped(client):
    res = client.post("/v1/speech", json={"text": "word " * 400, "language": "en"}, headers=AUTH)
    assert res.status_code == 413


# --- files: receipts for the store's clean-up --------------------------------


def test_clean_up_finds_and_clears_its_requests(client):
    """What forgetFiles() in src/lib/ai/speech.ts does after each call."""
    assert client.get("/v1/files?limit=50", headers=AUTH).json() == {"items": [], "next_cursor": None}
    heard = listen(client, tone_wav()).json()["request_id"]
    spoken = client.post("/v1/speech", json={"text": "hello", "language": "en", "format": "wav"}, headers=AUTH)
    spoken_id = spoken.headers["x-request-id"]
    client.post("/v1/translate", json={"text": "hi", "source": "en", "target": "ha"}, headers=AUTH)

    items = client.get("/v1/files?limit=50", headers=AUTH).json()["items"]
    assert [i["request_id"] for i in items] == [spoken_id, heard]  # newest first; translations aren't listed
    assert all(i["file_id"] == i["request_id"] for i in items)
    for item in items:
        assert client.delete(f"/v1/files/{item['file_id']}", headers=AUTH).status_code == 204
    assert client.get("/v1/files", headers=AUTH).json()["items"] == []
    assert client.delete("/v1/files/gone-already", headers=AUTH).status_code == 204


def test_files_page_with_a_cursor(client):
    ids = [listen(client, tone_wav()).json()["request_id"] for _ in range(5)]
    first = client.get("/v1/files?limit=2", headers=AUTH).json()
    assert [i["request_id"] for i in first["items"]] == ids[::-1][:2]
    second = client.get(f"/v1/files?limit=2&cursor={first['next_cursor']}", headers=AUTH).json()
    assert [i["request_id"] for i in second["items"]] == ids[::-1][2:4]
    last = client.get(f"/v1/files?limit=2&cursor={second['next_cursor']}", headers=AUTH).json()
    assert [i["request_id"] for i in last["items"]] == ids[:1] and last["next_cursor"] is None
    assert client.get("/v1/files?limit=x", headers=AUTH).status_code == 400


def test_receipts_expire():
    from voicebox.app import Receipts

    receipts = Receipts(ttl=0.0)
    receipts.add("a")
    assert receipts.page(50, 0) == ([], None)
    capped = Receipts(limit=3)
    for name in "abcde":
        capped.add(name)
    assert capped.page(50, 0) == (["e", "d", "c"], None)


# --- the GPU is shared --------------------------------------------------------


class SlowTTS(StubTTS):
    def __init__(self):
        self.entered = threading.Event()
        self.release = threading.Event()

    def synthesize(self, text, language):
        self.entered.set()
        self.release.wait(10)
        return super().synthesize(text, language)


def test_a_busy_model_answers_429_and_holds_up_nothing_else():
    slow = SlowTTS()
    engines = Engines(asr=StubASR(), mt=StubMT(), tts=slow, device="none")
    with TestClient(create_app(settings(busy_wait_seconds=0.2), engines)) as client:
        first: dict = {}

        def speak():
            first["res"] = client.post("/v1/speech", json={"text": "hello there", "language": "en", "format": "wav"}, headers=AUTH)

        thread = threading.Thread(target=speak)
        thread.start()
        assert slow.entered.wait(5)
        res = client.post("/v1/speech", json={"text": "and me", "language": "en", "format": "wav"}, headers=AUTH)
        assert res.status_code == 429
        assert res.headers["retry-after"] == "3"
        assert res.json()["error"] == "busy"
        # The other models are not held up by a long reply.
        assert listen(client, tone_wav()).status_code == 200
        assert client.post("/v1/translate", json={"text": "hi", "source": "en", "target": "ha"}, headers=AUTH).status_code == 200
        busy = client.get("/v1/status", headers=AUTH).json()["busy"]
        assert busy == {"asr": False, "mt": False, "tts": True}
        slow.release.set()
        thread.join(10)
        assert first["res"].status_code == 200
        # And the speaker is free again.
        assert client.post("/v1/speech", json={"text": "and me", "language": "en", "format": "wav"}, headers=AUTH).status_code == 200


# --- errors are JSON ------------------------------------------------------------


class BrokenASR(StubASR):
    def transcribe(self, samples, rate, language, hints=()):
        raise RuntimeError("model fell over")


def test_errors_are_json():
    engines = Engines(asr=BrokenASR(), mt=StubMT(), tts=StubTTS(), device="none")
    with TestClient(create_app(settings(), engines), raise_server_exceptions=False) as client:
        res = listen(client, tone_wav())
        assert res.status_code == 500
        assert res.json()["error"] == "server_error"
        assert "fell over" not in res.text
        assert client.get("/nope").json()["error"] == "not_found"
        assert client.get("/v1/speech", headers=AUTH).status_code == 405


# --- settings -------------------------------------------------------------------


def test_settings_fail_closed_on_a_weak_key():
    with pytest.raises(ConfigError):
        load_settings({"VOICE_API_KEY": "short"})
    with pytest.raises(ConfigError):
        load_settings({})
    assert load_settings({}, require_key=False).api_key == ""


def test_each_language_can_have_its_own_listener():
    s = load_settings({"VOICE_API_KEY": KEY, "ASR_ENGINE_EN": "NaijaVox", "ASR_ENGINE_HA": " "})
    assert s.asr_by_language == {"en": "naijavox", "ha": "omnilingual", "yo": "omnilingual", "ig": "omnilingual"}
    with pytest.raises(ConfigError):
        load_settings({"VOICE_API_KEY": KEY, "ASR_ENGINE_YO": "whisper"})


def test_routed_listener_sends_each_language_to_its_engine():
    from voicebox.engines import RoutedASR

    english, others = StubASR(), StubASR()
    routed = RoutedASR({"en": english, "ha": others, "yo": others, "ig": others})
    samples = np.zeros(16_000, dtype=np.float32)
    routed.transcribe(samples, 16_000, "en", ("garri",))
    routed.transcribe(samples, 16_000, "yo")
    assert [c[2] for c in english.calls] == ["en"] and english.hints == [("garri",)]
    assert [c[2] for c in others.calls] == ["yo"] and others.hints == [()]


def test_settings_read_engines_and_voices():
    s = load_settings({"VOICE_API_KEY": KEY, "ASR_ENGINE": "NaijaVox", "TTS_VOICE_YO": "yoruba_male2", "BUSY_WAIT_SECONDS": "3"})
    assert s.asr_engine == "naijavox"
    assert s.asr_by_language == {"en": "naijavox", "ha": "naijavox", "yo": "naijavox", "ig": "naijavox"}
    assert s.voices["yo"] == "yoruba_male2"
    assert s.voices["ha"] == "hausa_female1"
    assert s.busy_wait_seconds == 3.0
    with pytest.raises(ConfigError):
        load_settings({"VOICE_API_KEY": KEY, "ASR_ENGINE": "whisper"})
    with pytest.raises(ConfigError):
        load_settings({"VOICE_API_KEY": KEY, "MAX_AUDIO_SECONDS": "90"})
    with pytest.raises(ConfigError):
        load_settings({"VOICE_API_KEY": KEY, "VOICE_DEVICE": "tpu"})


# --- the translator's food glossary ---------------------------------------------


def test_glossary_puts_food_words_into_english():
    from voicebox.glossary import to_english_words

    assert to_english_words("Ina son shinkafa da wake da manja.", "ha") == "Ina son rice da beans da palm oil."
    # Tone marks don't matter: the listener's are unreliable.
    assert to_english_words("Mo fẹ́ ìrẹsì, ẹ̀wà àti epo pupa.", "yo") == "Mo fẹ́ rice, beans àti palm oil."
    assert to_english_words("mo fe iresi ewa ati epo pupa", "yo") == "mo fe rice beans ati palm oil"
    assert to_english_words("Achọrọ m osikapa, agwa na mmanụ nkwụ.", "ig") == "Achọrọ m rice, beans na palm oil."
    assert to_english_words("Shinkafa", "ha") == "Rice"
    # Whole words only, other languages untouched, and words with a second meaning left alone.
    assert to_english_words("wakewa", "ha") == "wakewa"
    assert to_english_words("I want to wake up", "en") == "I want to wake up"
    assert to_english_words("Ẹ̀yin ẹyin", "yo") == "Ẹ̀yin ẹyin"
    assert to_english_words("Anyị dị mmadụ anọ n'ụlọ.", "ig") == "Anyị dị mmadụ anọ n'ụlọ."


def test_settings_read_the_translator_options():
    s = load_settings({"VOICE_API_KEY": KEY})
    assert (s.mt_glossary, s.mt_beams) == (True, 4)
    s = load_settings({"VOICE_API_KEY": KEY, "MT_GLOSSARY": "off", "MT_BEAMS": "1"})
    assert (s.mt_glossary, s.mt_beams) == (False, 1)
    with pytest.raises(ConfigError):
        load_settings({"VOICE_API_KEY": KEY, "MT_BEAMS": "20"})
