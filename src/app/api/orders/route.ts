import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { flutterwaveCheckSubaccount } from "@/lib/flutterwave";
import { PURCHASE_REFUSAL_MESSAGE, resolvePurchasableOptions } from "@/lib/packages";
import { quotePackageDelivery } from "@/lib/delivery-hub";
import { visibleShopCategoryIds } from "@/lib/catalog-visibility";
import { GIFT_NOTE_MAX } from "@/lib/package-utils";
import { CUSTOMISE_MAX_CHANGES, CUSTOMISE_MAX_UNITS, describeProblems } from "@/lib/customisation";
import { existingRequestIds } from "@/lib/ai/ledger";
import { z } from "zod";

const MarketItemFields = {
  shop_id: z.string().uuid(),
  // Required: server re-fetches the row to enforce canonical price/name.
  item_id: z.string().uuid(),
  name: z.string(),
  // `price` is accepted from the client only as a display hint; the server
  // recomputes it from the products/services table before persisting.
  price: z.number().positive(),
  quantity: z.number().int().positive().max(99),
  image: z.string().optional(),
  notes: z.string().max(500).optional(),
};

const ProductItemSchema = z.object({ item_type: z.literal("product"), ...MarketItemFields });
const ServiceItemSchema = z.object({ item_type: z.literal("service"), ...MarketItemFields });

/**
 * A package line. Nothing about its price, name or size label is accepted from
 * the browser — only which package, which size, how many, the card message,
 * and (for a customised box) which items changed to how many units. The box is
 * re-priced here from the database; a change that can't be honoured refuses the
 * order rather than charging for a different box.
 */
const PackageItemSchema = z.object({
  item_type: z.literal("package"),
  package_id: z.string().uuid(),
  package_option_id: z.string().uuid(),
  quantity: z.number().int().positive().max(10),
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
  ai_request_id: z.string().uuid().optional(),
});

const OrderItemSchema = z.discriminatedUnion("item_type", [
  ProductItemSchema,
  ServiceItemSchema,
  PackageItemSchema,
]);

const CreateOrderSchema = z.object({
  total_amount: z.number().positive(),
  subtotal: z.number().nonnegative().optional(),
  delivery_fee: z.number().nonnegative().optional(),
  delivery_distance_km: z.number().nonnegative().nullable().optional(),
  customer_info: z.object({
    fullName: z.string().trim().min(1).max(120),
    email: z.string().email(),
    phone: z.string().trim().min(3).max(30),
    address: z.string().max(400).optional(),
    message: z.string().max(500).optional(),
    // Coords from the customer's selected delivery address — used to compute
    // courier distance + navigation on the delivery record.
    lat: z.number().finite().optional(),
    lng: z.number().finite().optional(),
  }),
  needs_delivery: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
  /**
   * One per checkout attempt, generated in the browser. A repeat of the same
   * key — a double tap on Pay, a retry after a dropped connection — returns the
   * order already written instead of writing a second one. The unique index in
   * migration 025 makes that hold even when two requests race.
   */
  idempotency_key: z.string().uuid().optional(),
  items: z.array(OrderItemSchema).min(1).max(30),
});

type PackageLine = z.infer<typeof PackageItemSchema>;
type MarketLine = z.infer<typeof ProductItemSchema> | z.infer<typeof ServiceItemSchema>;
type CreateOrderInput = z.infer<typeof CreateOrderSchema>;
type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function findOrderByKey(supabase: ServerClient, customerId: string, key: string) {
  const { data } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .eq("customer_id", customerId)
    .eq("idempotency_key", key)
    .maybeSingle();
  return data;
}

function isUniqueViolation(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && (err as { code?: string }).code === "23505");
}

/**
 * A package order: Green Pack Delight is the seller, so there is no shop, no
 * payout split, and the delivery fee is computed here from the packing hub —
 * never taken from the request.
 */
async function createPackageOrder(
  supabase: ServerClient,
  userId: string,
  input: CreateOrderInput,
  lines: PackageLine[]
) {
  const checks = await resolvePurchasableOptions(
    lines.map((l) => ({
      packageId: l.package_id,
      optionId: l.package_option_id,
      customisation: (l.customisation?.items ?? []).map((c) => ({ itemId: c.item_id, units: c.units })),
    })),
    { requireDatabase: true }
  );
  const refused = checks.find((c) => !c.ok);
  if (refused && !refused.ok) {
    return NextResponse.json(
      {
        success: false,
        reason: refused.reason,
        error: describeProblems(refused.problems) ?? PURCHASE_REFUSAL_MESSAGE[refused.reason],
      },
      { status: refused.reason === "catalogue_unavailable" ? 503 : 409 }
    );
  }

  // Which recommendation each line came from — kept only if it is a real one.
  const knownRequests = await existingRequestIds(
    lines.map((l) => l.ai_request_id).filter((id): id is string => Boolean(id))
  );

  const { lat, lng } = input.customer_info;
  if (typeof lat !== "number" || typeof lng !== "number" || !input.customer_info.address?.trim()) {
    return NextResponse.json(
      { success: false, error: "Choose your delivery address from the suggestions so we can deliver your package." },
      { status: 400 }
    );
  }
  const quote = quotePackageDelivery(lat, lng);
  if (!quote.ok) {
    return NextResponse.json({ success: false, error: quote.reason }, { status: 409 });
  }

  const rows = lines.map((line, i) => {
    const check = checks[i];
    if (!check.ok) throw new Error("unreachable");
    return {
      item_type: "package" as const,
      shop_id: null,
      item_id: check.option.id,
      package_id: check.pkg.id,
      package_option_id: check.option.id,
      name: check.pkg.name,
      option_label: check.option.label,
      // The box price: the size's price plus what the changes add (swap
      // pricing never takes it below the size's price).
      price: (check.option.priceNgn as number) + (check.customisation?.surchargeNgn ?? 0),
      quantity: line.quantity,
      image: check.pkg.imageUrl,
      gift_note: line.gift_note?.trim() || null,
      // Sent only when set, so a plain package order still writes against a
      // database without migration 027's columns.
      ...(check.customisation ? { customisation: check.customisation } : {}),
      ...(line.ai_request_id && knownRequests.has(line.ai_request_id) ? { ai_request_id: line.ai_request_id } : {}),
    };
  });

  const subtotal = rows.reduce((sum, r) => sum + r.price * r.quantity, 0);
  const total = subtotal + quote.fee;

  // Written with the service role: since migration 026 customers have no
  // INSERT on orders or order_items, so nothing but this route (after the
  // checks above) can create an order or set what it costs.
  const admin = createAdminClient();
  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert({
      customer_id: userId,
      total_amount: total,
      subtotal,
      delivery_fee: quote.fee,
      delivery_distance_km: quote.distanceKm,
      // Green Pack Delight keeps the whole subtotal; the delivery fee is the
      // courier's. There is no vendor to pay out.
      platform_fee: subtotal,
      vendor_payout: 0,
      courier_payout: quote.fee,
      customer_info: input.customer_info,
      needs_delivery: true,
      notes: input.notes,
      payment_provider: "flutterwave",
      payment_currency: "NGN",
      idempotency_key: input.idempotency_key ?? null,
    })
    .select()
    .single();

  if (orderError) {
    if (input.idempotency_key && isUniqueViolation(orderError)) {
      const existing = await findOrderByKey(supabase, userId, input.idempotency_key);
      if (existing) return NextResponse.json({ success: true, data: existing, replayed: true });
    }
    throw orderError;
  }

  const { error: itemsError } = await admin
    .from("order_items")
    .insert(rows.map((row) => ({ ...row, order_id: order.id })));
  if (itemsError) {
    await admin.from("orders").delete().eq("id", order.id).eq("customer_id", userId);
    throw itemsError;
  }

  const { data: fullOrder } = await admin
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", order.id)
    .single();
  return NextResponse.json({ success: true, data: fullOrder }, { status: 201 });
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { items: allItems, idempotency_key, ...orderData } = parsed.data;

    // A repeated checkout attempt returns the order it already wrote.
    if (idempotency_key) {
      const existing = await findOrderByKey(supabase, user.id, idempotency_key);
      if (existing) {
        return NextResponse.json({ success: true, data: existing, replayed: true });
      }
    }

    const packageLines = allItems.filter((i): i is PackageLine => i.item_type === "package");
    const items = allItems.filter((i): i is MarketLine => i.item_type !== "package");

    if (packageLines.length > 0 && items.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Packages are checked out on their own. Please remove the other items, or order them separately.",
        },
        { status: 400 }
      );
    }
    if (packageLines.length > 0) {
      return createPackageOrder(supabase, user.id, parsed.data, packageLines);
    }

    // ── Marketplace order ─────────────────────────────────────────────────────
    // While FOODSTUFF_ONLY is on, a line whose shop sits in a hidden category is
    // refused here even if the request was built by hand (build prompt §13.4).
    const visibleCategories = await visibleShopCategoryIds();
    if (visibleCategories !== null) {
      const ids = Array.from(new Set(items.map((i) => i.shop_id)));
      const { data: lineShops } = await supabase.from("shops").select("id, category_id").in("id", ids);
      const categoryOf = new Map((lineShops ?? []).map((s) => [s.id, s.category_id as string | null]));
      const hidden = items.find((i) => {
        const category = categoryOf.get(i.shop_id);
        return !category || !visibleCategories.includes(category);
      });
      if (hidden) {
        return NextResponse.json(
          { success: false, error: `${hidden.name} is no longer available. Please remove it from your cart.` },
          { status: 409 }
        );
      }
    }

    // SECURITY: recompute every line-item price server-side from the canonical
    // products/services row. Client-supplied `price` is ignored to prevent
    // payment-amount tampering (audit issue: a customer could send price=1 for
    // a ₦50,000 item and pay ₦1). The server uses item_id + item_type as the
    // source of truth.
    const productIds = items
      .filter((i) => i.item_type === "product" && i.item_id)
      .map((i) => i.item_id as string);
    const serviceIds = items
      .filter((i) => i.item_type === "service" && i.item_id)
      .map((i) => i.item_id as string);

    const [productRows, serviceRows] = await Promise.all([
      productIds.length > 0
        ? supabase.from("products").select("id, price, shop_id, name").in("id", productIds)
        : Promise.resolve({ data: [] as Array<{ id: string; price: number; shop_id: string; name: string }>, error: null }),
      serviceIds.length > 0
        ? supabase.from("services").select("id, price, shop_id, name").in("id", serviceIds)
        : Promise.resolve({ data: [] as Array<{ id: string; price: number; shop_id: string; name: string }>, error: null }),
    ]);

    if (productRows.error) throw productRows.error;
    if (serviceRows.error) throw serviceRows.error;

    const priceByProductId = new Map((productRows.data ?? []).map((r) => [r.id, r]));
    const priceByServiceId = new Map((serviceRows.data ?? []).map((r) => [r.id, r]));

    const verifiedItems: typeof items = [];
    let verifiedSubtotal = 0;
    for (const item of items) {
      if (!item.item_id) {
        return NextResponse.json(
          { success: false, error: `Missing item_id for ${item.item_type} '${item.name}'` },
          { status: 400 }
        );
      }
      const source =
        item.item_type === "product"
          ? priceByProductId.get(item.item_id)
          : priceByServiceId.get(item.item_id);
      if (!source) {
        return NextResponse.json(
          { success: false, error: `${item.item_type} not found: ${item.item_id}` },
          { status: 400 }
        );
      }
      if (source.shop_id !== item.shop_id) {
        return NextResponse.json(
          { success: false, error: `shop_id mismatch for ${item.item_type} ${item.item_id}` },
          { status: 400 }
        );
      }
      const canonicalPrice = Number(source.price);
      verifiedSubtotal += canonicalPrice * item.quantity;
      verifiedItems.push({
        ...item,
        name: source.name,
        price: canonicalPrice,
      });
    }

    // ── Payment readiness ────────────────────────────────────────────────────
    // A shop can only take an order once its vendor holds a live Flutterwave
    // subaccount. This check used to live in
    // /api/payments/flutterwave/initialize, which runs *after* the order row
    // exists — so an unpayable shop still produced a pending/unpaid order and
    // the customer hit a payment error instead of a checkout error. Validate
    // first and write nothing that cannot be paid.
    const shopIds = Array.from(new Set(verifiedItems.map((item) => item.shop_id)));
    const { data: orderShops, error: orderShopsError } = await supabase
      .from("shops")
      .select("id, name, flutterwave_subaccount_id")
      .in("id", shopIds);
    if (orderShopsError) throw orderShopsError;

    const shopById = new Map((orderShops ?? []).map((shop) => [shop.id, shop]));
    const unpayable: string[] = [];
    let missingShop = false;

    for (const id of shopIds) {
      const shop = shopById.get(id);
      if (!shop) {
        missingShop = true;
        continue;
      }
      if (!shop.flutterwave_subaccount_id) {
        unpayable.push(shop.name);
        continue;
      }
      // Non-null is not the same as valid. A subaccount created under a
      // different Flutterwave account still reads as set but is rejected at
      // payment time, so confirm it against the provider.
      const check = await flutterwaveCheckSubaccount(shop.flutterwave_subaccount_id);
      if (check.status === "not_found") {
        unpayable.push(shop.name);
        // Clear the dead ID so the shop is honestly reported as not
        // payment-enabled and its vendor is prompted to redo payout setup.
        // Admin client: shops are owner-writable only under RLS.
        await createAdminClient()
          .from("shops")
          .update({
            flutterwave_subaccount_id: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", shop.id);
      }
      // status "unavailable" means the provider is unreachable — fall through
      // and let initialize surface it rather than blocking checkout outright.
    }

    if (missingShop) {
      return NextResponse.json(
        {
          success: false,
          error: "A shop in your cart is no longer available. Please remove it and try again.",
        },
        { status: 409 }
      );
    }

    if (unpayable.length > 0) {
      const label = unpayable.join(", ");
      return NextResponse.json(
        {
          success: false,
          error:
            unpayable.length === 1
              ? `${label} can't accept payments yet — the vendor still needs to finish payout setup, so this order wasn't placed.`
              : `These shops can't accept payments yet: ${label}. Remove them from your cart to continue.`,
        },
        { status: 409 }
      );
    }

    const verifiedDeliveryFee = Number(orderData.delivery_fee ?? 0);
    const verifiedTotal = verifiedSubtotal + verifiedDeliveryFee;

    // Create order with SERVER-COMPUTED totals (ignore body total_amount/subtotal),
    // with the service role — customers have no direct write on orders (026).
    const admin = createAdminClient();
    const { data: order, error: orderError } = await admin
      .from("orders")
      .insert({
        ...orderData,
        total_amount: verifiedTotal,
        subtotal: verifiedSubtotal,
        delivery_fee: verifiedDeliveryFee,
        customer_id: user.id,
        payment_provider: "flutterwave",
        payment_currency: "NGN",
        idempotency_key: idempotency_key ?? null,
      })
      .select()
      .single();

    if (orderError) {
      if (idempotency_key && isUniqueViolation(orderError)) {
        const existing = await findOrderByKey(supabase, user.id, idempotency_key);
        if (existing) return NextResponse.json({ success: true, data: existing, replayed: true });
      }
      throw orderError;
    }

    // Create order items with verified prices.
    const { error: itemsError } = await admin.from("order_items").insert(
      verifiedItems.map((item) => ({ ...item, order_id: order.id }))
    );

    if (itemsError) {
      // Best-effort cleanup so failed item writes do not leave orphan orders.
      await admin.from("orders").delete().eq("id", order.id).eq("customer_id", user.id);
      throw itemsError;
    }

    // Note: Delivery creation moved to payment verification step
    // (only create delivery AFTER payment is confirmed)

    // Return order with items
    const { data: fullOrder } = await admin
      .from("orders")
      .select("*, order_items(*)")
      .eq("id", order.id)
      .single();

    return NextResponse.json({ success: true, data: fullOrder }, { status: 201 });
  } catch (err) {
    console.error("POST /api/orders", err);
    return NextResponse.json({ success: false, error: "Failed to create order" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get("shopId");
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    let query = supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false });

    if (shopId) {
      const role = profile?.role;
      if (!role || !["vendor", "admin"].includes(role)) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }

      if (role !== "admin") {
        const { data: shop, error: shopError } = await supabase
          .from("shops")
          .select("owner_id")
          .eq("id", shopId)
          .single();

        if (shopError || !shop || shop.owner_id !== user.id) {
          return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
        }
      }

      query = supabase
        .from("orders")
        .select("*, order_items!inner(*)")
        .eq("order_items.shop_id", shopId)
        .order("created_at", { ascending: false });
    } else {
      query = query.eq("customer_id", user.id);
    }

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ success: true, data: data ?? [] });
  } catch (err) {
    console.error("GET /api/orders", err);
    return NextResponse.json({ success: false, error: "Failed to fetch orders" }, { status: 500 });
  }
}
