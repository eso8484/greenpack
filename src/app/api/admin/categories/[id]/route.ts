import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable, migrationMissingResponse, requireAdmin, writeAudit } from "@/lib/admin-auth";
import { invalidateVisibilityCache } from "@/lib/catalog-visibility";

type Params = { params: Promise<{ id: string }> };

const PatchSchema = z.object({ is_visible: z.boolean() });

/**
 * PATCH /api/admin/categories/{id} — flip one category's visibility
 * (build prompt §13.6). Written to the audit log. Takes effect immediately on
 * the server that handled it and within the visibility cache's TTL (30s)
 * everywhere else — inside the brief's "within one minute".
 */
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const parsed = PatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !/^[a-z0-9-]{1,40}$/.test(id)) {
    return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: before, error: readError } = await admin
    .from("categories")
    .select("id, name, is_visible")
    .eq("id", id)
    .maybeSingle();
  if (readError) {
    if (isMissingTable(readError)) return migrationMissingResponse("024_categories_visibility");
    return NextResponse.json({ success: false, error: "Failed to update" }, { status: 500 });
  }
  if (!before) return NextResponse.json({ success: false, error: "Category not found" }, { status: 404 });

  const { data, error } = await admin
    .from("categories")
    .update({
      is_visible: parsed.data.is_visible,
      updated_at: new Date().toISOString(),
      updated_by: auth.userId,
    })
    .eq("id", id)
    .select("id, name, is_visible, updated_at, updated_by")
    .single();
  if (error) return NextResponse.json({ success: false, error: "Failed to update" }, { status: 500 });

  invalidateVisibilityCache();
  await writeAudit({
    actorId: auth.userId,
    action: parsed.data.is_visible ? "category.show" : "category.hide",
    entityType: "category",
    entityId: id,
    before,
    after: data,
  });
  return NextResponse.json({ success: true, data });
}
