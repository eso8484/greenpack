/**
 * The door every assistant route goes through — server-only.
 *
 *   1. Is the assistant on (owner switch) and configured (a model)? If not, the
 *      route answers 404: switched off, it does not exist.
 *   2. Who is asking — a signed-in user, else an HMAC of IP + day. Guests are
 *      welcome: an undecided shopper should not meet a sign-in wall. Voice is
 *      the exception: a guest gets VOICE_GUEST_LIMIT spoken questions a day
 *      (default 3), counted per browser (a cookie), then a 401 with
 *      `signIn: true` (see `voiceGuestLimit()`).
 *   3. A burst limit (8 a minute) and the daily caps from the ledger.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { assistantState, type AiConfig } from "./config";
import { checkQuota, clientKeyFor, countToday, guestIdFrom, guestKeyFor, type AiTask } from "./ledger";
import { voiceGuestIpLimit, voiceGuestLimit } from "./speech";
import type { VoiceAllowance } from "./types";

export type GateResult =
  | { ok: true; config: AiConfig; userId: string | null; clientKey: string }
  | { ok: false; response: NextResponse };

/** What a guest sees once their spoken questions for the day are used. */
export const GUEST_VOICE_USED =
  "You've used today's free spoken questions. Sign in to keep talking (it's free), or type instead.";
const GUEST_NETWORK_USED =
  "Voice is very busy on your network today. Sign in to keep talking (it's free), or type instead.";
const signInPlease = (error: string) =>
  NextResponse.json({ success: false, error, signIn: true }, { status: 401 });

async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await (await createClient()).auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * A guest's daily allowance for `task`: their spoken questions, and the replies
 * read out to them (two spare, for a reply that has to be fetched again).
 */
function guestLimitFor(task: AiTask): number {
  const spoken = voiceGuestLimit();
  return task === "speak" ? spoken + 2 : spoken;
}

export async function assistantGate(request: Request, task: AiTask): Promise<GateResult> {
  const state = await assistantState();
  if (!state.available) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: "The assistant isn't available right now." }, { status: 404 }),
    };
  }

  const userId = await currentUserId();
  const guestVoice = !userId && (task === "voice" || task === "speak");
  const ipKey = clientKeyFor(request, userId);
  // A guest's voice calls are counted per browser when it has the cookie.
  const guestId = guestVoice ? guestIdFrom(request) : null;
  const clientKey = guestId ? guestKeyFor(guestId) : ipKey;

  if (!(await rateLimit(`assistant:${task}:${clientKey}`, 8, 60))) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "That's a lot of questions at once — give it a minute and try again." },
        { status: 429 }
      ),
    };
  }

  // However often a guest clears the cookie: a ceiling for one internet address.
  if (guestVoice && task === "voice" && !(await rateLimit(`voice-guest-ip:${ipKey}`, voiceGuestIpLimit(), 86_400))) {
    return { ok: false, response: signInPlease(GUEST_NETWORK_USED) };
  }

  const quota = await checkQuota(
    clientKey,
    task,
    guestVoice ? { dailyLimit: guestLimitFor(task), globalDailyLimit: state.config.globalDailyLimit } : state.config,
    guestVoice
  );
  if (!quota.ok && guestVoice && quota.scope === "person") {
    return { ok: false, response: signInPlease(GUEST_VOICE_USED) };
  }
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
 * Spoken questions left today: `left` is null for a signed-in shopper (only the
 * assistant's usual daily limit applies). Read by the voice panel before the
 * microphone opens, so a guest isn't asked to speak only to be turned away.
 */
export async function voiceAllowance(request: Request, guestId: string): Promise<VoiceAllowance> {
  const limit = voiceGuestLimit();
  if (await currentUserId()) return { signedIn: true, left: null, limit };
  const used = await countToday(guestKeyFor(guestId), "voice", true);
  return { signedIn: false, left: Math.max(0, limit - used), limit };
}

/**
 * Strip links, e-mail addresses, stray markup and our internal item codes from
 * model text shown to shoppers. The catalogue reaches the model as codes
 * ("i2", see catalogue-context.ts), and a model sometimes echoes one back —
 * "I'll remove the beans (i2: 0 units)" was a live reply on 2026-12-14. The end of
 * its JSON can leak in too: "…taken the beans out of your box.}" on 2026-12-30.
 */
export function cleanModelText(text: string, max: number): string {
  return text
    .replace(/["',\]\s]*\}["',}\]\s]*$/, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\b\S+@\S+\.\S+\b/g, "")
    .replace(/\s*\([^()]*\bi\d{1,3}\b[^()]*\)/gi, "")
    .replace(/\bi\d{1,3}\b:?/gi, "")
    .replace(/[<>`*_#{}]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim()
    .slice(0, max);
}
