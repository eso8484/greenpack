import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable, migrationMissingResponse, requireAdmin } from "@/lib/admin-auth";
import { isFoodstuffOnly } from "@/lib/storefront-mode";

/**
 * GET /api/admin/categories — every category with its visibility switch
 * (build prompt §13.5: "admin can still see every category"), plus whether the
 * switches are currently in force (they are while FOODSTUFF_ONLY is on).
 */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { data, error } = await createAdminClient()
    .from("categories")
    .select("id, slug, name, group_id, is_visible, sort_order, updated_at, updated_by")
    .order("sort_order", { ascending: true });
  if (error) {
    if (isMissingTable(error)) return migrationMissingResponse("024_categories_visibility");
    console.error("GET /api/admin/categories", error);
    return NextResponse.json({ success: false, error: "Failed to load categories" }, { status: 500 });
  }
  return NextResponse.json({ success: true, data: data ?? [], foodstuffOnly: isFoodstuffOnly() });
}
