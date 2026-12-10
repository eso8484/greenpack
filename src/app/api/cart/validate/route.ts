import { NextResponse } from "next/server";
import { z } from "zod";
import type { CartItem } from "@/types";
import { resolvePurchasableOptions } from "@/lib/packages";
import { toPackageCartItem } from "@/lib/package-utils";
import { describeProblems, requestFromCustomisation } from "@/lib/customisation";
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
 * A customised box is re-priced leniently: a change that can no longer be
 * honoured (an item switched off, unpriced, or customisation turned off) is
 * dropped and reported under `changed`, and the rest of the box survives —
 * under a new line id, because the id carries the box's signature.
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
    aiRequestId: z.string().uuid().optional(),
    // Only the item ids and wanted units are read back; names and prices are
    // re-derived from the catalogue.
    customisation: z
      .object({
        changes: z
          .array(z.object({ itemId: z.string().uuid(), to: z.number().int().min(0).max(999) }).passthrough())
          .max(60),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const ValidateSchema = z.object({ items: z.array(LineSchema).max(50) });

interface Removed {
  id: string;
  name: string;
  reason: string;
}

interface Changed {
  /** The line's id before the sweep (the new line has a new id). */
  id: string;
  name: string;
  message: string;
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
  const changed: Changed[] = [];
  // New line id → the old one, so the customer's ordering survives a re-signed box.
  const renamed = new Map<string, string>();

  // ── Package lines ─────────────────────────────────────────────────────────
  // Judged against the database only. If it cannot be read, the seed fallback
  // would call every line "not priced" — and a sweep that trusted that would
  // empty every customer's cart during an outage. "Can't tell" keeps the line.
  const packageLines = lines.filter((l) => l.type === "package");
  const checks = await resolvePurchasableOptions(
    packageLines.map((l) => ({
      packageId: l.packageId ?? "",
      optionId: l.optionId ?? "",
      customisation: requestFromCustomisation(
        l.customisation as Parameters<typeof requestFromCustomisation>[0]
      ),
    })),
    { requireDatabase: SUPABASE_CONFIGURED, lenient: true }
  );
  packageLines.forEach((line, i) => {
    const check = checks[i];
    if (check.ok) {
      const item = toPackageCartItem(check.pkg, check.option, {
        quantity: line.quantity,
        giftNote: line.giftNote,
        customisation: check.customisation,
        aiRequestId: line.aiRequestId,
      });
      // Two lines can collapse into one when their changes are dropped.
      const twin = kept.find((k) => k.id === item.id);
      if (twin) twin.quantity = Math.min(10, twin.quantity + item.quantity);
      else kept.push(item);
      if (item.id !== line.id) renamed.set(item.id, line.id);
      if (check.dropped.length > 0) {
        // An item switched off is no longer in the catalogue read, so name it
        // from the line's own snapshot.
        const names = new Map(
          ((line.customisation?.changes ?? []) as { itemId: string; name?: unknown }[]).map((c) => [
            c.itemId,
            typeof c.name === "string" ? c.name : null,
          ])
        );
        const dropped = check.dropped.map((p) => ({ ...p, name: p.name ?? names.get(p.itemId) ?? null }));
        changed.push({
          id: line.id,
          name: line.name ?? check.pkg.name,
          message: describeProblems(dropped) ?? "Some of your changes are no longer available.",
        });
      }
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
  const position = (id: string) => order.get(renamed.get(id) ?? id) ?? 0;
  kept.sort((a, b) => position(a.id) - position(b.id));

  return NextResponse.json({ success: true, data: { items: kept, removed, changed } });
}
