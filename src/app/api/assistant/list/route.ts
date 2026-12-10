import { NextResponse } from "next/server";
import { z } from "zod";
import { assistantGate } from "@/lib/ai/gate";
import { LIST_TEXT_MAX, matchList, readList } from "@/lib/ai/list";
import { loadAssistantCatalogue } from "@/lib/ai/catalogue-context";
import { recordAiRequest } from "@/lib/ai/ledger";
import { sniffImageType } from "@/lib/image-bytes";
import type { ListMatchResponse } from "@/lib/ai/types";

/**
 * POST /api/assistant/list — "Use my list".
 *
 * multipart/form-data: `text` (the typed list), `photo` (a picture of it — the
 * browser shrinks it first), `people`. The photo is checked by its bytes, read
 * once by the model, and never stored. Answers with the package that covers the
 * most of the list, what to add, and what we don't stock.
 */
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const VISION_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const gate = await assistantGate(request, "list");
  if (!gate.ok) return gate.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ success: false, error: "Add your list as text or a photo." }, { status: 400 });
  }

  const text = String(form.get("text") ?? "").trim().slice(0, LIST_TEXT_MAX);
  const peopleRaw = Number(form.get("people"));
  const people = z.number().int().min(1).max(30).safeParse(peopleRaw).success ? peopleRaw : null;

  let image: { data: Uint8Array; mediaType: string } | null = null;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_PHOTO_BYTES) {
      return NextResponse.json({ success: false, error: "That photo is too large. Try a smaller one." }, { status: 413 });
    }
    const bytes = new Uint8Array(await photo.arrayBuffer());
    // The declared type is ignored — the bytes decide (src/lib/image-bytes.ts).
    const mediaType = sniffImageType(Buffer.from(bytes));
    if (!mediaType || !VISION_TYPES.has(mediaType)) {
      return NextResponse.json(
        { success: false, error: "We can read JPEG, PNG or WebP photos. Try another photo, or type your list." },
        { status: 415 }
      );
    }
    image = { data: bytes, mediaType };
  }

  if (!text && !image) {
    return NextResponse.json({ success: false, error: "Add your list as text or a photo." }, { status: 400 });
  }

  const cat = await loadAssistantCatalogue();
  const read = await readList(gate.config, cat, { text, image, people });
  if (read.usedFallback && image && !text) {
    await recordAiRequest({
      task: "list",
      userId: gate.userId,
      clientKey: gate.clientKey,
      model: null,
      ok: false,
      usedFallback: true,
      errorCode: read.errorCode,
    });
    return NextResponse.json(
      { success: false, error: "We couldn't read that photo just now. Try again, or type your list instead." },
      { status: 502 }
    );
  }

  const match = matchList(cat, read.lines, read.people);
  const requestId = await recordAiRequest({
    task: "list",
    userId: gate.userId,
    clientKey: gate.clientKey,
    model: read.model,
    ok: read.ok,
    usedFallback: read.usedFallback,
    errorCode: read.errorCode,
    inputTokens: read.inputTokens,
    outputTokens: read.outputTokens,
    latencyMs: read.latencyMs,
    // Item names only — what we matched and what we don't stock. Never the list itself.
    result: {
      source: image ? "photo" : "text",
      lines: read.lines.length,
      package: match.pick?.slug ?? null,
      size: match.pick?.optionLabel ?? null,
      covered: match.covered.length,
      added: match.added,
      comingSoon: match.comingSoon,
      notStocked: match.notStocked,
    },
  });

  const data: ListMatchResponse = { requestId, usedFallback: read.usedFallback, ...match };
  return NextResponse.json({ success: true, data });
}
