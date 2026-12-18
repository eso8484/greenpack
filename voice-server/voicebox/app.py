"""The HTTP server. It answers the calls the store makes to Spitch
(src/lib/ai/speech.ts), in the same shapes, so switching is two env vars:

  POST   /v1/transcriptions  multipart: content (WAV), language, special_words
                             → {"request_id", "text"} + x-request-id
  POST   /v1/translate       {"text", "source", "target"} → {"request_id", "text"}
  POST   /v1/speech          {"text", "language", "voice", "format", "bitrate"}
                             → MP3 (or WAV) bytes + x-request-id
  GET    /v1/files           → {"items": [{"file_id", "request_id"}], "next_cursor"}
  DELETE /v1/files/{id}      → 204

plus GET /health (no key; says only whether the models are loaded) and
GET /v1/status (with the key; which engines, which device).

Statuses follow what the store already understands: 401 bad key, 429 busy,
400/413/415/422 a clip or text we won't use.

Nothing a shopper says is written to disk or to the log: recordings stay in
memory, and the log records sizes and timings only. The "files" are receipts:
after each call the store lists the provider's files and deletes the ones from
its requests (Spitch keeps the audio). Here there is no audio to keep, so the
list holds only the request ids of recent listening and speaking calls, for ten
minutes, and deleting one removes it from the list.
"""

from __future__ import annotations

import hmac
import logging
import time
import uuid
from collections import OrderedDict
from contextlib import asynccontextmanager
from typing import Any, Awaitable, Callable

import anyio
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException
from starlette.formparsers import MultiPartParser
from starlette.middleware import Middleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .audio import MP3_BITRATES, AudioError, check_clip, encode_mp3, encode_wav, read_wav, resample
from .config import LANGUAGES, Settings
from .engines import Engines, load_engines

log = logging.getLogger("voicebox")

# Keep uploads in memory. Starlette spools a file part to a temporary file once
# it passes this size; ours are capped well below it (MAX upload 4 MB).
MultiPartParser.spool_max_size = 8 * 1024 * 1024


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def _error(status: int, code: str, message: str, headers: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse({"error": code, "message": message}, status_code=status, headers=headers)


def _new_id() -> str:
    return uuid.uuid4().hex


# --- the guard: key and size, before any body is read ----------------------


class _BodyTooLarge(Exception):
    pass


class Guard:
    """Checks the key on /v1/* and caps the body (by Content-Length and as it streams)."""

    def __init__(self, app: ASGIApp, settings: Settings):
        self.app = app
        self.key = settings.api_key.encode()
        self.upload_limit = settings.max_upload_bytes
        self.json_limit = settings.max_json_bytes

    def _authorized(self, scope: Scope) -> bool:
        header = ""
        for name, value in scope.get("headers") or []:
            if name == b"authorization":
                header = value.decode("latin-1")
                break
        scheme, _, token = header.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            return False
        return hmac.compare_digest(token.strip().encode(), self.key)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path: str = scope["path"]
        if path.startswith("/v1/") and not self._authorized(scope):
            response = _error(401, "unauthorized", "A valid key is required.", {"WWW-Authenticate": "Bearer"})
            await response(scope, receive, send)
            return

        limit = self.upload_limit if path == "/v1/transcriptions" else self.json_limit
        for name, value in scope.get("headers") or []:
            if name == b"content-length":
                try:
                    declared = int(value)
                except ValueError:
                    await _error(400, "bad_request", "Bad Content-Length.")(scope, receive, send)
                    return
                if declared > limit:
                    await _error(413, "too_large", "The request is too large.")(scope, receive, send)
                    return

        received = 0
        started = False

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise _BodyTooLarge()
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracking_send)
        except _BodyTooLarge:
            if not started:
                await _error(413, "too_large", "The request is too large.")(scope, receive, send)


# --- one job per model at a time -------------------------------------------


class Gpu:
    """One job at a time on one model. A request that can't have it within
    `wait` seconds answers 429 (busy). Each model has its own, so a shopper's
    two-second transcription never queues behind someone else's spoken reply."""

    def __init__(self, wait: float):
        self._lock = anyio.Lock()
        self._wait = wait

    @property
    def busy(self) -> bool:
        return self._lock.locked()

    async def run(self, fn: Callable[..., Any], *args: Any) -> Any:
        try:
            self._lock.acquire_nowait()
        except anyio.WouldBlock:
            try:
                with anyio.fail_after(self._wait):
                    await self._lock.acquire()
            except TimeoutError:
                raise ApiError(429, "busy", "The voice server is busy. Try again in a moment.") from None
        try:
            # A thread the event loop waits on; if the caller disconnects, the
            # lock is still held until the model has finished.
            return await run_in_threadpool(fn, *args)
        finally:
            self._lock.release()


# --- receipts: what the store's clean-up asks for ------------------------------


class Receipts:
    """Request ids of recent calls (no audio, no text), newest first, for `ttl` seconds."""

    def __init__(self, ttl: float = 600.0, limit: int = 2000):
        self._items: OrderedDict[str, float] = OrderedDict()
        self._ttl = ttl
        self._limit = limit

    def _prune(self) -> None:
        cutoff = time.time() - self._ttl
        while self._items:
            oldest, created = next(iter(self._items.items()))
            if created >= cutoff and len(self._items) <= self._limit:
                break
            self._items.pop(oldest)

    def add(self, request_id: str) -> None:
        self._items[request_id] = time.time()
        self._prune()

    def remove(self, request_id: str) -> None:
        self._items.pop(request_id, None)

    def page(self, limit: int, offset: int) -> tuple[list[str], int | None]:
        self._prune()
        newest_first = list(reversed(self._items))
        chunk = newest_first[offset : offset + limit]
        more = offset + limit < len(newest_first)
        return chunk, (offset + limit if more else None)


# --- handlers ---------------------------------------------------------------


def _state(request: Request) -> tuple[Settings, Engines, dict[str, Gpu]]:
    state = request.app.state
    return state.settings, state.engines, state.gpus


def _language(value: Any, field: str = "language") -> str:
    if not isinstance(value, str) or value.strip().lower() not in LANGUAGES:
        raise ApiError(400, "bad_language", f"{field} must be one of: {', '.join(LANGUAGES)}.")
    return value.strip().lower()


# Food names and brands the store asks us to listen for (its special_words).
MAX_HINTS = 80


def _hints(value: Any) -> tuple[str, ...]:
    """The store's special_words: a comma-separated list of short words."""
    if not isinstance(value, str):
        return ()
    words: list[str] = []
    for part in value.split(","):
        word = " ".join(part.split())
        if word and len(word) <= 40 and word.isprintable() and word not in words:
            words.append(word)
            if len(words) >= MAX_HINTS:
                break
    return tuple(words)


def _text(value: Any, limit: int) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ApiError(400, "no_text", "text is required.")
    text = value.strip()
    if len(text) > limit:
        raise ApiError(413, "text_too_long", f"text must be at most {limit} characters.")
    return text


async def _json(request: Request) -> dict[str, Any]:
    if "application/json" not in request.headers.get("content-type", ""):
        raise ApiError(415, "json_only", "Send JSON (Content-Type: application/json).")
    try:
        body = await request.json()
    except (ValueError, UnicodeDecodeError):
        raise ApiError(400, "bad_json", "The body is not valid JSON.") from None
    if not isinstance(body, dict):
        raise ApiError(400, "bad_json", "The body must be a JSON object.")
    return body


def _done(task: str, request_id: str, started: float, **fields: Any) -> None:
    detail = " ".join(f"{k}={v}" for k, v in fields.items())
    log.info("%s %s %.0fms %s", task, request_id[:8], (time.monotonic() - started) * 1000, detail)


async def health(request: Request) -> JSONResponse:
    ready = getattr(request.app.state, "engines", None) is not None
    return JSONResponse({"status": "ok" if ready else "loading"}, status_code=200 if ready else 503)


async def status(request: Request) -> JSONResponse:
    _, engines, gpus = _state(request)
    return JSONResponse(
        {
            "asr": engines.asr.name,
            "mt": engines.mt.name,
            "tts": engines.tts.name,
            "device": engines.device,
            "languages": list(LANGUAGES),
            "busy": {task: gpu.busy for task, gpu in gpus.items()},
            "uptime_s": round(time.time() - request.app.state.started_at),
        }
    )


async def transcriptions(request: Request) -> JSONResponse:
    settings, engines, gpus = _state(request)
    request_id = _new_id()
    started = time.monotonic()
    async with request.form(max_files=1, max_fields=8, max_part_size=64 * 1024) as form:
        upload = form.get("content")
        if not isinstance(upload, UploadFile):
            raise ApiError(400, "no_audio", "Send the recording as the file field 'content'.")
        language = _language(form.get("language"))
        hints = _hints(form.get("special_words"))
        data = await upload.read()

    try:
        samples, rate = read_wav(data)
        seconds = check_clip(
            samples,
            rate,
            min_seconds=settings.min_audio_seconds,
            max_seconds=settings.max_audio_seconds,
            silent_peak=settings.silent_peak,
        )
    except AudioError as err:
        raise ApiError(err.status, err.code, err.message) from None
    samples = resample(samples, rate)

    text = await gpus["asr"].run(engines.asr.transcribe, samples, 16_000, language, hints)
    request.app.state.receipts.add(request_id)
    _done("listen", request_id, started, lang=language, audio_s=f"{seconds:.1f}", hints=len(hints), words=len(text.split()))
    return JSONResponse(
        {"request_id": request_id, "text": text, "language": language, "duration": round(seconds, 2)},
        headers={"x-request-id": request_id},
    )


async def translate(request: Request) -> JSONResponse:
    settings, engines, gpus = _state(request)
    request_id = _new_id()
    started = time.monotonic()
    body = await _json(request)
    text = _text(body.get("text"), settings.max_translate_chars)
    source = _language(body.get("source"), "source")
    target = _language(body.get("target"), "target")
    if source == target:
        out = text
    else:
        out = (await gpus["mt"].run(engines.mt.translate, [text], source, target))[0]
    _done("translate", request_id, started, pair=f"{source}>{target}", chars_in=len(text), chars_out=len(out))
    return JSONResponse(
        {"request_id": request_id, "text": out, "source": source, "target": target},
        headers={"x-request-id": request_id},
    )


async def speech(request: Request) -> Response:
    settings, engines, gpus = _state(request)
    request_id = _new_id()
    started = time.monotonic()
    body = await _json(request)
    text = _text(body.get("text"), settings.max_speech_chars)
    language = _language(body.get("language"))
    fmt = body.get("format", "mp3")
    if fmt not in ("mp3", "wav"):
        raise ApiError(400, "bad_format", "format must be mp3 or wav.")
    bitrate = body.get("bitrate", "64k")
    if fmt == "mp3" and bitrate not in MP3_BITRATES:
        raise ApiError(400, "bad_bitrate", f"bitrate must be one of: {', '.join(MP3_BITRATES)}.")
    # body["voice"] (Spitch's voice names) is accepted and not used: the voice
    # for each language is set on this server (TTS_VOICE_EN … TTS_VOICE_IG).

    samples = await gpus["tts"].run(engines.tts.synthesize, text, language)
    if len(samples) == 0:
        raise ApiError(422, "nothing_to_say", "There were no words to read out.")
    rate = engines.tts.sample_rate
    if fmt == "mp3":
        audio = await run_in_threadpool(encode_mp3, samples, rate, bitrate)
        media = "audio/mpeg"
    else:
        audio = encode_wav(samples, rate)
        media = "audio/wav"
    request.app.state.receipts.add(request_id)
    _done("speak", request_id, started, lang=language, chars=len(text), audio_s=f"{len(samples) / rate:.1f}", bytes=len(audio))
    return Response(audio, media_type=media, headers={"x-request-id": request_id, "cache-control": "no-store"})


async def list_files(request: Request) -> JSONResponse:
    try:
        limit = min(max(int(request.query_params.get("limit", "50")), 1), 100)
        offset = max(int(request.query_params.get("cursor") or "0"), 0)
    except ValueError:
        raise ApiError(400, "bad_request", "limit and cursor must be numbers.") from None
    ids, next_offset = request.app.state.receipts.page(limit, offset)
    return JSONResponse(
        {
            "items": [{"file_id": i, "request_id": i} for i in ids],
            "next_cursor": str(next_offset) if next_offset is not None else None,
        }
    )


async def delete_file(request: Request) -> Response:
    # Idempotent: deleting a receipt that has gone already is not an error.
    request.app.state.receipts.remove(request.path_params["file_id"])
    return Response(status_code=204)


# --- errors -----------------------------------------------------------------


async def _api_error(request: Request, exc: Exception) -> Response:
    assert isinstance(exc, ApiError)
    headers = {"Retry-After": "3"} if exc.status == 429 else None
    return _error(exc.status, exc.code, exc.message, headers)


async def _http_error(request: Request, exc: Exception) -> Response:
    assert isinstance(exc, HTTPException)
    if exc.status_code in (204, 304):
        return Response(status_code=exc.status_code)
    code = {400: "bad_request", 404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "error")
    return _error(exc.status_code, code, str(exc.detail))


async def _crash(request: Request, exc: Exception) -> Response:
    log.exception("unhandled error on %s %s", request.method, request.url.path)
    return _error(500, "server_error", "Something went wrong on the voice server.")


# --- the app ----------------------------------------------------------------


def create_app(settings: Settings, engines: Engines | None = None) -> Starlette:
    """`engines` is for tests; without it the models load at startup (minutes, the first time)."""

    @asynccontextmanager
    async def lifespan(app: Starlette):
        app.state.gpus = {task: Gpu(settings.busy_wait_seconds) for task in ("asr", "mt", "tts")}
        app.state.receipts = Receipts()
        app.state.engines = engines if engines is not None else await run_in_threadpool(load_engines, settings)
        app.state.started_at = time.time()
        yield

    routes = [
        Route("/health", health, methods=["GET"]),
        Route("/v1/status", status, methods=["GET"]),
        Route("/v1/transcriptions", transcriptions, methods=["POST"]),
        Route("/v1/translate", translate, methods=["POST"]),
        Route("/v1/speech", speech, methods=["POST"]),
        Route("/v1/files", list_files, methods=["GET"]),
        Route("/v1/files/{file_id}", delete_file, methods=["DELETE"]),
    ]
    handlers: dict[Any, Callable[[Request, Exception], Awaitable[Response]]] = {
        ApiError: _api_error,
        HTTPException: _http_error,
        Exception: _crash,
    }
    app = Starlette(
        routes=routes,
        middleware=[Middleware(Guard, settings=settings)],
        exception_handlers=handlers,
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.engines = None
    return app
