import { NextResponse } from "next/server";
import { z } from "zod";
import { PURCHASE_REFUSAL_MESSAGE, resolvePurchasableOption, resolvePurchasableOptions } from "@/lib/packages";
import { GIFT_NOTE_MAX, toPackageCartItem } from "@/lib/package-utils";
import { CUSTOMISE_MAX_CHANGES, CUSTOMISE_MAX_UNITS, describeProblems } from "@/lib/customisation";
import { markRecommendationAccepted } from "@/lib/ai/ledger";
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
 * A customised box sends `customisation.items` — for each item the shopper
 * changed, the units they want in the box (0 = take it out). The server prices
 * it with the one rule in src/lib/customisation.ts and returns the line with the
 * priced snapshot; a change it can't honour refuses the add, naming the item.
 *
 * It is a gate, not the last line of defence: POST /api/orders re-prices every
 * line again from the database at checkout.
 */
const AddSchema = z.object({
  package_id: z.string().uuid(),
  option_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(20).optional(),
  gift_note: z.string().max(GIFT_NOTE_MAX).optional(),
  customisation: z
    .object({
      items: z
        .array(
          z.object({
            item_id: z.string().uuid(),
            units: z.number().int().min(0).max(CUSTOMISE_MAX_UNITS),
          })
        )
        .max(CUSTOMISE_MAX_CHANGES * 2),
    })
    .optional(),
  /** Set when the shopping assistant recommended this box. */
  ai_request_id: z.string().uuid().optional(),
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

  const { package_id, option_id, quantity, gift_note, customisation, ai_request_id } = parsed.data;
  const changes = (customisation?.items ?? []).map((c) => ({ itemId: c.item_id, units: c.units }));

  // Database truth only: during an outage the seed fallback would answer "not
  // priced", which is the wrong thing to tell a customer.
  const check =
    changes.length > 0
      ? (
          await resolvePurchasableOptions([{ packageId: package_id, optionId: option_id, customisation: changes }], {
            requireDatabase: SUPABASE_CONFIGURED,
          })
        )[0]
      : await resolvePurchasableOption(package_id, option_id, { requireDatabase: SUPABASE_CONFIGURED });

  if (!check.ok) {
    const status =
      check.reason === "catalogue_unavailable"
        ? 503
        : check.reason === "hidden" || check.reason === "option_unavailable"
          ? 404
          : 409;
    return NextResponse.json(
      {
        success: false,
        reason: check.reason,
        error: describeProblems(check.problems) ?? PURCHASE_REFUSAL_MESSAGE[check.reason],
        problems: check.problems ?? [],
      },
      { status }
    );
  }

  // Conversion tracking only: never trusted for price, never required.
  if (ai_request_id) await markRecommendationAccepted(ai_request_id);

  return NextResponse.json({
    success: true,
    data: {
      item: toPackageCartItem(check.pkg, check.option, {
        quantity,
        giftNote: gift_note,
        customisation: check.customisation,
        aiRequestId: ai_request_id,
      }),
    },
  });
}
