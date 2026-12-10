/**
 * Admin route helpers — server-only.
 *
 * `requireAdmin()` is the same check every admin route already performs
 * (session + `profiles.role = 'admin'`), in one place for the new catalogue,
 * order and category routes. Admin pages are additionally behind the admin
 * host's gate and `hideIfUnauthorized` in middleware; an API route must still
 * check for itself, because /api is reachable on every host.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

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
