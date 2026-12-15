import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable, migrationMissingResponse, requireAdmin, writeAudit } from "@/lib/admin-auth";
import { mapCatalogueItem } from "@/lib/catalogue";
import { ItemPatchSchema, itemWriteError } from "@/lib/admin-item-schema";

type Params = { params: Promise<{ id: string }> };

/**
 * PATCH /api/admin/items/{id} — change an item's name, unit, price, heading,
 * other names, photo, or whether customers can add it. Items are switched off,
 * never deleted: past orders and package lines keep pointing at them.
 */
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Item not found" }, { status: 404 });
  }
  const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = ItemPatchSchema.safeParse(raw);
  if (!parsed.success || !raw) {
    return NextResponse.json({ success: false, error: parsed.error?.issues[0]?.message ?? "Invalid change" }, { status: 400 });
  }
  // Only what was sent: a field's transform must not turn "not sent" into
  // "cleared" (a price-only save once wiped the item's heading).
  const changes = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => key in raw));

  const admin = createAdminClient();
  const { data: before, error: readError } = await admin.from("catalogue_items").select("*").eq("id", id).maybeSingle();
  if (readError) {
    if (isMissingTable(readError)) return migrationMissingResponse("027_customisation_and_assistant");
    return NextResponse.json({ success: false, error: "Failed to load the item" }, { status: 500 });
  }
  if (!before) return NextResponse.json({ success: false, error: "Item not found" }, { status: 404 });

  const { data, error } = await admin
    .from("catalogue_items")
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) {
    const e = itemWriteError(error);
    return NextResponse.json({ success: false, error: e.message }, { status: e.status });
  }

  const action =
    "price_ngn" in changes && changes.price_ngn !== before.price_ngn
      ? "item.price"
      : "is_active" in changes && changes.is_active !== before.is_active
        ? changes.is_active
          ? "item.show"
          : "item.hide"
        : "image_url" in changes && changes.image_url !== before.image_url
          ? changes.image_url
            ? "item.photo"
            : "item.photo_removed"
          : "item.update";
  await writeAudit({ actorId: auth.userId, action, entityType: "catalogue_item", entityId: id, before, after: data });
  return NextResponse.json({ success: true, data: mapCatalogueItem(data) });
}
