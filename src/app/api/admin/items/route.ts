import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable, migrationMissingResponse, requireAdmin, writeAudit } from "@/lib/admin-auth";
import { mapCatalogueItem } from "@/lib/catalogue";
import { ItemFieldsSchema, itemWriteError } from "@/lib/admin-item-schema";

/**
 * GET  /api/admin/items — every catalogue item, hidden ones included, with how
 *      many package lines use each (so the owner can see what a price touches).
 * POST /api/admin/items — add an item.
 */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const [{ data, error }, lines] = await Promise.all([
    admin.from("catalogue_items").select("*").order("sort_order", { ascending: true }),
    admin.from("package_items").select("catalogue_item_id").not("catalogue_item_id", "is", null),
  ]);
  if (error) {
    if (isMissingTable(error)) return migrationMissingResponse("027_customisation_and_assistant");
    return NextResponse.json({ success: false, error: "Failed to load items" }, { status: 500 });
  }
  const usage = new Map<string, number>();
  for (const row of (lines.data ?? []) as { catalogue_item_id: string }[]) {
    usage.set(row.catalogue_item_id, (usage.get(row.catalogue_item_id) ?? 0) + 1);
  }
  return NextResponse.json({
    success: true,
    data: (data ?? []).map((row) => ({ ...mapCatalogueItem(row), usedBy: usage.get(row.id) ?? 0 })),
  });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const parsed = ItemFieldsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid item" }, { status: 400 });
  }
  const { data, error } = await createAdminClient()
    .from("catalogue_items")
    .insert({ ...parsed.data, updated_at: new Date().toISOString() })
    .select("*")
    .single();
  if (error) {
    if (isMissingTable(error)) return migrationMissingResponse("027_customisation_and_assistant");
    const e = itemWriteError(error);
    return NextResponse.json({ success: false, error: e.message }, { status: e.status });
  }
  await writeAudit({ actorId: auth.userId, action: "item.create", entityType: "catalogue_item", entityId: data.id, after: data });
  return NextResponse.json({ success: true, data: { ...mapCatalogueItem(data), usedBy: 0 } }, { status: 201 });
}
