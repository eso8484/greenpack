import { NextResponse } from "next/server";
import { assistantGate } from "@/lib/ai/gate";
import { GiftNoteInputSchema, writeGiftNotes } from "@/lib/ai/gift-note";
import { recordAiRequest } from "@/lib/ai/ledger";
import type { GiftNoteResponse } from "@/lib/ai/types";

/**
 * POST /api/assistant/gift-note — up to three card messages to choose from.
 * Body: recipient, from, occasion, tone, details. Nothing the shopper wrote is
 * stored; the ledger keeps only the tone and whether the model answered.
 */
export async function POST(request: Request) {
  const gate = await assistantGate(request, "gift_note");
  if (!gate.ok) return gate.response;

  const parsed = GiftNoteInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message ?? "Who is the card for?" },
      { status: 400 }
    );
  }

  const outcome = await writeGiftNotes(gate.config, parsed.data);
  const requestId = await recordAiRequest({
    task: "gift_note",
    userId: gate.userId,
    clientKey: gate.clientKey,
    model: outcome.model,
    ok: outcome.ok,
    usedFallback: outcome.usedFallback,
    errorCode: outcome.errorCode,
    inputTokens: outcome.inputTokens,
    outputTokens: outcome.outputTokens,
    latencyMs: outcome.latencyMs,
    result: { tone: parsed.data.tone, occasion: parsed.data.occasion || null, notes: outcome.notes.length },
  });

  const data: GiftNoteResponse = { requestId, usedFallback: outcome.usedFallback, notes: outcome.notes };
  return NextResponse.json({ success: true, data });
}
