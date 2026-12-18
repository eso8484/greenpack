"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconMic, IconSpeaker, IconSpinner, IconStop } from "@/components/packages/icons";
import type { SpeakResponse, VoiceAllowance, VoiceResponse } from "@/lib/ai/types";
import {
  isVoiceLanguage,
  VOICE_LANGUAGES,
  VOICE_MAX_SECONDS,
  voiceLanguageLabel,
  type VoiceLanguage,
} from "@/lib/ai/voice-languages";
import { btnPrimary } from "@/components/packages/styles";
import { newAudioContext, recordingToWav } from "@/lib/record-voice";

const LANGUAGE_KEY = "gp-voice-language";

/** The language this shopper spoke in last time; English or Pidgin the first time. */
export function savedVoiceLanguage(): VoiceLanguage {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_KEY);
    return isVoiceLanguage(saved) ? saved : "en";
  } catch {
    return "en";
  }
}

export function saveVoiceLanguage(language: VoiceLanguage) {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Private browsing: they choose again next time.
  }
}

/** A problem worth telling the shopper in these words (anything else gets a general message). */
class VoiceProblem extends Error {}

// May this shopper speak? Asked once a page, then kept up to date from each
// answer. A guest gets a few spoken questions a day (VOICE_GUEST_LIMIT), then
// signs in; `left` is null for a signed-in shopper.
let allowance: Promise<VoiceAllowance | null> | null = null;
function loadAllowance(): Promise<VoiceAllowance | null> {
  allowance ??= fetch("/api/assistant/voice", { headers: { Accept: "application/json" } })
    .then(async (res) => ((await res.json().catch(() => null)) as { data?: VoiceAllowance } | null)?.data ?? null)
    .catch(() => null);
  return allowance;
}
function updateAllowance(left: number) {
  const before = allowance;
  allowance = (before ?? Promise.resolve(null)).then((a) => (a && !a.signedIn ? { ...a, left } : a));
}

/** Sign in, then come back to this page with the voice panel open (see HeroAssistant). */
function signInToTalk() {
  const back = `${window.location.pathname}?ask=voice`;
  // A full page load on purpose: signing in sets cookies the next page must see.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?redirect=${encodeURIComponent(back)}`);
}

/** True while the microphone is on: a reply that arrives then waits instead of playing over it. */
let recordingNow = false;

const GENERAL_PROBLEM = "We couldn't hear that just now. Try again, or type instead.";

function micMessage(err: unknown): string {
  // Not always a DOMException (OverconstrainedError wasn't, in older Chrome): read the name off any error.
  const name = typeof err === "object" && err !== null && "name" in err ? String(err.name) : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Your browser didn't let us use the microphone. Allow it for this site (tap the icon beside the web address), or type instead.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "We couldn't find a microphone on this device. Please type instead.";
  if (name === "NotReadableError") return "Another app is using the microphone. Close it and try again.";
  return "We couldn't start the microphone. Please type instead.";
}

const clock = (s: number) => `0:${String(Math.min(59, Math.floor(s))).padStart(2, "0")}`;

interface Recording {
  recorder: MediaRecorder;
  stream: MediaStream;
  meter: AudioContext | null;
  frame: number;
  timer: number;
  chunks: Blob[];
  started: number;
  cancelled: boolean;
}

/** Microphone off, meter off. */
function release(rec: Recording) {
  recordingNow = false;
  cancelAnimationFrame(rec.frame);
  window.clearInterval(rec.timer);
  rec.stream.getTracks().forEach((track) => track.stop());
  void rec.meter?.close().catch(() => {});
}

type Phase = "idle" | "starting" | "recording" | "sending";

/**
 * Speak to the assistant. One tap starts the microphone, a second sends what
 * was said; it also stops by itself at 30 seconds. The recording becomes a WAV
 * in the browser and goes to /api/assistant/voice, which answers with the words
 * (and, for Hausa, Yorùbá and Igbo, the same words in English). Nothing is
 * recorded until the shopper taps, and leaving turns the microphone off.
 *
 * `panel` is the first question, with the language choice; `inline` answers a
 * follow-up in the language already chosen.
 */
export default function VoiceRecorder({
  language,
  onLanguageChange,
  onHeard,
  onCancel,
  variant = "panel",
}: {
  language: VoiceLanguage;
  onLanguageChange?: (language: VoiceLanguage) => void;
  onHeard: (heard: VoiceResponse) => void;
  onCancel?: () => void;
  variant?: "panel" | "inline";
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [quota, setQuota] = useState<VoiceAllowance | null>(null);
  useEffect(() => {
    let alive = true;
    void loadAllowance().then((a) => alive && setQuota(a));
    return () => {
      alive = false;
    };
  }, []);
  const usedUp = Boolean(quota && !quota.signedIn && quota.left === 0);
  const ids = useId();
  const ring = useRef<HTMLSpanElement>(null);
  const live = useRef<Recording | null>(null);
  const upload = useRef<AbortController | null>(null);
  const heardRef = useRef(onHeard);
  useEffect(() => {
    heardRef.current = onHeard;
  });

  // Closing the dialog, or switching to typing, turns the microphone off.
  useEffect(
    () => () => {
      const rec = live.current;
      if (rec) {
        rec.cancelled = true;
        release(rec);
        if (rec.recorder.state !== "inactive") rec.recorder.stop();
      }
      upload.current?.abort();
    },
    []
  );

  const finish = async (rec: Recording) => {
    release(rec);
    if (ring.current) ring.current.style.transform = "";
    if (live.current === rec) live.current = null;
    if (rec.cancelled) return;

    setPhase("sending");
    const controller = new AbortController();
    upload.current = controller;
    try {
      let clip: Awaited<ReturnType<typeof recordingToWav>>;
      try {
        clip = await recordingToWav(new Blob(rec.chunks, { type: rec.recorder.mimeType || "audio/webm" }));
      } catch {
        throw new VoiceProblem("We couldn't use that recording. Try again.");
      }
      if (clip.seconds < 0.6) throw new VoiceProblem("That was very short. Tap the microphone and say a little more.");
      if (clip.peak < 0.01) throw new VoiceProblem("We couldn't hear anything. Check your microphone, or type instead.");

      const body = new FormData();
      body.set("audio", clip.wav, "voice.wav");
      body.set("language", language);
      const res = await fetch("/api/assistant/voice", { method: "POST", body, signal: controller.signal });
      const json = (await res.json().catch(() => null)) as
        | { success?: boolean; error?: string; signIn?: boolean; data?: VoiceResponse }
        | null;
      if (json?.signIn) {
        // A guest's spoken questions ran out (another tab, or since the panel opened).
        updateAllowance(0);
        setQuota((q) => (q ? { ...q, left: 0 } : { signedIn: false, left: 0, limit: 0 }));
        setPhase("idle");
        return;
      }
      if (!res.ok || !json?.success || !json.data) throw new VoiceProblem(json?.error || GENERAL_PROBLEM);
      const left = json.data.left;
      if (typeof left === "number") {
        updateAllowance(left);
        setQuota((q) => (q ? { ...q, left } : q));
      }
      setPhase("idle");
      heardRef.current(json.data);
    } catch (err) {
      if (controller.signal.aborted) return;
      setPhase("idle");
      setError(err instanceof VoiceProblem ? err.message : GENERAL_PROBLEM);
    } finally {
      if (upload.current === controller) upload.current = null;
    }
  };

  const start = async () => {
    if (phase !== "idle") return;
    // A reply being read out would be recorded too.
    nowPlaying?.pause();
    setError(null);
    setPhase("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      setPhase("idle");
      setError(micMessage(err));
      return;
    }
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setPhase("idle");
      setError("This browser can't record audio. Please type instead.");
      return;
    }

    const rec: Recording = { recorder, stream, meter: null, frame: 0, timer: 0, chunks: [], started: performance.now(), cancelled: false };
    live.current = rec;

    // The ring around the button moves with the voice, so the shopper can see they are heard.
    const meter = newAudioContext();
    if (meter) {
      rec.meter = meter;
      const analyser = meter.createAnalyser();
      analyser.fftSize = 512;
      meter.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const draw = () => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i++) {
          const v = (samples[i] - 128) / 128;
          sum += v * v;
        }
        const level = Math.min(1, Math.sqrt(sum / samples.length) * 5);
        if (ring.current) ring.current.style.transform = `scale(${1 + level * 0.5})`;
        rec.frame = requestAnimationFrame(draw);
      };
      rec.frame = requestAnimationFrame(draw);
    }

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) rec.chunks.push(e.data);
    };
    recorder.onstop = () => void finish(rec);
    recorder.start(250);
    rec.timer = window.setInterval(() => {
      const elapsed = (performance.now() - rec.started) / 1000;
      setSeconds(elapsed);
      if (elapsed >= VOICE_MAX_SECONDS && recorder.state === "recording") recorder.stop();
    }, 200);
    setSeconds(0);
    recordingNow = true;
    setPhase("recording");
  };

  const stop = () => {
    const rec = live.current;
    if (rec && rec.recorder.state === "recording") rec.recorder.stop();
  };

  const cancel = () => {
    const rec = live.current;
    if (rec) {
      rec.cancelled = true;
      release(rec);
      if (rec.recorder.state !== "inactive") rec.recorder.stop();
      live.current = null;
    }
    if (ring.current) ring.current.style.transform = "";
    upload.current?.abort();
    setPhase("idle");
    onCancel?.();
  };

  const recording = phase === "recording";
  const waiting = phase === "starting" || phase === "sending";
  const status =
    phase === "recording"
      ? `Listening… ${clock(seconds)}`
      : phase === "sending"
        ? "Turning your words into text…"
        : phase === "starting"
          ? "Starting the microphone…"
          : variant === "panel"
            ? "Tap the microphone and speak"
            : "Tap the microphone and answer";
  const large = variant === "panel";

  const micButton = (
    <button
      type="button"
      onClick={recording ? stop : () => void start()}
      disabled={waiting}
      aria-label={recording ? "Stop and send" : `Start speaking in ${voiceLanguageLabel(language)}`}
      aria-describedby={`${ids}-status`}
      data-autofocus={large ? true : undefined}
      className={`relative grid shrink-0 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold/60 disabled:cursor-wait ${
        large ? "h-24 w-24" : "h-14 w-14"
      } ${recording ? "bg-gold text-forest-950" : "bg-forest text-gold hover:bg-forest-800 dark:bg-ivory dark:text-forest-950"}`}
    >
      <span
        ref={ring}
        aria-hidden
        className={`pointer-events-none absolute inset-0 rounded-full bg-gold/40 transition-[transform,opacity] duration-100 ${recording ? "opacity-100" : "opacity-0"}`}
      />
      <span className="relative">
        {waiting ? (
          <IconSpinner className={large ? "h-8 w-8" : "h-5 w-5"} />
        ) : recording ? (
          <IconStop className={large ? "h-9 w-9" : "h-5 w-5"} />
        ) : (
          <IconMic className={large ? "h-10 w-10" : "h-6 w-6"} strokeWidth={1.8} />
        )}
      </span>
    </button>
  );

  // A guest's spoken questions for today are used: ask them to sign in instead of opening the microphone.
  if (usedUp) {
    return (
      <div
        className={`rounded-xl bg-white p-4 text-center ring-1 ring-forest/10 dark:bg-forest-900 dark:ring-white/10 ${
          variant === "panel" ? "mx-auto max-w-md" : ""
        }`}
      >
        <p className="font-semibold text-forest dark:text-ivory">You&apos;ve used today&apos;s free spoken questions</p>
        <p className="mt-1 text-sm leading-relaxed text-ink-muted dark:text-ivory/65">
          Sign in to keep talking to the assistant. It&apos;s free, and you&apos;ll come straight back here.
        </p>
        <div className="mt-3 flex flex-col items-center justify-center gap-2 sm:flex-row">
          <button type="button" onClick={signInToTalk} className={btnPrimary}>
            Sign in to keep talking
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-full px-4 text-sm font-medium text-ink-muted hover:text-forest dark:text-ivory/60 dark:hover:text-ivory"
            >
              Type instead
            </button>
          )}
        </div>
      </div>
    );
  }

  /** For a guest: how many spoken questions are left today, and the way to more. */
  const guestNote =
    quota && !quota.signedIn && typeof quota.left === "number" ? (
      <p className="text-xs text-ink-muted dark:text-ivory/55">
        {quota.left} free spoken {quota.left === 1 ? "question" : "questions"} left today ·{" "}
        <button
          type="button"
          onClick={signInToTalk}
          className="font-semibold text-forest underline underline-offset-2 hover:text-forest-800 dark:text-ivory"
        >
          Sign in for more
        </button>
      </p>
    ) : null;

  if (variant === "inline") {
    return (
      <div className="rounded-xl bg-white p-3 ring-1 ring-forest/10 dark:bg-forest-900 dark:ring-white/10">
        <div className="flex items-center gap-3">
          {micButton}
          <div className="min-w-0 flex-1">
            <p id={`${ids}-status`} aria-live="polite" className="text-[15px] font-semibold text-forest dark:text-ivory">
              {status}
            </p>
            <p className="text-xs text-ink-muted dark:text-ivory/55">
              In{" "}
              {onLanguageChange ? (
                <span className="relative inline-flex items-center">
                  <select
                    value={language}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (isVoiceLanguage(next)) onLanguageChange(next);
                    }}
                    disabled={recording || waiting}
                    aria-label="The language you'll speak in"
                    className="-my-2 cursor-pointer appearance-none rounded bg-transparent py-2 pr-4 font-semibold text-forest underline decoration-dotted underline-offset-2 [field-sizing:content] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:cursor-not-allowed dark:text-ivory"
                  >
                    {VOICE_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <svg aria-hidden viewBox="0 0 12 12" className="pointer-events-none absolute right-0 h-3 w-3 text-forest dark:text-ivory">
                    <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              ) : (
                voiceLanguageLabel(language)
              )}{" "}
              · up to {VOICE_MAX_SECONDS} seconds
            </p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-forest/10 pt-1 dark:border-white/10">
          <div className="min-w-0">{guestNote}</div>
          <button
            type="button"
            onClick={cancel}
            className="min-h-[44px] shrink-0 rounded-full px-3 text-sm font-medium text-ink-muted hover:text-forest dark:text-ivory/60 dark:hover:text-ivory"
          >
            {recording ? "Cancel" : "Type instead"}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center">
      <p className="font-display text-[1.4rem] leading-tight text-forest dark:text-ivory">Tell us who you&apos;re feeding</p>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted dark:text-ivory/65">
        For example: &ldquo;We&apos;re five at home and we don&apos;t eat beans.&rdquo; Speak in the language you&apos;re
        most at home in.
      </p>

      <fieldset className="mt-5 w-full sm:w-auto" disabled={recording || waiting}>
        <legend className="sr-only">The language you&apos;ll speak in</legend>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-center">
          {VOICE_LANGUAGES.map((l) => (
            <label
              key={l.code}
              className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-4 text-sm font-medium ring-1 transition-colors focus-within:ring-2 focus-within:ring-gold ${
                language === l.code
                  ? "bg-forest text-ivory ring-forest dark:bg-ivory dark:text-forest-950 dark:ring-ivory"
                  : "bg-white text-forest ring-forest/20 hover:ring-forest/40 dark:bg-forest-900 dark:text-ivory dark:ring-white/20"
              }`}
            >
              <input
                type="radio"
                name={`${ids}-language`}
                value={l.code}
                checked={language === l.code}
                onChange={() => onLanguageChange?.(l.code)}
                className="sr-only"
              />
              <span lang={l.code}>{l.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-7">{micButton}</div>
      <p id={`${ids}-status`} aria-live="polite" className="mt-4 text-sm font-semibold text-forest dark:text-ivory">
        {status}
      </p>
      {!recording && guestNote && <div className="mt-1.5">{guestNote}</div>}
      {recording && (
        <>
          <p className="mt-1 text-xs text-ink-muted dark:text-ivory/55">
            Tap again when you&apos;re done. It stops by itself at {clock(VOICE_MAX_SECONDS)}.
          </p>
          <button
            type="button"
            onClick={cancel}
            className="mt-2 min-h-[44px] rounded-full px-4 text-sm font-medium text-ink-muted underline-offset-4 hover:text-forest hover:underline dark:text-ivory/60"
          >
            Cancel
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 max-w-md text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <p className="mt-6 max-w-md text-[11px] leading-relaxed text-ink-muted dark:text-ivory/50">
        Your recording is turned into text by our speech service, then deleted. We never keep it.
      </p>
    </div>
  );
}

/** What the shopper said, as their message: their own words, and the English the assistant read. */
export function Heard({ heard }: { heard: VoiceResponse }) {
  return (
    <>
      <span className="flex items-start gap-2">
        <IconMic className="mt-[5px] h-3.5 w-3.5 shrink-0 opacity-70" />
        <span lang={heard.language}>{heard.heard}</span>
      </span>
      {heard.english && (
        <span className="mt-1.5 block border-t border-white/20 pt-1.5 text-[13px] opacity-80 dark:border-forest/20">
          In English: {heard.english}
        </span>
      )}
    </>
  );
}

// One request per reply, however often the bubble re-renders (and React's dev double effects).
const spokenReplies = new Map<string, Promise<SpeakResponse>>();
/** The reply being read out, if any: the microphone stops it before it listens. */
let nowPlaying: HTMLAudioElement | null = null;
/**
 * Replies already played once by themselves. Shown again (after "Say it again",
 * or any re-render that mounts the bubble anew) they wait for a tap: an answer
 * that starts over by itself sounds like the assistant repeating itself.
 */
const autoPlayed = new Set<string>();

function fetchSpoken(speech: { text: string; token: string }, language: VoiceLanguage): Promise<SpeakResponse> {
  const key = `${language}|${speech.token}`;
  let pending = spokenReplies.get(key);
  if (!pending) {
    pending = fetch("/api/assistant/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...speech, language }),
    }).then(async (res) => {
      const json = (await res.json().catch(() => null)) as { success?: boolean; data?: SpeakResponse } | null;
      if (!res.ok || !json?.success || !json.data) throw new Error("not read out");
      return json.data;
    });
    spokenReplies.set(key, pending);
    pending.catch(() => spokenReplies.delete(key));
  }
  return pending;
}

/**
 * The assistant answers out loud, in the language the shopper spoke: the reply
 * (translated for Hausa, Yorùbá and Igbo) plays as soon as it is ready, with a
 * button to stop it or hear it again. A browser that won't play sound without a
 * tap just shows the button.
 */
export function SpokenReply({ speech, language }: { speech: { text: string; token: string }; language: VoiceLanguage }) {
  const [state, setState] = useState<"loading" | "ready" | "playing" | "failed">("loading");
  const [said, setSaid] = useState<string | null>(null);
  /** Played at least once: the button then offers to play it again. */
  const [played, setPlayed] = useState(false);
  const player = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    let audio: HTMLAudioElement | null = null;
    fetchSpoken(speech, language)
      .then((data) => {
        if (!alive) return;
        const bytes = Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0));
        url = URL.createObjectURL(new Blob([bytes], { type: data.mime }));
        const sound = new Audio(url);
        audio = sound;
        sound.onplay = () => {
          nowPlaying = sound;
          if (alive) {
            setState("playing");
            setPlayed(true);
          }
        };
        sound.onpause = () => alive && setState("ready");
        sound.onended = () => alive && setState("ready");
        player.current = sound;
        setSaid(data.text);
        setState("ready");
        // Once, and not over the shopper's own voice: otherwise it waits for a tap.
        const key = `${language}|${speech.token}`;
        if (autoPlayed.has(key)) {
          setPlayed(true);
        } else if (!recordingNow) {
          autoPlayed.add(key);
          void sound.play().catch(() => autoPlayed.delete(key));
        }
      })
      .catch(() => {
        if (alive) setState("failed");
      });
    return () => {
      alive = false;
      audio?.pause();
      if (audio && nowPlaying === audio) nowPlaying = null;
      if (url) URL.revokeObjectURL(url);
      player.current = null;
    };
  }, [speech, language]);

  const toggle = () => {
    const audio = player.current;
    if (!audio) return;
    if (audio.paused) {
      if (audio.ended) audio.currentTime = 0;
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  if (state === "failed") {
    return <p className="mt-2 text-xs text-ink-muted dark:text-ivory/55">We couldn&apos;t read this out just now.</p>;
  }

  return (
    <div className="mt-3 border-t border-forest/10 pt-3 dark:border-white/10">
      {said && language !== "en" && (
        <p lang={language} className="mb-2 text-[15px] leading-relaxed text-forest dark:text-ivory">
          {said}
        </p>
      )}
      <button
        type="button"
        onClick={toggle}
        disabled={state === "loading"}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-forest/[0.06] px-3.5 text-sm font-semibold text-forest ring-1 ring-forest/10 transition-colors hover:bg-forest/[0.1] disabled:cursor-wait disabled:opacity-70 dark:bg-white/[0.06] dark:text-ivory dark:ring-white/10"
      >
        {state === "loading" ? (
          <>
            <IconSpinner className="h-4 w-4" /> Preparing the spoken answer…
          </>
        ) : state === "playing" ? (
          <>
            <SpeakingBars /> Speaking · Stop
          </>
        ) : (
          <>
            <IconSpeaker className="h-4 w-4" /> {played ? "Play again" : "Listen"}
            {language !== "en" ? ` in ${voiceLanguageLabel(language)}` : ""}
          </>
        )}
      </button>
    </div>
  );
}

/** Three bars that move while the answer is being read out. */
function SpeakingBars() {
  return (
    <span aria-hidden className="inline-flex h-4 w-4 items-end justify-center gap-[2px]">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="w-[3px] animate-pulse rounded-full bg-current"
          style={{ height: delay === 150 ? "100%" : "60%", animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}
