import { after, NextResponse } from "next/server";
import { assistantGate, voiceAllowance } from "@/lib/ai/gate";
import { countToday, GUEST_VOICE_COOKIE, guestIdFrom, newGuestId, recordAiRequest } from "@/lib/ai/ledger";
import {
  cleanSpeech,
  forgetFiles,
  speechConfig,
  speechErrorCode,
  speechErrorMessage,
  speechHints,
  transcribe,
  translate,
  voiceAvailable,
  voiceBudgetLeft,
  voiceGuestLimit,
} from "@/lib/ai/speech";
import { isVoiceLanguage, VOICE_MAX_SECONDS } from "@/lib/ai/voice-languages";
import { readCatalogue } from "@/lib/catalogue";
import { parseWav, wavPeak } from "@/lib/wav";
import type { VoiceResponse } from "@/lib/ai/types";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/assistant/voice: a shopper speaks to the assistant.
 *
 * multipart/form-data: `audio` (a 16-bit PCM WAV, which the browser makes from
 * its recording; see src/lib/record-voice.ts) and `language` (en, ha, yo, ig).
 * Answers with their words and, for Hausa, Yorùbá and Igbo, the same words in
 * English. The browser then asks /api/assistant/choose as if they had typed.
 *
 * The clip is measured here before Spitch is paid to hear it: not a WAV, over
 * 30 seconds, under half a second, or silent, and it is refused for free. The
 * recording is never stored; the copy Spitch keeps is deleted after the
 * answer goes. The ledger keeps the language and the clip's length, never the
 * words. 404 while voice or the assistant is off.
 */
const MAX_BYTES = 2 * 1024 * 1024;
const MIN_SECONDS = 0.6;
/** Loudest sample below this (about -40 dB) is a silent clip. */
const SILENT_PEAK = 0.01;
/** What /api/assistant/choose accepts as the shopper's words. */
const TEXT_MAX = 400;

const fail = (status: number, error: string) => NextResponse.json({ success: false, error }, { status });

/**
 * GET: may this shopper speak? `{ signedIn, left, limit }`; `left` is a guest's
 * spoken questions left today (null when signed in). The panel asks before it
 * opens the microphone, so a guest isn't asked to speak only to be turned away.
 */
export async function GET(request: Request) {
  if (!(await voiceAvailable())) return fail(404, "Voice isn't available right now.");
  // A guest's browser gets its own id, so their free questions are theirs (see GUEST_VOICE_COOKIE).
  const known = guestIdFrom(request);
  const guestId = known ?? newGuestId();
  const data = await voiceAllowance(request, guestId);
  const res = NextResponse.json({ success: true, data });
  if (!known && !data.signedIn) {
    res.cookies.set(GUEST_VOICE_COOKIE, guestId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/assistant",
      maxAge: 365 * 24 * 60 * 60,
    });
  }
  return res;
}

export async function POST(request: Request) {
  const speech = speechConfig();
  if (!speech) return fail(404, "Voice isn't available right now.");
  const gate = await assistantGate(request, "voice");
  if (!gate.ok) return gate.response;
  if (!(await voiceBudgetLeft(speech))) return fail(429, "Voice is very busy today. Please type instead.");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "We didn't get a recording. Try again.");
  }
  const language = form.get("language");
  const audio = form.get("audio");
  if (!isVoiceLanguage(language)) return fail(400, "Choose the language you'll speak in.");
  if (!(audio instanceof File) || audio.size === 0) return fail(400, "We didn't get a recording. Try again.");
  if (audio.size > MAX_BYTES) return fail(413, `That recording is too long. Keep it under ${VOICE_MAX_SECONDS} seconds.`);

  const bytes = new Uint8Array(await audio.arrayBuffer());
  const wav = parseWav(bytes);
  if (!wav) return fail(415, "We couldn't play that recording. Try again.");
  if (wav.seconds > VOICE_MAX_SECONDS + 2) return fail(413, `That recording is too long. Keep it under ${VOICE_MAX_SECONDS} seconds.`);
  if (wav.seconds < MIN_SECONDS) return fail(422, "That was very short. Tap the microphone and say a little more.");
  if (wavPeak(bytes, wav) < SILENT_PEAK) return fail(422, "We couldn't hear anything. Check your microphone, or type instead.");

  const started = Date.now();
  const requestIds: (string | null)[] = [];
  after(() => forgetFiles(speech, requestIds));

  let heard = "";
  let english: string | null = null;
  let failure: unknown = null;
  let translationFailed = false;
  try {
    const catalogue = await readCatalogue();
    const result = await transcribe(speech, { wav: bytes, language, hints: speechHints(catalogue.items) });
    requestIds.push(result.requestId);
    heard = cleanSpeech(result.text, TEXT_MAX);
    if (heard && language !== "en") {
      try {
        english = cleanSpeech(await translate(speech, heard, language, "en"), TEXT_MAX) || null;
      } catch (err) {
        // Keep the words: the assistant can still try them as they are.
        translationFailed = true;
        failure = err;
      }
    }
  } catch (err) {
    failure = err;
  }

  await recordAiRequest({
    task: "voice",
    userId: gate.userId,
    clientKey: gate.clientKey,
    model: "spitch",
    ok: Boolean(heard),
    usedFallback: translationFailed,
    errorCode: failure ? speechErrorCode(failure) : heard ? null : "no_words",
    latencyMs: Date.now() - started,
    // The language and the length of the clip. Never what was said.
    result: {
      language,
      seconds: Math.round(wav.seconds * 10) / 10,
      translated: Boolean(english),
      words: heard ? heard.split(" ").length : 0,
    },
  });

  if (!heard) {
    if (failure) {
      const { status, error } = speechErrorMessage(failure, "hear");
      return fail(status, error);
    }
    return fail(422, "We couldn't make out any words. Try again, a little closer to the phone.");
  }

  const left = gate.userId ? null : Math.max(0, voiceGuestLimit() - (await countToday(gate.clientKey, "voice", true)));
  const data: VoiceResponse = { heard, english, language, seconds: Math.round(wav.seconds * 10) / 10, left };
  return NextResponse.json({ success: true, data });
}
