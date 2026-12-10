import { NextResponse } from "next/server";
import { z } from "zod";
import { PURCHASE_REFUSAL_MESSAGE, resolvePurchasableOption } from "@/lib/packages";
import { GIFT_NOTE_MAX, toPackageCartItem } from "@/lib/package-utils";
import { SUPABASE_CONFIGURED } from "@/lib/supabase/public";

/**
 * POST /api/cart/items — the server's gate in front of "Add to cart"
 * (build prompt §6, §13.4).
 *
 * The cart itself lives in the browser, so this is where a request to add a
 * hidden, inactive or unpriced package is refused — including one sent by hand.
 * On success it returns the canonical cart line: the name, size label and
 * price come from the catalogue, never from the request.
 *
 * It is a gate, not the last line of defence: POST /api/orders re-prices every
 * line again from the database at checkout.
 */
const AddSchema = z.object({
  package_id: z.string().uuid(),
  option_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(20).optional(),
  gift_note: z.string().max(GIFT_NOTE_MAX).optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
  }

  const parsed = AddSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "That item can't be added to the cart." },
      { status: 400 }
    );
  }

  const { package_id, option_id, quantity, gift_note } = parsed.data;
  // Database truth only: during an outage the seed fallback would answer "not
  // priced", which is the wrong thing to tell a customer.
  const check = await resolvePurchasableOption(package_id, option_id, {
    requireDatabase: SUPABASE_CONFIGURED,
  });
  if (!check.ok) {
    const status =
      check.reason === "not_priced" ? 409 : check.reason === "catalogue_unavailable" ? 503 : 404;
    return NextResponse.json(
      { success: false, reason: check.reason, error: PURCHASE_REFUSAL_MESSAGE[check.reason] },
      { status }
    );
  }

  return NextResponse.json({
    success: true,
    data: { item: toPackageCartItem(check.pkg, check.option, { quantity, giftNote: gift_note }) },
  });
}
