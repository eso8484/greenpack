/**
 * Two-step verification for the admin console (Google Authenticator).
 *
 * Supabase Auth does the cryptography. A TOTP factor is enrolled on the
 * account, and a code from it upgrades the session from `aal1` (signed in) to
 * `aal2` (signed in + the phone). The level is a claim inside the session's
 * access token, so checking it costs no network call.
 *
 * Client-safe on purpose (type-only imports): middleware, the admin route
 * guard and the verify page all take their rules from here.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

/** The one console page an admin can open before entering the code. */
export const ADMIN_VERIFY_PATH = "/admin/verify";

export type AssuranceLevel = "aal1" | "aal2";

/** What the console reads from a session's access token. */
export interface SessionClaims {
  aal: AssuranceLevel | null;
  /** The Auth server's id for this sign-in (`session_id`). */
  sessionId: string | null;
  /** When each way of proving identity was last used in this session — the
   *  `amr` claim's timestamps, in seconds: the sign-in itself (Google, password,
   *  email code…) and, once entered, the Google Authenticator code. They are
   *  carried unchanged through token refreshes, which is what makes them the
   *  session's real age rather than the age of the current token. */
  authTimes: number[];
}

const NO_CLAIMS: SessionClaims = { aal: null, sessionId: null, authTimes: [] };

/**
 * The claims of an access token.
 *
 * Decoding is NOT verifying. Call this only on a token the Auth server has just
 * accepted — in practice, after `getUser()` succeeded on the same client, which
 * sent this very token to the server (refreshing it first if it had expired).
 * A forged token fails that call; an aal1 token cannot be edited into an aal2
 * one, nor an old sign-in into a recent one, without the project's signing key.
 */
export function tokenClaims(accessToken: string | null | undefined): SessionClaims {
  const part = accessToken?.split(".")[1];
  if (!part) return NO_CLAIMS;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { aal?: unknown; session_id?: unknown; amr?: unknown };
    const authTimes = Array.isArray(payload.amr)
      ? payload.amr
          .map((entry) => (entry as { timestamp?: unknown } | null)?.timestamp)
          .filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t > 0)
      : [];
    return {
      aal: payload.aal === "aal2" || payload.aal === "aal1" ? payload.aal : null,
      sessionId: typeof payload.session_id === "string" && payload.session_id ? payload.session_id : null,
      authTimes,
    };
  } catch {
    return NO_CLAIMS;
  }
}

/** The `aal` claim alone. Same precondition as `tokenClaims`. */
export function tokenAal(accessToken: string | null | undefined): AssuranceLevel | null {
  return tokenClaims(accessToken).aal;
}

/** The current session's claims. Same precondition as `tokenClaims`:
 *  `getUser()` must already have succeeded on this client. */
export async function sessionClaims(supabase: {
  auth: Pick<SupabaseClient["auth"], "getSession">;
}): Promise<SessionClaims> {
  // Only `access_token` is read. Touching `session.user` from cookie storage is
  // what the SDK warns about on the server — and the user is not needed here.
  const { data } = await supabase.auth.getSession();
  return tokenClaims(data.session?.access_token);
}

/** The current session's level. Same precondition as `sessionClaims`. */
export async function sessionAal(supabase: {
  auth: Pick<SupabaseClient["auth"], "getSession">;
}): Promise<AssuranceLevel | null> {
  return (await sessionClaims(supabase)).aal;
}

// ── How long a console sign-in lasts ─────────────────────────────────────────
//
// Supabase sessions never expire on their own (this plan has no time-boxed or
// inactivity limit), so before these rules a browser that once opened the
// console stayed signed in to it for good — the owner found an October sign-in
// still letting a browser straight in. The console now asks for the sign-in
// form AND the Google Authenticator code again after either limit:

/** Hours from signing in, used or not, after which the console asks again. */
export const ADMIN_SESSION_MAX_AGE_S = 12 * 60 * 60;
/** Time without opening a console page or saving anything, after which it asks again. */
export const ADMIN_SESSION_IDLE_S = 60 * 60;

/**
 * "Last used", for the idle limit: `<unix seconds>.<HMAC>`, keyed on
 * ADMIN_GATE_SECRET and bound to one session id, so it can be neither edited
 * forward nor carried over to another sign-in. It expires by itself after the
 * idle limit. Rotating the gate secret voids it, which only ever asks for a
 * sign-in sooner.
 */
export const ADMIN_SEEN_COOKIE = "gp_admin_seen";
export const ADMIN_SEEN_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: ADMIN_SESSION_IDLE_S,
};

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** A fresh "last used" value for this session, or null when it cannot be signed
 *  (no session id, or no ADMIN_GATE_SECRET — in which case the console is shut
 *  anyway). */
export async function seenCookieValue(
  sessionId: string | null,
  secret: string | undefined,
  now: number = nowSeconds()
): Promise<string | null> {
  if (!sessionId || !secret) return null;
  return `${now}.${await hmacHex(secret, `gp-admin-seen-v1:${sessionId}:${now}`)}`;
}

async function readSeen(
  value: string | undefined,
  sessionId: string | null,
  secret: string | undefined
): Promise<number | null> {
  if (!value || !sessionId || !secret) return null;
  const dot = value.indexOf(".");
  const at = Number(value.slice(0, dot));
  if (dot < 1 || !Number.isInteger(at)) return null;
  const expected = await hmacHex(secret, `gp-admin-seen-v1:${sessionId}:${at}`);
  return sameText(value.slice(dot + 1), expected) ? at : null;
}

export type ConsoleSessionVerdict =
  | { fresh: true }
  | { fresh: false; reason: "too_old" | "idle" | "no_sign_in_time" };

/**
 * May this session use the console right now? It must have signed in within
 * ADMIN_SESSION_MAX_AGE_S, and been used (a console page or a saved change —
 * the "last used" cookie — or the sign-in or code themselves) within
 * ADMIN_SESSION_IDLE_S. A token with no sign-in times fails closed.
 */
export async function consoleSessionVerdict(
  claims: SessionClaims,
  seenCookie: string | undefined,
  secret: string | undefined,
  now: number = nowSeconds()
): Promise<ConsoleSessionVerdict> {
  if (claims.authTimes.length === 0) return { fresh: false, reason: "no_sign_in_time" };
  if (now - Math.min(...claims.authTimes) > ADMIN_SESSION_MAX_AGE_S) return { fresh: false, reason: "too_old" };
  let lastUsed = Math.max(...claims.authTimes);
  const seen = await readSeen(seenCookie, claims.sessionId, secret);
  // A "last used" time from the future (beyond a minute of clock drift) is not
  // trusted to extend anything.
  if (seen !== null && seen <= now + 60) lastUsed = Math.max(lastUsed, seen);
  if (now - lastUsed > ADMIN_SESSION_IDLE_S) return { fresh: false, reason: "idle" };
  return { fresh: true };
}

/**
 * Where to go once the code is accepted: a console page and nothing else — no
 * other host, no protocol-relative `//…`, and never the verify page itself
 * (that would loop).
 */
export function safeAdminRedirect(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/admin") || raw.startsWith(ADMIN_VERIFY_PATH)) return "/admin";
  const next = raw.slice("/admin".length);
  // "/admin", "/admin/…", "/admin?…" — not "/administrator" or "/admin\\…".
  if (next !== "" && !/^[/?#]/.test(next)) return "/admin";
  return raw;
}
