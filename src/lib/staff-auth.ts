import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * A signed-in courier or admin — the people who run the legacy market-run
 * orders (`/api/foodstuff/*`): couriers from their dashboard
 * (CourierMarketRuns), admins from /admin/foodstuff. Those routes used to check
 * nobody, so anyone could list every order, change any order's status, and set
 * off the text messages each change sends.
 *
 * Returns the user and role, or the response to send instead.
 */
export async function requireCourierOrAdmin(): Promise<
  { ok: true; userId: string; role: "courier" | "admin" } | { ok: false; response: NextResponse }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Please sign in first." }, { status: 401 }),
    };
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.role !== "courier" && profile?.role !== "admin") {
    return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { ok: true, userId: user.id, role: profile.role };
}
