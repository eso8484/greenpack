import { NextResponse } from "next/server";
import { z } from "zod";
import type { CartItem } from "@/types";
import { resolvePurchasableOptions } from "@/lib/packages";
import { toPackageCartItem } from "@/lib/package-utils";
import { visibleShopCategoryIds } from "@/lib/catalog-visibility";
import { createPublicClient, SUPABASE_CONFIGURED } from "@/lib/supabase/public";

/**
 * POST /api/cart/validate — sweep a saved cart against what may be sold now.
 *
 * Called when the cart is restored and again on sign-in (build prompt §13.3:
 * "remove such items from existing carts on next login with a short message").
 * Returns the lines that survive — package lines re-priced and re-labelled from
 * the catalogue — and, separately, what was removed and why, so the browser can
 * say so instead of silently shrinking the cart.
 *
 * Product and service lines are only judged while FOODSTUFF_ONLY is on: their
 * shop's category must be visible. With the switch off they pass through
 * untouched, exactly as before; POST /api/orders still re-prices them.
 */
const LineSchema = z
  .object({
    id: z.string().max(200),
    type: z.enum(["product", "service", "package"]),
    name: z.string().max(200).optional(),
    shopId: z.string().max(80).optional(),
    quantity: z.number().int().min(1).max(99),
    packageId: z.string().max(80).optional(),
    optionId: z.string().max(80).optional(),
    giftNote: z.string().max(300).optional(),
  })
  .passthrough();

const ValidateSchema = z.object({ items: z.array(LineSchema).max(50) });

interface Removed {
  id: string;
  name: string;
  reason: string;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
  }
  const parsed = ValidateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Invalid cart" }, { status: 400 });
  }

  const lines = parsed.data.items;
  const kept: CartItem[] = [];
  const removed: Removed[] = [];

  // ── Package lines ─────────────────────────────────────────────────────────
  // Judged against the database only. If it cannot be read, the seed fallback
  // would call every line "not priced" — and a sweep that trusted that would
  // empty every customer's cart during an outage. "Can't tell" keeps the line.
  const packageLines = lines.filter((l) => l.type === "package");
  const checks = await resolvePurchasableOptions(
    packageLines.map((l) => ({ packageId: l.packageId ?? "", optionId: l.optionId ?? "" })),
    { requireDatabase: SUPABASE_CONFIGURED }
  );
  packageLines.forEach((line, i) => {
    const check = checks[i];
    if (check.ok) {
      kept.push(
        toPackageCartItem(check.pkg, check.option, { quantity: line.quantity, giftNote: line.giftNote })
      );
    } else if (check.reason === "catalogue_unavailable") {
      kept.push(line as unknown as CartItem);
    } else {
      removed.push({ id: line.id, name: line.name ?? "A package", reason: check.reason });
    }
  });

  // ── Marketplace lines ─────────────────────────────────────────────────────
  const marketLines = lines.filter((l) => l.type !== "package");
  if (marketLines.length > 0) {
    const visible = await visibleShopCategoryIds();
    if (visible === null) {
      // FOODSTUFF_ONLY off: the marketplace is open, nothing to judge here.
      kept.push(...(marketLines as unknown as CartItem[]));
    } else {
      const shopIds = [...new Set(marketLines.map((l) => l.shopId).filter(Boolean))] as string[];
      let categoryByShop = new Map<string, string | null>();
      if (SUPABASE_CONFIGURED && shopIds.length > 0 && visible.length > 0) {
        const { data } = await createPublicClient()
          .from("shops")
          .select("id, category_id")
          .in("id", shopIds);
        categoryByShop = new Map((data ?? []).map((s: { id: string; category_id: string | null }) => [s.id, s.category_id]));
      }
      for (const line of marketLines) {
        const category = line.shopId ? categoryByShop.get(line.shopId) : null;
        if (category && visible.includes(category)) {
          kept.push(line as unknown as CartItem);
        } else {
          removed.push({ id: line.id, name: line.name ?? "An item", reason: "hidden" });
        }
      }
    }
  }

  // Preserve the customer's own ordering of the cart.
  const order = new Map(lines.map((l, i) => [l.id, i]));
  kept.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

  return NextResponse.json({ success: true, data: { items: kept, removed } });
}
