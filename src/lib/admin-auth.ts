/**
 * Admin route helpers — server-only.
 *
 * `requireAdmin()` is the one check every admin API route performs: a session,
 * `profiles.role = 'admin'`, a session within the console's time limits (signed
 * in under 12 hours ago, used within the hour — 401 `sessionExpired` otherwise),
 * and that session verified with Google Authenticator (`aal2`, src/lib/mfa.ts).
 * Admin pages are additionally behind the admin host's gate and the same checks
 * in middleware; an API route must still check for itself, because /api is
 * reachable on every host — an admin signed in on the storefront with only a
 * password or Google is `aal1` there, and gets 403 here.
 *
 * Every /api/admin/* and /api/support/agent/tickets* route imports this one —
 * they used to carry their own copies, which is how a new rule gets missed.
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ADMIN_SEEN_COOKIE,
  ADMIN_SEEN_COOKIE_OPTIONS,
  consoleSessionVerdict,
  seenCookieValue,
  sessionClaims,
} from "@/lib/mfa";

export type AdminCheck =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse };

export async function requireAdmin(): Promise<AdminCheck> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }),
    };
  }
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || profile.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 }),
    };
  }
  const claims = await sessionClaims(supabase);
  const secret = process.env.ADMIN_GATE_SECRET;
  const jar = await cookies();
  const verdict = await consoleSessionVerdict(claims, jar.get(ADMIN_SEEN_COOKIE)?.value, secret);
  if (!verdict.fresh) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Your console session has ended. Reload the page and sign in again.",
          sessionExpired: true,
        },
        { status: 401 }
      ),
    };
  }
  if (claims.aal !== "aal2") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Enter the code from Google Authenticator first.",
          mfaRequired: true,
        },
        { status: 403 }
      ),
    };
  }
  // A saved change counts as use, so working on one page for a while does not
  // run the console out under the admin.
  const seen = await seenCookieValue(claims.sessionId, secret);
  if (seen) {
    try {
      jar.set(ADMIN_SEEN_COOKIE, seen, ADMIN_SEEN_COOKIE_OPTIONS);
    } catch {
      // Only route handlers may set cookies; every caller today is one.
    }
  }
  return { ok: true, userId: user.id };
}

export interface AuditEntry {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}

/**
 * Append to `admin_audit_log` (migration 024). Never throws: a missing audit
 * row is logged loudly, but it must not undo a change the admin already made.
 */
export async function writeAudit(entry: AuditEntry): Promise<void> {
  try {
    const { error } = await createAdminClient().from("admin_audit_log").insert({
      actor_id: entry.actorId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
    });
    if (error) throw error;
  } catch (err) {
    console.error("[audit] could not write the admin audit log", { entry, err });
  }
}

/** PostgREST "table not found" — the migration has not been applied yet. */
export function isMissingTable(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === "PGRST205" || code === "42P01";
}

export function migrationMissingResponse(migration: string): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: `This screen needs database migration ${migration}, which hasn't been applied yet.`,
      migrationMissing: migration,
    },
    { status: 503 }
  );
}
