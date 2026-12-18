/**
 * Speech: the assistant's ears and voice. Server-only.
 *
 * Spitch (spitch.app, a Nigerian speech company) turns a shopper's recording
 * into words in English, Pidgin, Hausa, Yorùbá or Igbo, translates Hausa,
 * Yorùbá and Igbo into English for the assistant, and reads the assistant's
 * reply back in the shopper's language. Plain HTTP (https://api.spitch.app,
 * bearer key), so there is no SDK to keep up to date.
 *
 *   SPITCH_API_KEY      server-only. Unset = no voice: the microphone doesn't
 *                       render, and /api/assistant/voice and /speak answer 404.
 *   SPITCH_BASE_URL     defaults to https://api.spitch.app.
 *   VOICE_DAILY_LIMIT   listening + speaking calls for the whole store per
 *                       24 h (default 150). Spitch bills per second of audio,
 *                       so this is the ceiling on the voice bill.
 *   VOICE_GUEST_LIMIT   spoken questions a day for a shopper who isn't signed
 *                       in (default 3; 0 = voice for signed-in shoppers only).
 *                       After that the panel asks them to sign in. Signed-in
 *                       shoppers get the assistant's AI_DAILY_LIMIT. Counted per
 *                       browser (a cookie), not per IP: see GUEST_VOICE_COOKIE.
 *   VOICE_GUEST_IP_LIMIT spoken questions a day from guests on one internet
 *                       address together (default 30): the ceiling for a guest
 *                       who keeps clearing the cookie. Mobile networks share
 *                       addresses, so it is well above VOICE_GUEST_LIMIT.
 *
 * Voice feeds the assistant, so it also needs the assistant to be on (the
 * owner's switch and a model): see `voiceAvailable()`.
 *
 * Spitch keeps each uploaded recording and each generated reply in the
 * account's files. Shoppers' voices should not be kept anywhere, so after every
 * call the files it made are deleted (`forgetFiles()`, run after the response
 * has gone, best effort).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CatalogueItem } from "@/types";
import { assistantState } from "./config";
import type { VoiceLanguage } from "./voice-languages";

export interface SpeechConfig {
  apiKey: string;
  baseUrl: string;
  dailyLimit: number;
  timeoutMs: number;
}

export function speechConfig(): SpeechConfig | null {
  const apiKey = process.env.SPITCH_API_KEY?.trim();
  if (!apiKey) return null;
  const limit = Number(process.env.VOICE_DAILY_LIMIT);
  // Per call. The self-hosted server speaks at about 0.06 s a character, so the
  // longest reply (~600 characters, more once translated) needs ~40 s there.
  // At most 55 s: the voice and speak routes stop at 60.
  const timeout = Number(process.env.SPITCH_TIMEOUT_MS);
  return {
    apiKey,
    baseUrl: (process.env.SPITCH_BASE_URL?.trim() || "https://api.spitch.app").replace(/\/+$/, ""),
    dailyLimit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100_000) : 150,
    timeoutMs: Number.isFinite(timeout) && timeout >= 5_000 ? Math.min(Math.round(timeout), 55_000) : 25_000,
  };
}

/**
 * Spoken questions a day for a guest (see VOICE_GUEST_LIMIT). Guests are told
 * apart only by their internet address, and every shopper shares the store's
 * daily voice limit and one GPU, so a guest gets a taste and then signs in.
 */
export function voiceGuestLimit(): number {
  const raw = process.env.VOICE_GUEST_LIMIT;
  const limit = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
  return Number.isInteger(limit) && limit >= 0 ? Math.min(limit, 50) : 3;
}

/** Spoken questions a day from all guests on one internet address (see VOICE_GUEST_IP_LIMIT). */
export function voiceGuestIpLimit(): number {
  const limit = Number(process.env.VOICE_GUEST_IP_LIMIT);
  return Number.isInteger(limit) && limit > 0 ? Math.min(limit, 10_000) : 30;
}

/** Is voice on for shoppers right now? (A key, and the assistant itself on.) */
export async function voiceAvailable(): Promise<boolean> {
  if (!speechConfig()) return false;
  return (await assistantState()).available;
}

/** A failed call to Spitch. `status` is Spitch's HTTP status, or 0 when it couldn't be reached. */
export class SpeechError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "SpeechError";
  }
}

/** A short, log-safe code for the ledger. */
export function speechErrorCode(err: unknown): string {
  if (err instanceof SpeechError) return err.status ? `spitch_${err.status}` : "spitch_unreachable";
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) return "spitch_timeout";
  return "spitch_error";
}

/** What a shopper is told when Spitch fails. Never Spitch's own words. */
export function speechErrorMessage(err: unknown, doing: "hear" | "say"): { status: number; error: string } {
  const status = err instanceof SpeechError ? err.status : 0;
  if (status === 401 || status === 402 || status === 403) {
    // Our key or our credit. The shopper can't fix it, so don't make them try.
    return { status: 503, error: "Voice is resting for now. Please type instead." };
  }
  if (status === 429) return { status: 429, error: "Voice is busy right now. Try again in a moment, or type instead." };
  if (status === 400 || status === 413 || status === 415 || status === 422) {
    return { status: 422, error: doing === "hear" ? "We couldn't use that recording. Try again." : "We couldn't read that out." };
  }
  return {
    status: 502,
    error: doing === "hear" ? "We couldn't hear that just now. Try again, or type instead." : "We couldn't read that out just now.",
  };
}

async function spitch(config: SpeechConfig, path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${config.apiKey}`, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(config.timeoutMs),
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) throw err;
    throw new SpeechError(0, err instanceof Error ? err.message : "unreachable");
  }
  if (!res.ok) {
    // Log Spitch's reason (it never carries the shopper's words); show the shopper our own.
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    console.error(`[speech] ${init.method ?? "GET"} ${path} → ${res.status} ${detail}`);
    throw new SpeechError(res.status, `Spitch answered ${res.status}`);
  }
  return res;
}

/**
 * Words the catalogue knows by other names — "ororo", "elubo", "Indomie",
 * "okporoko" — sent with each recording so Spitch listens for them.
 */
export function speechHints(items: CatalogueItem[], max = 60): string[] {
  const seen = new Set<string>();
  const hints: string[] = [];
  for (const item of items) {
    for (const alias of item.aliases) {
      const word = alias.trim();
      const key = word.toLowerCase();
      if (!word || word.length > 30 || seen.has(key)) continue;
      seen.add(key);
      hints.push(word);
      if (hints.length >= max) return hints;
    }
  }
  return hints;
}

export async function transcribe(
  config: SpeechConfig,
  input: { wav: Uint8Array<ArrayBuffer>; language: VoiceLanguage; hints: string[] }
): Promise<{ text: string; requestId: string | null }> {
  const form = new FormData();
  form.set("content", new Blob([input.wav], { type: "audio/wav" }), "voice.wav");
  form.set("language", input.language);
  if (input.hints.length) form.set("special_words", input.hints.join(","));
  const res = await spitch(config, "/v1/transcriptions", { method: "POST", body: form });
  const json = (await res.json().catch(() => null)) as { request_id?: unknown; text?: unknown } | null;
  return {
    text: typeof json?.text === "string" ? json.text : "",
    requestId: typeof json?.request_id === "string" ? json.request_id : res.headers.get("x-request-id"),
  };
}

export async function translate(config: SpeechConfig, text: string, source: VoiceLanguage, target: VoiceLanguage): Promise<string> {
  const res = await spitch(config, "/v1/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, source, target }),
  });
  const json = (await res.json().catch(() => null)) as { text?: unknown } | null;
  return typeof json?.text === "string" ? json.text.trim() : "";
}

/**
 * Spitch's built-in voices, one per language, all of them made for that
 * language. (Any voice can speak any language; these sound most at home.)
 */
const VOICES: Record<VoiceLanguage, string> = { en: "remi", ha: "amina", yo: "sade", ig: "ngozi" };

export async function synthesize(
  config: SpeechConfig,
  text: string,
  language: VoiceLanguage
): Promise<{ audio: Uint8Array; mime: string; requestId: string | null }> {
  const res = await spitch(config, "/v1/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice: VOICES[language], language, format: "mp3", bitrate: "64k" }),
  });
  const audio = new Uint8Array(await res.arrayBuffer());
  if (audio.length < 256) throw new SpeechError(502, "Spitch sent no audio");
  return { audio, mime: "audio/mpeg", requestId: res.headers.get("x-request-id") };
}

/**
 * Delete the files Spitch kept for these calls: the shopper's recording, and
 * the reply we had read out. Best effort, so a failure is logged and dropped;
 * it runs after the shopper has their answer.
 */
export async function forgetFiles(config: SpeechConfig, requestIds: (string | null)[]): Promise<void> {
  const wanted = new Set(requestIds.filter((id): id is string => Boolean(id)));
  if (wanted.size === 0) return;
  try {
    for (let attempt = 0; attempt < 2 && wanted.size > 0; attempt++) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 2000));
      // A few pages, in case older files were left behind and ours sit past the first.
      let cursor: string | null = null;
      for (let page = 0; page < 4 && wanted.size > 0; page++) {
        const query: string = `/v1/files?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
        const res = await spitch(config, query);
        const json = (await res.json().catch(() => null)) as {
          items?: { file_id?: unknown; request_id?: unknown }[];
          next_cursor?: unknown;
        } | null;
        for (const file of json?.items ?? []) {
          if (typeof file.file_id !== "string" || typeof file.request_id !== "string" || !wanted.has(file.request_id)) continue;
          await spitch(config, `/v1/files/${encodeURIComponent(file.file_id)}`, { method: "DELETE" });
          wanted.delete(file.request_id);
        }
        cursor = typeof json?.next_cursor === "string" && json.next_cursor ? json.next_cursor : null;
        if (!cursor) break;
      }
    }
    if (wanted.size > 0) console.error(`[speech] ${wanted.size} Spitch file(s) not found to delete`);
  } catch (err) {
    console.error("[speech] couldn't delete Spitch files:", err instanceof Error ? err.message : err);
  }
}

/**
 * The store-wide voice ceiling: listening and speaking calls in the last 24 h,
 * counted from the ledger. Fails open on a read error, like the assistant's
 * other caps; the per-person cap and the store's AI ceiling still apply.
 */
export async function voiceBudgetLeft(config: SpeechConfig): Promise<boolean> {
  try {
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const { count, error } = await createAdminClient()
      .from("ai_requests")
      .select("id", { count: "exact", head: true })
      .in("task", ["voice", "speak"])
      .gte("created_at", since);
    if (error) throw error;
    return (count ?? 0) < config.dailyLimit;
  } catch (err) {
    console.error("[speech] voice budget read failed (allowing):", err instanceof Error ? err.message : err);
    return true;
  }
}

/** Plain words: no markup, no control characters, one line, at most `max` characters. */
export function cleanSpeech(text: string, max: number): string {
  return text
    .replace(/[<>`*_#[\]{}]/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/*
 * The reply read aloud must be the assistant's own. The choose route signs the
 * text it returns, and /speak only reads signed text, so the endpoint can't be
 * used to read out anything else on the store's bill.
 */
function tokenKey(): string {
  return process.env.AI_CLIENT_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || "green-pack-delight";
}

export function speakToken(text: string): string {
  return createHmac("sha256", tokenKey()).update(`speak|${text}`).digest("base64url").slice(0, 32);
}

export function speakTokenValid(text: string, token: string): boolean {
  const expected = Buffer.from(speakToken(text));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
