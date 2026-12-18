import { NextResponse } from "next/server";
import { assistantGate } from "@/lib/ai/gate";
import { ChooseInputSchema, runChoose, spokenText } from "@/lib/ai/choose";
import { loadAssistantCatalogue } from "@/lib/ai/catalogue-context";
import { recordAiRequest } from "@/lib/ai/ledger";
import { speakToken, speechConfig } from "@/lib/ai/speech";
import type { ChooseResponse } from "@/lib/ai/types";

/**
 * POST /api/assistant/choose — "Help me choose".
 *
 * Body: who (student | household | gift), people, occasion, budget, notes (the
 * shopper's own words), history for a follow-up, and channel ("voice" when the
 * words were spoken). Answers with one priced, validated recommendation (see
 * src/lib/ai/choose.ts) and, for a spoken question while voice is on, the reply
 * signed for reading aloud. 404 while the assistant is switched off or has no
 * model configured.
 */
export async function POST(request: Request) {
  const gate = await assistantGate(request, "choose");
  if (!gate.ok) return gate.response;

  const parsed = ChooseInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Tell us a little about who it's for." }, { status: 400 });
  }

  const cat = await loadAssistantCatalogue();
  const outcome = await runChoose(gate.config, cat, parsed.data);

  const requestId = await recordAiRequest({
    task: "choose",
    userId: gate.userId,
    clientKey: gate.clientKey,
    model: outcome.model,
    ok: outcome.ok,
    usedFallback: outcome.usedFallback,
    errorCode: outcome.errorCode,
    inputTokens: outcome.inputTokens,
    outputTokens: outcome.outputTokens,
    latencyMs: outcome.latencyMs,
    result: outcome.pick
      ? {
          package: outcome.pick.slug,
          size: outcome.pick.optionLabel,
          boxes: outcome.pick.boxes,
          changes: outcome.pick.customisation?.changes.map((c) => ({ item: c.name, from: c.from, to: c.to })) ?? [],
          followUp: Boolean(outcome.followUp),
          turn: parsed.data.history.length,
          via: parsed.data.channel,
        }
      : null,
  });

  // A spoken question gets a spoken answer: sign the reply so /api/assistant/speak
  // will read it out (and nothing else). Typed questions are never read out.
  // Kept short (spokenText): a long answer read aloud is hard to follow, and it
  // holds the voice server for everyone else.
  const spoken = parsed.data.channel === "voice" ? spokenText(outcome.reply, outcome.followUp) : "";
  const speech =
    parsed.data.channel === "voice" && speechConfig() && spoken ? { text: spoken, token: speakToken(spoken) } : null;

  const data: ChooseResponse = {
    requestId,
    reply: outcome.reply,
    followUp: outcome.followUp,
    pick: outcome.pick,
    usedFallback: outcome.usedFallback,
    speech,
  };
  return NextResponse.json({ success: true, data });
}
