"""Check a running voice server end to end, the way the store will use it.

  python3 -m voicebox.selftest --url http://127.0.0.1:8000        (on the GPU box)
  python3 -m voicebox.selftest --url https://<your-host>          (through Caddy or the tunnel)

The key is read from VOICE_API_KEY, or from ./.env (setup.sh writes it there).
Standard library only, so it runs on any Python 3.10+.

For each language it: translates an English shopping sentence (en → xx),
reads it out (TTS, WAV), listens to that audio (ASR), and translates what it
heard back to English. Then it asks for one MP3, as the store does. Every step
is timed against the store's default of 25 seconds a call (SPITCH_TIMEOUT_MS in Vercel can allow more).

The audio is saved to --out so a person can listen. Nothing here is a
shopper's voice: it is all the server's own speech.
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
import wave

APP_TIMEOUT_S = 25.0
SENTENCE = "Good evening. We are five at home, three children. Please find us a family box with rice, beans and palm oil."
LANGS = ("en", "ha", "yo", "ig")


def read_key() -> str:
    key = os.environ.get("VOICE_API_KEY", "").strip()
    if key:
        return key
    if os.path.exists(".env"):
        with open(".env", encoding="utf-8") as f:
            for line in f:
                name, _, value = line.strip().partition("=")
                if name == "VOICE_API_KEY":
                    return value.strip().strip('"').strip("'")
    sys.exit("selftest: set VOICE_API_KEY, or run it from the voice-server folder (it reads .env)")


class Client:
    def __init__(self, url: str, key: str):
        self.url = url.rstrip("/")
        self.key = key

    def call(self, method: str, path: str, body: bytes | None = None, ctype: str | None = None) -> tuple[int, bytes, dict[str, str], float]:
        # A named agent: Cloudflare (in front of a Brev secure link) refuses
        # Python's default "Python-urllib/3.x" with error 1010.
        headers = {"Authorization": f"Bearer {self.key}", "User-Agent": "greenpack-voice-selftest/1"}
        if ctype:
            headers["Content-Type"] = ctype
        req = urllib.request.Request(self.url + path, data=body, method=method, headers=headers)
        started = time.monotonic()
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                return res.status, res.read(), dict(res.headers), time.monotonic() - started
        except urllib.error.HTTPError as err:
            return err.code, err.read(), dict(err.headers), time.monotonic() - started

    def json(self, path: str, payload: dict) -> tuple[int, dict, float]:
        status, body, _, took = self.call("POST", path, json.dumps(payload).encode(), "application/json")
        try:
            return status, json.loads(body or b"{}"), took
        except ValueError:
            return status, {"raw": body[:200].decode(errors="replace")}, took

    def transcribe(self, wav: bytes, language: str) -> tuple[int, dict, float]:
        boundary = uuid.uuid4().hex
        parts = [
            f'--{boundary}\r\nContent-Disposition: form-data; name="language"\r\n\r\n{language}\r\n'.encode(),
            f'--{boundary}\r\nContent-Disposition: form-data; name="content"; filename="voice.wav"\r\n'
            "Content-Type: audio/wav\r\n\r\n".encode() + wav + b"\r\n",
            f"--{boundary}--\r\n".encode(),
        ]
        status, body, _, took = self.call("POST", "/v1/transcriptions", b"".join(parts), f"multipart/form-data; boundary={boundary}")
        try:
            return status, json.loads(body or b"{}"), took
        except ValueError:
            return status, {"raw": body[:200].decode(errors="replace")}, took


def wav_seconds(data: bytes) -> float:
    with wave.open(io.BytesIO(data), "rb") as w:
        return w.getnframes() / w.getframerate()


def main() -> None:
    parser = argparse.ArgumentParser(description="End-to-end check of a running voice server.")
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    parser.add_argument("--out", default="selftest-out", help="folder for the audio it makes")
    parser.add_argument("--langs", default=",".join(LANGS))
    args = parser.parse_args()

    client = Client(args.url, read_key())
    os.makedirs(args.out, exist_ok=True)
    rows: list[tuple[str, str, str, float]] = []
    failures = 0

    def step(name: str, lang: str, ok: bool, took: float, note: str) -> None:
        nonlocal failures
        flag = "ok " if ok else "FAIL"
        slow = "  (over the store's 25 s!)" if took > APP_TIMEOUT_S else ""
        print(f"[{flag}] {name:<10} {lang}  {took:5.1f} s  {note}{slow}")
        rows.append((name, lang, note, took))
        if not ok:
            failures += 1

    status, body, _, took = client.call("GET", "/health")
    step("health", "--", status == 200, took, body.decode(errors="replace")[:80])
    status, body, _, took = client.call("GET", "/v1/status")
    step("status", "--", status == 200, took, body.decode(errors="replace")[:160])
    if status == 401:
        sys.exit("selftest: the key was refused (401). Is it the one in the server's .env?")

    for lang in [l.strip() for l in args.langs.split(",") if l.strip()]:
        text = SENTENCE
        if lang != "en":
            status, out, took = client.json("/v1/translate", {"text": SENTENCE, "source": "en", "target": lang})
            text = out.get("text", "") if status == 200 else ""
            step("translate", lang, status == 200 and bool(text), took, f"en→{lang}: {text[:140]}")
            if not text:
                continue

        status, audio, headers, took = client.call(
            "POST", "/v1/speech", json.dumps({"text": text, "language": lang, "format": "wav"}).encode(), "application/json"
        )
        ok = status == 200 and audio[:4] == b"RIFF"
        seconds = wav_seconds(audio) if ok else 0.0
        if ok:
            with open(os.path.join(args.out, f"speech-{lang}.wav"), "wb") as f:
                f.write(audio)
        step("speak", lang, ok, took, f"{seconds:.1f} s of audio → {args.out}/speech-{lang}.wav" if ok else audio[:160].decode(errors="replace"))
        if not ok:
            continue

        if seconds > 32:
            step("listen", lang, True, 0.0, "skipped: the reply is longer than the 32 s a recording may be")
            continue
        status, out, took = client.transcribe(audio, lang)
        heard = out.get("text", "") if status == 200 else json.dumps(out)[:160]
        step("listen", lang, status == 200 and bool(heard), took, f"heard: {heard[:140]}")
        if lang != "en" and status == 200 and heard:
            status, back, took = client.json("/v1/translate", {"text": heard, "source": lang, "target": "en"})
            step("translate", lang, status == 200, took, f"{lang}→en: {back.get('text', '')[:140]}")

    status, audio, headers, took = client.call(
        "POST", "/v1/speech", json.dumps({"text": SENTENCE, "language": "en", "voice": "remi", "format": "mp3", "bitrate": "64k"}).encode(), "application/json"
    )
    ok = status == 200 and headers.get("Content-Type", headers.get("content-type", "")).startswith("audio/mpeg") and len(audio) > 1024
    if ok:
        with open(os.path.join(args.out, "speech-en.mp3"), "wb") as f:
            f.write(audio)
    step("mp3", "en", ok, took, f"{len(audio)} bytes" if ok else audio[:160].decode(errors="replace"))

    # The store's clean-up: list the receipts of our calls and delete them.
    status, body, _, took = client.call("GET", "/v1/files?limit=100")
    items = json.loads(body).get("items", []) if status == 200 else []
    deleted = sum(client.call("DELETE", f"/v1/files/{item['file_id']}")[0] == 204 for item in items)
    step("clean-up", "--", status == 200 and deleted == len(items), took, f"{deleted} receipt(s) cleared")

    print()
    print("All steps passed." if failures == 0 else f"{failures} step(s) failed.")
    print("Listen to the files in", os.path.abspath(args.out), "- and have a native speaker judge the Hausa, Yorùbá and Igbo.")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
