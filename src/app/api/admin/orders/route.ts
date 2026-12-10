import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/admin-auth";

/**
 * GET /api/admin/orders — the staff order queue (build prompt §7, §13.5:
 * "orders go to Green Pack Delight staff only").
 *
 *   ?view=to_pack  paid orders not yet completed or cancelled (default)
 *   ?view=all      everything, newest first
 *   ?view=unpaid   orders started but never paid
 *
 * Every line carries its package name, size and gift note, so the queue is the
 * packing list. Past orders for hidden or deleted packages still read correctly:
 * the name and size are stored as text on the line, not looked up.
 */
const VIEWS = new Set(["to_pack", "all", "unpaid"]);

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const view = VIEWS.has(searchParams.get("view") ?? "") ? searchParams.get("view")! : "to_pack";
  const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 100, 1), 300);

  let query = createAdminClient()
    .from("orders")
    .select(
      "id, created_at, updated_at, status, payment_status, total_amount, subtotal, delivery_fee, delivery_distance_km, customer_info, notes, order_items(*)"
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (view === "to_pack") {
    query = query.eq("payment_status", "paid").not("status", "in", "(completed,cancelled)");
  } else if (view === "unpaid") {
    query = query.eq("payment_status", "unpaid");
  }

  const { data, error } = await query;
  if (error) {
    console.error("GET /api/admin/orders", error);
    return NextResponse.json({ success: false, error: "Failed to load orders" }, { status: 500 });
  }
  return NextResponse.json({ success: true, data: data ?? [] });
}
