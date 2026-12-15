import { after, NextResponse } from "next/server";
import { z } from "zod";
import { assistantGate } from "@/lib/ai/gate";
import { recordAiRequest } from "@/lib/ai/ledger";
import {
  forgetFiles,
  speakTokenValid,
  speechConfig,
  speechErrorCode,
  speechErrorMessage,
  synthesize,
  translate,
  voiceBudgetLeft,
} from "@/lib/ai/speech";
import { VOICE_LANGUAGE_CODES } from "@/lib/ai/voice-languages";
import type { SpeakResponse } from "@/lib/ai/types";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/assistant/speak: read the assistant's reply aloud, in the
 * language the shopper spoke.
 *
 * Body: `text` and `token`, exactly as /api/assistant/choose returned them in
 * `speech` (the token is the server's signature on the text, so nothing else
 * can be read out on the store's bill), and `language`. Hausa, Yorùbá and Igbo
 * replies are translated first. Answers with what was read out and the audio
 * (MP3, base64). The copy Spitch keeps is deleted afterwards. 404 while voice or
 * the assistant is off.
 */
const SpeakSchema = z.object({
  text: z.string().trim().min(1).max(700),
  token: z.string().min(16).max(64),
  language: z.enum(VOICE_LANGUAGE_CODES),
});

const fail = (status: number, error: string) => NextResponse.json({ success: false, error }, { status });

export async function POST(request: Request) {
  const speech = speechConfig();
  if (!speech) return fail(404, "Voice isn't available right now.");
  const gate = await assistantGate(request, "speak");
  if (!gate.ok) return gate.response;

  const parsed = SpeakSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Nothing to read out.");
  const { text, token, language } = parsed.data;
  if (!speakTokenValid(text, token)) return fail(403, "We can only read out the assistant's own replies.");
  if (!(await voiceBudgetLeft(speech))) return fail(429, "Voice is very busy today.");

  const started = Date.now();
  const requestIds: (string | null)[] = [];
  after(() => forgetFiles(speech, requestIds));

  try {
    const spoken = language === "en" ? text : await translate(speech, text, "en", language);
    if (!spoken) throw new Error("empty translation");
    const out = await synthesize(speech, spoken, language);
    requestIds.push(out.requestId);
    await recordAiRequest({
      task: "speak",
      userId: gate.userId,
      clientKey: gate.clientKey,
      model: "spitch",
      ok: true,
      usedFallback: false,
      latencyMs: Date.now() - started,
      result: { language, characters: spoken.length, translated: language !== "en" },
    });
    const data: SpeakResponse = { text: spoken, audio: Buffer.from(out.audio).toString("base64"), mime: out.mime };
    return NextResponse.json({ success: true, data });
  } catch (err) {
    await recordAiRequest({
      task: "speak",
      userId: gate.userId,
      clientKey: gate.clientKey,
      model: "spitch",
      ok: false,
      usedFallback: false,
      errorCode: speechErrorCode(err),
      latencyMs: Date.now() - started,
      result: { language },
    });
    const { status, error } = speechErrorMessage(err, "say");
    return fail(status, error);
  }
}
