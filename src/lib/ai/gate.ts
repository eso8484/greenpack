/**
 * The door every assistant route goes through — server-only.
 *
 *   1. Is the assistant on (owner switch) and configured (a model)? If not, the
 *      route answers 404: switched off, it does not exist.
 *   2. Who is asking — a signed-in user, else an HMAC of IP + day. Guests are
 *      welcome: an undecided shopper should not meet a sign-in wall.
 *   3. A burst limit (8 a minute) and the daily caps from the ledger.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { assistantState, type AiConfig } from "./config";
import { checkQuota, clientKeyFor, type AiTask } from "./ledger";

export type GateResult =
  | { ok: true; config: AiConfig; userId: string | null; clientKey: string }
  | { ok: false; response: NextResponse };

export async function assistantGate(request: Request, task: AiTask): Promise<GateResult> {
  const state = await assistantState();
  if (!state.available) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: "The assistant isn't available right now." }, { status: 404 }),
    };
  }

  let userId: string | null = null;
  try {
    const { data } = await (await createClient()).auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    userId = null;
  }
  const clientKey = clientKeyFor(request, userId);

  if (!(await rateLimit(`assistant:${task}:${clientKey}`, 8, 60))) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "That's a lot of questions at once — give it a minute and try again." },
        { status: 429 }
      ),
    };
  }

  const quota = await checkQuota(clientKey, task, state.config);
  if (!quota.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error:
            quota.scope === "person"
              ? "You've used the assistant a lot today. Browse the packages, or try again tomorrow."
              : "The assistant is very busy today. Please browse the packages, or try again later.",
        },
        { status: 429 }
      ),
    };
  }

  return { ok: true, config: state.config, userId, clientKey };
}

/**
 * Strip links, e-mail addresses, stray markup and our internal item codes from
 * model text shown to shoppers. The catalogue reaches the model as codes
 * ("i2", see catalogue-context.ts), and a model sometimes echoes one back —
 * "I'll remove the beans (i2: 0 units)" was a live reply on 2026-12-14.
 */
export function cleanModelText(text: string, max: number): string {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\b\S+@\S+\.\S+\b/g, "")
    .replace(/\s*\([^()]*\bi\d{1,3}\b[^()]*\)/gi, "")
    .replace(/\bi\d{1,3}\b:?/gi, "")
    .replace(/[<>`*_#]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim()
    .slice(0, max);
}
