"""Audio in and out.

In: a 16-bit PCM WAV (the store sends 16 kHz mono). It is checked before any
model sees it: not a WAV is 415, too long 413, too short or silent 422, the
statuses the store already handles. Nothing is written to disk.

Out: MP3 (ffmpeg, through pipes) or WAV.
"""

from __future__ import annotations

import io
import math
import shutil
import subprocess
import wave

import numpy as np

TARGET_RATE = 16_000
MP3_BITRATES = ("32k", "48k", "64k", "96k", "128k")


class AudioError(Exception):
    """A clip we won't use. `status` is the HTTP status to answer with."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def read_wav(data: bytes) -> tuple[np.ndarray, int]:
    """16-bit PCM WAV bytes → (mono float32 samples in [-1, 1], sample rate)."""
    if len(data) < 44 or data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        raise AudioError(415, "not_wav", "Send a WAV file (16-bit PCM).")
    try:
        with wave.open(io.BytesIO(data), "rb") as w:
            channels = w.getnchannels()
            width = w.getsampwidth()
            rate = w.getframerate()
            frames = w.readframes(w.getnframes())
    except (wave.Error, EOFError, ValueError) as err:
        raise AudioError(415, "not_wav", "Send a WAV file (16-bit PCM).") from err
    if width != 2:
        raise AudioError(415, "unsupported_wav", "Only 16-bit PCM WAV is accepted.")
    if channels not in (1, 2):
        raise AudioError(415, "unsupported_wav", "Only mono or stereo WAV is accepted.")
    if not 8_000 <= rate <= 48_000:
        raise AudioError(415, "unsupported_wav", "The sample rate must be between 8 and 48 kHz.")
    frame_bytes = 2 * channels
    usable = len(frames) - len(frames) % frame_bytes
    samples = np.frombuffer(frames[:usable], dtype="<i2").astype(np.float32) / 32768.0
    if channels == 2:
        samples = samples.reshape(-1, 2).mean(axis=1)
    return np.ascontiguousarray(samples, dtype=np.float32), rate


def check_clip(samples: np.ndarray, rate: int, *, min_seconds: float, max_seconds: float, silent_peak: float) -> float:
    """Refuse clips no model should spend time on. Returns the length in seconds."""
    seconds = len(samples) / rate
    if seconds > max_seconds:
        raise AudioError(413, "too_long", f"Keep the recording under {max_seconds:g} seconds.")
    if seconds < min_seconds:
        raise AudioError(422, "too_short", "The recording is too short.")
    if peak(samples) < silent_peak:
        raise AudioError(422, "silent", "The recording is silent.")
    return seconds


def peak(samples: np.ndarray) -> float:
    return float(np.max(np.abs(samples))) if len(samples) else 0.0


def resample(samples: np.ndarray, rate: int, target: int = TARGET_RATE) -> np.ndarray:
    if rate == target:
        return samples
    from scipy.signal import resample_poly

    g = math.gcd(rate, target)
    out = resample_poly(samples, target // g, rate // g)
    return np.ascontiguousarray(out, dtype=np.float32)


def _pcm16(samples: np.ndarray) -> bytes:
    clipped = np.clip(samples, -1.0, 1.0)
    return (clipped * 32767.0).round().astype("<i2").tobytes()


def encode_wav(samples: np.ndarray, rate: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(_pcm16(samples))
    return buf.getvalue()


def ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None


def encode_mp3(samples: np.ndarray, rate: int, bitrate: str = "64k") -> bytes:
    if bitrate not in MP3_BITRATES:
        raise ValueError(f"bitrate must be one of {', '.join(MP3_BITRATES)}")
    cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin",
        "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0",
        "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", bitrate, "-f", "mp3", "pipe:1",
    ]
    result = subprocess.run(cmd, input=_pcm16(samples), capture_output=True, timeout=60, check=False)
    if result.returncode != 0 or len(result.stdout) < 128:
        raise RuntimeError(f"ffmpeg failed ({result.returncode}): {result.stderr[:200].decode(errors='replace')}")
    return result.stdout


def silence(seconds: float, rate: int) -> np.ndarray:
    return np.zeros(int(round(seconds * rate)), dtype=np.float32)


def decode_any(path: str, rate: int = TARGET_RATE) -> np.ndarray:
    """Any audio file ffmpeg can read (phone voice notes: m4a, ogg, opus, mp3…) → mono float32."""
    cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin",
        "-i", path, "-ac", "1", "-ar", str(rate), "-f", "s16le", "pipe:1",
    ]
    result = subprocess.run(cmd, capture_output=True, timeout=120, check=False)
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg could not read {path}: {result.stderr[:200].decode(errors='replace')}")
    return np.frombuffer(result.stdout, dtype="<i2").astype(np.float32) / 32768.0
