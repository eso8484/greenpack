import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable, migrationMissingResponse, requireAdmin } from "@/lib/admin-auth";

/**
 * GET /api/admin/assistant?days=30 — how the shopping assistant is doing:
 * questions asked per task, how often the rule-based answer stepped in,
 * recommendations added to a cart, lines actually bought, tokens used, and the
 * items shoppers listed that we don't stock (the owner's demand signal).
 */
export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const days = Math.min(90, Math.max(1, Number(new URL(request.url).searchParams.get("days")) || 30));
  const since = new Date(Date.now() - days * 86_400_000).toISOString();

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("ai_requests")
    .select("id, task, ok, used_fallback, error_code, input_tokens, output_tokens, latency_ms, result, accepted_at, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) {
    if (isMissingTable(error)) return migrationMissingResponse("027_customisation_and_assistant");
    return NextResponse.json({ success: false, error: "Failed to load the assistant's figures" }, { status: 500 });
  }

  type Row = {
    id: string;
    task: "choose" | "list" | "gift_note" | "voice" | "speak";
    ok: boolean;
    used_fallback: boolean;
    error_code: string | null;
    input_tokens: number | null;
    output_tokens: number | null;
    latency_ms: number | null;
    result: { notStocked?: string[]; package?: string | null; seconds?: number; language?: string } | null;
    accepted_at: string | null;
  };
  const list = (rows ?? []) as Row[];

  const ids = list.map((r) => r.id);
  const bought = new Set<string>();
  for (let i = 0; i < ids.length; i += 500) {
    const { data: lines } = await admin
      .from("order_items")
      .select("ai_request_id, orders!inner(payment_status)")
      .in("ai_request_id", ids.slice(i, i + 500))
      .eq("orders.payment_status", "paid");
    for (const l of (lines ?? []) as { ai_request_id: string }[]) bought.add(l.ai_request_id);
  }

  const byTask = (task: Row["task"]) => {
    const t = list.filter((r) => r.task === task);
    const latencies = t.map((r) => r.latency_ms).filter((n): n is number => typeof n === "number").sort((a, b) => a - b);
    return {
      asked: t.length,
      fallback: t.filter((r) => r.used_fallback).length,
      errors: t.filter((r) => r.error_code).length,
      added: t.filter((r) => r.accepted_at).length,
      bought: t.filter((r) => bought.has(r.id)).length,
      medianMs: latencies.length ? latencies[Math.floor(latencies.length / 2)] : null,
    };
  };

  const notStocked = new Map<string, number>();
  for (const r of list) {
    for (const name of r.result?.notStocked ?? []) {
      const key = String(name).toLowerCase().trim();
      if (key) notStocked.set(key, (notStocked.get(key) ?? 0) + 1);
    }
  }
  const packages = new Map<string, number>();
  for (const r of list) if (r.result?.package) packages.set(r.result.package, (packages.get(r.result.package) ?? 0) + 1);

  return NextResponse.json({
    success: true,
    data: {
      days,
      choose: byTask("choose"),
      list: byTask("list"),
      giftNote: byTask("gift_note"),
      voice: {
        ...byTask("voice"),
        spoken: list.filter((r) => r.task === "speak" && r.ok).length,
        seconds: Math.round(
          list.filter((r) => r.task === "voice").reduce((s, r) => s + (typeof r.result?.seconds === "number" ? r.result.seconds : 0), 0)
        ),
        languages: Object.fromEntries(
          ["en", "ha", "yo", "ig"].map((code) => [code, list.filter((r) => r.task === "voice" && r.result?.language === code).length])
        ),
      },
      tokens: {
        input: list.reduce((s, r) => s + (r.input_tokens ?? 0), 0),
        output: list.reduce((s, r) => s + (r.output_tokens ?? 0), 0),
      },
      notStocked: [...notStocked.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([name, count]) => ({ name, count })),
      recommended: [...packages.entries()].sort((a, b) => b[1] - a[1]).map(([slug, count]) => ({ slug, count })),
    },
  });
}
