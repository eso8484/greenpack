/**
 * The assistant's ledger (table `ai_requests`, migration 027) — server-only.
 *
 * One row per call: which task, which model, how many tokens, whether it fell
 * back to the rule-based answer, and what was recommended. Never the shopper's
 * own words, list or photo. Three jobs:
 *
 *   1. Caps. A person (signed-in user, else an HMAC of their IP and the day)
 *      gets AI_DAILY_LIMIT calls per task per 24 h, and the whole store gets
 *      AI_GLOBAL_DAILY_LIMIT — the ceiling on what the assistant can cost.
 *   2. Conversion. A recommendation added to the cart is marked accepted, and an
 *      order line carries its id, so /admin/assistant can show asked → added →
 *      bought — the number that says whether the assistant earns its keep.
 *   3. Demand. Items shoppers listed that we don't stock are kept (as item
 *      names only) for the owner.
 *
 * Every function here swallows its own errors: a broken ledger must never take
 * the storefront down with it. The caps fail open on a read error for the same
 * reason the site's rate limiter does; the global ceiling is the backstop.
 */
import { createHmac, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";

/** "voice" = a recording turned into words; "speak" = a reply read aloud (migration 030). */
export type AiTask = "choose" | "list" | "gift_note" | "voice" | "speak";

const DAY_MS = 24 * 60 * 60 * 1000;

/** 'user:<uuid>' when signed in; otherwise an HMAC of the IP and today's date. */
const keySalt = () => process.env.AI_CLIENT_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || "green-pack-delight";

export function clientKeyFor(request: Request, userId: string | null): string {
  if (userId) return `user:${userId}`;
  const day = new Date().toISOString().slice(0, 10);
  const digest = createHmac("sha256", keySalt()).update(`${clientIp(request)}|${day}`).digest("hex");
  return `ip:${digest.slice(0, 40)}`;
}

/**
 * A guest's browser, for counting their free spoken questions. An IP alone
 * won't do: Nigerian mobile networks put many customers behind one address, so
 * strangers would use up each other's questions (and on 2026-12-18 a phone and
 * a laptop on one home connection did). Set by GET /api/assistant/voice,
 * readable only by /api/assistant/*. A random id, nothing about the person.
 */
export const GUEST_VOICE_COOKIE = "gp_voice_guest";

export function newGuestId(): string {
  return randomBytes(16).toString("hex");
}

/** The guest id from the request's cookie, if it has a well-formed one. */
export function guestIdFrom(request: Request): string | null {
  const cookies = request.headers.get("cookie") ?? "";
  const match = cookies.match(new RegExp(`(?:^|;\\s*)${GUEST_VOICE_COOKIE}=([a-f0-9]{32})(?:;|$)`));
  return match ? match[1] : null;
}

export function guestKeyFor(id: string): string {
  return `guest:${createHmac("sha256", keySalt()).update(`guest|${id}`).digest("hex").slice(0, 40)}`;
}

/**
 * How many times this caller used `task` in the last 24 hours (0 if the ledger
 * can't be read). `okOnly` counts only calls that worked: a guest's free spoken
 * questions aren't used up by our own server failing.
 */
export async function countToday(clientKey: string, task: AiTask, okOnly = false): Promise<number> {
  try {
    let query = createAdminClient()
      .from("ai_requests")
      .select("id", { count: "exact", head: true })
      .eq("client_key", clientKey)
      .eq("task", task)
      .gte("created_at", new Date(Date.now() - DAY_MS).toISOString());
    if (okOnly) query = query.eq("ok", true);
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
  } catch (err) {
    console.error("[ai-ledger] count failed:", err instanceof Error ? err.message : err);
    return 0;
  }
}

export type QuotaCheck = { ok: true } | { ok: false; scope: "person" | "store" };

export async function checkQuota(
  clientKey: string,
  task: AiTask,
  limits: { dailyLimit: number; globalDailyLimit: number },
  /** Count only this caller's calls that worked (a guest's voice allowance). */
  okOnly = false
): Promise<QuotaCheck> {
  try {
    const admin = createAdminClient();
    const since = new Date(Date.now() - DAY_MS).toISOString();
    let mineQuery = admin
      .from("ai_requests")
      .select("id", { count: "exact", head: true })
      .eq("client_key", clientKey)
      .eq("task", task)
      .gte("created_at", since);
    if (okOnly) mineQuery = mineQuery.eq("ok", true);
    const [mine, all] = await Promise.all([
      mineQuery,
      admin.from("ai_requests").select("id", { count: "exact", head: true }).gte("created_at", since),
    ]);
    if ((all.count ?? 0) >= limits.globalDailyLimit) return { ok: false, scope: "store" };
    if ((mine.count ?? 0) >= limits.dailyLimit) return { ok: false, scope: "person" };
    return { ok: true };
  } catch (err) {
    console.error("[ai-ledger] quota read failed (allowing):", err);
    return { ok: true };
  }
}

export interface LedgerEntry {
  task: AiTask;
  userId: string | null;
  clientKey: string;
  model: string | null;
  ok: boolean;
  usedFallback: boolean;
  errorCode?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  latencyMs?: number | null;
  /** What was recommended or matched. Never the shopper's own text. */
  result?: Record<string, unknown> | null;
}

/** Writes the row and returns its id (the recommendation's id), or null. */
export async function recordAiRequest(entry: LedgerEntry): Promise<string | null> {
  try {
    const { data, error } = await createAdminClient()
      .from("ai_requests")
      .insert({
        task: entry.task,
        user_id: entry.userId,
        client_key: entry.clientKey,
        model: entry.model,
        ok: entry.ok,
        used_fallback: entry.usedFallback,
        error_code: entry.errorCode ?? null,
        input_tokens: entry.inputTokens ?? null,
        output_tokens: entry.outputTokens ?? null,
        latency_ms: entry.latencyMs ?? null,
        result: entry.result ?? null,
      })
      .select("id")
      .single();
    if (error) throw error;
    return (data as { id: string }).id;
  } catch (err) {
    console.error("[ai-ledger] write failed:", err);
    return null;
  }
}

/** The shopper added this recommendation to their cart. First time only. */
export async function markRecommendationAccepted(id: string): Promise<void> {
  try {
    await createAdminClient()
      .from("ai_requests")
      .update({ accepted_at: new Date().toISOString() })
      .eq("id", id)
      .is("accepted_at", null);
  } catch (err) {
    console.error("[ai-ledger] accept failed:", err);
  }
}

/** Keep only ids that are real ledger rows — order lines must not carry made-up ones. */
export async function existingRequestIds(ids: string[]): Promise<Set<string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Set();
  try {
    const { data } = await createAdminClient().from("ai_requests").select("id").in("id", unique);
    return new Set(((data ?? []) as { id: string }[]).map((r) => r.id));
  } catch {
    return new Set();
  }
}
