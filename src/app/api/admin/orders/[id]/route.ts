import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, writeAudit } from "@/lib/admin-auth";
import { changeKind, type ChangeKind } from "@/lib/customisation";
import { formatUnits } from "@/lib/units";
import type { PackageCustomisation } from "@/types";

interface SlipContent {
  group_label: string | null;
  item_name: string;
  quantity_text: string;
  /** Set when the customer changed this line — the packer must not miss it. */
  change?: ChangeKind;
  /** The quantity the package normally holds, when the customer changed it. */
  was?: string;
}

/**
 * The size's contents with the customer's changes applied: a line they took out
 * is kept but marked (so "leave it out" is explicit), a changed amount shows
 * the new amount and the usual one, and additions come last under their own
 * heading.
 */
function applyCustomisation(
  base: Array<{ group_label: string | null; item_name: string; quantity_text: string; catalogue_item_id: string | null }>,
  customisation: PackageCustomisation | null
): SlipContent[] {
  const changes = new Map((customisation?.changes ?? []).map((c) => [c.itemId, c]));
  const out: SlipContent[] = base.map((line) => {
    const change = line.catalogue_item_id ? changes.get(line.catalogue_item_id) : undefined;
    if (!change) return { group_label: line.group_label, item_name: line.item_name, quantity_text: line.quantity_text };
    changes.delete(change.itemId);
    const kind = changeKind(change);
    return {
      group_label: line.group_label,
      item_name: line.item_name,
      quantity_text: kind === "removed" ? "Leave out" : formatUnits(change.to, change.unitLabel),
      change: kind,
      was: line.quantity_text || formatUnits(change.from, change.unitLabel),
    };
  });
  // Whatever is left was not in the package: additions.
  for (const change of changes.values()) {
    if (change.to === 0) continue;
    out.push({
      group_label: "Added by the customer",
      item_name: change.name,
      quantity_text: formatUnits(change.to, change.unitLabel),
      change: "added",
    });
  }
  return out;
}

type Params = { params: Promise<{ id: string }> };

/**
 * GET   /api/admin/orders/{id} — one order for the packing slip: its lines
 *       (package, size, gift note), the customer and address, any delivery
 *       legs, and — for each package line still in the catalogue — the exact
 *       contents of the size ordered, so the packer has a checklist.
 * PATCH /api/admin/orders/{id} — move the order through fulfilment.
 */
export async function GET(_request: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
  }

  const admin = createAdminClient();
  const { data: order, error } = await admin
    .from("orders")
    .select("*, order_items(*), deliveries(id, status, courier_id, leg, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("GET /api/admin/orders/[id]", error);
    return NextResponse.json({ success: false, error: "Failed to load the order" }, { status: 500 });
  }
  if (!order) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });

  // The checklist: what goes in each box, for the size that was ordered. Best
  // effort — an order outlives its package, and the slip still prints without it.
  const lines = (order.order_items ?? []) as Array<{
    id: string;
    package_id: string | null;
    package_option_id: string | null;
    customisation: PackageCustomisation | null;
  }>;
  const packageIds = [...new Set(lines.map((l) => l.package_id).filter(Boolean))] as string[];
  let contents: Record<string, SlipContent[]> = {};
  if (packageIds.length > 0) {
    const read = (columns: string) =>
      admin.from("package_items").select(columns).in("package_id", packageIds).order("sort_order", { ascending: true });
    const baseColumns = "package_id, option_id, group_label, item_name, quantity_text, sort_order";
    const linked = await read(`${baseColumns}, catalogue_item_id`);
    // Before migration 027 there is no catalogue_item_id: the plain checklist still prints.
    const rawItems = linked.error ? (await read(baseColumns)).data : linked.data;
    const items = (rawItems ?? []) as unknown as Array<{
      package_id: string;
      option_id: string | null;
      group_label: string | null;
      item_name: string;
      quantity_text: string;
      catalogue_item_id?: string | null;
    }>;
    contents = Object.fromEntries(
      lines
        .filter((l) => l.package_id)
        .map((l) => [
          l.id,
          applyCustomisation(
            items
              .filter(
                (it) =>
                  it.package_id === l.package_id &&
                  (it.option_id === null || it.option_id === l.package_option_id)
              )
              .map((it) => ({ ...it, catalogue_item_id: it.catalogue_item_id ?? null })),
            l.customisation ?? null
          ),
        ])
    );
  }

  return NextResponse.json({ success: true, data: { ...order, contents } });
}

const STATUSES = ["confirmed", "processing", "ready", "completed", "cancelled"] as const;
const PatchSchema = z.object({ status: z.enum(STATUSES) });

export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
  }
  const parsed = PatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Choose a valid status" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("orders")
    .select("id, status, payment_status")
    .eq("id", id)
    .maybeSingle();
  if (!before) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });

  // Fulfilment only moves paid orders. An unpaid order may only be cancelled.
  if (before.payment_status !== "paid" && parsed.data.status !== "cancelled") {
    return NextResponse.json(
      { success: false, error: "This order hasn't been paid, so it can't be packed yet." },
      { status: 409 }
    );
  }

  const { data, error } = await admin
    .from("orders")
    .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, status, payment_status, updated_at")
    .single();
  if (error) return NextResponse.json({ success: false, error: "Failed to update the order" }, { status: 500 });

  await writeAudit({
    actorId: auth.userId,
    action: `order.${parsed.data.status}`,
    entityType: "order",
    entityId: id,
    before,
    after: data,
  });
  return NextResponse.json({ success: true, data });
}
