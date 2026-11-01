/**
 * Database access layer — maps Supabase snake_case rows to the app's camelCase types.
 * Falls back to mock data when Supabase is not configured.
 */

import type { Shop, Service, Product, Review, FoodstuffBasket, FoodstuffOrder, FoodstuffOrderStatus } from "@/types";

const SUPABASE_CONFIGURED =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_URL !== "your_supabase_project_url";

// ─── Row mappers ─────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapShop(row: any): Shop {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? "",
    shortDescription: row.short_description ?? "",
    categoryId: row.category_id ?? "",
    categoryName: row.category_name ?? "",
    owner: row.owner_id ?? "",
    rating: Number(row.rating) || 0,
    reviewCount: row.review_count || 0,
    location: {
      address: row.location?.address ?? "",
      city: row.location?.city ?? "",
      state: row.location?.state ?? "",
      lat: row.lat != null ? Number(row.lat) : undefined,
      lng: row.lng != null ? Number(row.lng) : undefined,
    },
    flutterwave_subaccount_id: row.flutterwave_subaccount_id ?? null,
    settlement_bank_code: row.settlement_bank_code ?? null,
    settlement_account_number: row.settlement_account_number ?? null,
    settlement_account_name: row.settlement_account_name ?? null,
    contact: {
      phone: row.contact?.phone ?? "",
      email: row.contact?.email ?? "",
      whatsapp: row.contact?.whatsapp,
    },
    hours: {
      open: row.hours?.open ?? "9:00 AM",
      close: row.hours?.close ?? "6:00 PM",
      days: row.hours?.days ?? "Mon – Sat",
    },
    images: {
      thumbnail:
        row.images?.thumbnail ||
        "https://placehold.co/400x300/16a34a/white?text=Shop",
      banner:
        row.images?.banner ||
        "https://placehold.co/1200x400/16a34a/white?text=Banner",
      gallery: Array.isArray(row.images?.gallery) ? row.images.gallery : [],
    },
    video: {
      url: row.video?.url || "",
      thumbnail: row.video?.thumbnail || "",
    },
    tags: row.tags ?? [],
    isVerified: row.is_verified ?? false,
    isFeatured: row.is_featured ?? false,
    isElite: row.is_elite ?? false,
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapService(row: any): Service {
  return {
    id: row.id,
    shopId: row.shop_id,
    name: row.name,
    description: row.description ?? "",
    price: Number(row.price),
    priceType: row.price_type ?? "fixed",
    duration: row.duration,
    categoryId: row.category_id ?? "",
    image: row.image || undefined,
    gallery: Array.isArray(row.gallery) ? row.gallery : [],
    isAvailable: row.is_available ?? true,
    service_type: row.service_type ?? "in_store",
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapProduct(row: any): Product {
  return {
    id: row.id,
    shopId: row.shop_id,
    name: row.name,
    description: row.description ?? "",
    price: Number(row.price),
    originalPrice: row.original_price ? Number(row.original_price) : undefined,
    image:
      row.image ||
      "https://placehold.co/400x400/16a34a/white?text=Product",
    gallery: Array.isArray(row.gallery) ? row.gallery : [],
    categoryId: row.category_id ?? "",
    inStock: row.in_stock ?? true,
    quantity: row.quantity,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapReview(row: any): Review {
  return {
    id: row.id,
    shopId: row.shop_id,
    customerName: row.customer_name,
    customerAvatar: row.customer_avatar,
    rating: row.rating,
    comment: row.comment ?? "",
    date: row.created_at ?? new Date().toISOString(),
  };
}

// ─── Query functions ──────────────────────────────────────────────────────────

export async function dbGetShops(filters?: {
  query?: string;
  /**
   * The member ids of whichever category scope is active. A leaf arrives as a
   * one-element array; a group arrives as all of its leaves. One field rather
   * than a `categoryId` plus a `categoryIds`, so there is no way to set both
   * and have to decide which wins down here.
   */
  categoryIds?: string[] | null;
  city?: string;
  sortBy?: string;
  verifiedOnly?: boolean;
  featured?: boolean;
  elite?: boolean;
  limit?: number;
}): Promise<Shop[]> {
  if (!SUPABASE_CONFIGURED) {
    const { shops } = await import("./data/shops");
    const { filterShops } = await import("./utils");
    return filterShops(shops, {
      query: filters?.query ?? "",
      categoryIds: filters?.categoryIds ?? null,
      sortBy:
        (filters?.sortBy as
          | "relevance"
          | "rating"
          | "price_low"
          | "price_high"
          | "newest") ?? "relevance",
      verifiedOnly: filters?.verifiedOnly ?? false,
    });
  }

  const { createClient } = await import("./supabase/server");
  const supabase = await createClient();

  let dbQuery = supabase.from("shops").select("*");

  if (filters?.query) {
    dbQuery = dbQuery.or(
      `name.ilike.%${filters.query}%,description.ilike.%${filters.query}%`
    );
  }
  if (filters?.categoryIds?.length) {
    dbQuery = dbQuery.in("category_id", filters.categoryIds);
  }
  if (filters?.verifiedOnly) dbQuery = dbQuery.eq("is_verified", true);
  if (filters?.featured) dbQuery = dbQuery.eq("is_featured", true);
  if (filters?.elite) dbQuery = dbQuery.eq("is_elite", true);
  if (filters?.city) {
    dbQuery = dbQuery.or(
      `location->>city.ilike.%${filters.city}%,location->>state.ilike.%${filters.city}%`
    );
  }

  // The display rule: a shop needs a thumbnail, a banner, and at least one
  // gallery image to be listed. In SQL, not in JS — `.limit()` below cuts the
  // page, and filtering after the cut would hand back a short or empty page while
  // more displayable shops sit just past it. `images_complete` is the generated
  // column from migration 021; `shopImagesComplete()` in utils.ts is its twin and
  // the mock path's half of this same rule, so the two must agree.
  dbQuery = dbQuery.eq("images_complete", true);

  // Elite is the primary key, the requested sort the secondary — so an elite shop
  // leads under every sort while each tier keeps the order the visitor asked for.
  // PostgREST applies chained `.order()` calls in sequence, which is the multi-key
  // sort this needs (there is no cross-call transaction to lean on, and none is
  // needed). With nothing approved every row is `is_elite = false`, so this
  // collapses to exactly the previous single-key ordering.
  if (filters?.sortBy === "rating") {
    dbQuery = dbQuery
      .order("is_elite", { ascending: false })
      .order("rating", { ascending: false });
  } else {
    dbQuery = dbQuery
      .order("is_elite", { ascending: false })
      .order("created_at", { ascending: false });
  }

  if (filters?.limit) dbQuery = dbQuery.limit(filters.limit);

  const { data, error } = await dbQuery;
  if (error || !data) return [];
  return data.map(mapShop);
}

export async function dbGetShopById(shopId: string): Promise<Shop | null> {
  if (!SUPABASE_CONFIGURED) {
    const { getShopById } = await import("./utils");
    return getShopById(shopId) ?? null;
  }

  const { createClient } = await import("./supabase/server");
  const supabase = await createClient();

  // Detect UUID up front. The previous "try id, fall back to slug" pattern
  // broke for slug lookups because Postgres raises an `invalid_text_representation`
  // error when a non-UUID string is compared against the UUID-typed id column,
  // and we were treating any non-null error as "give up" instead of falling
  // back to the slug. Result: every clicked search suggestion 404'd.
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(shopId);

  if (isUuid) {
    const { data, error } = await supabase
      .from("shops")
      .select("*")
      .eq("id", shopId)
      .maybeSingle();
    if (!error && data) return mapShop(data);
    // Fall through to slug lookup — extremely unlikely (a slug that looks
    // like a UUID), but cheap to cover.
  }

  const { data, error } = await supabase
    .from("shops")
    .select("*")
    .eq("slug", shopId)
    .maybeSingle();

  if (error || !data) return null;
  return mapShop(data);
}

export async function dbGetServicesByShopId(shopId: string): Promise<Service[]> {
  if (!SUPABASE_CONFIGURED) {
    const { getServicesByShopId } = await import("./utils");
    return getServicesByShopId(shopId);
  }

  const { createClient } = await import("./supabase/server");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map(mapService);
}

export async function dbGetProductsByShopId(shopId: string): Promise<Product[]> {
  if (!SUPABASE_CONFIGURED) {
    const { getProductsByShopId } = await import("./utils");
    return getProductsByShopId(shopId);
  }

  const { createClient } = await import("./supabase/server");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map(mapProduct);
}

export async function dbGetReviewsByShopId(shopId: string): Promise<Review[]> {
  if (!SUPABASE_CONFIGURED) {
    const { getReviewsByShopId } = await import("./utils");
    return getReviewsByShopId(shopId);
  }

  const { createClient } = await import("./supabase/server");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("reviews")
    .select("*")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map(mapReview);
}

export async function dbGetFeaturedShops(): Promise<Shop[]> {
  return dbGetShops({ featured: true, limit: 8 });
}

// ─── Foodstuff & Market Shopper (GreenPack Fresh) ───────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapFoodstuffOrder(row: any): FoodstuffOrder {
  return {
    id: row.id,
    orderReference: row.order_reference,
    customerId: row.customer_id ?? "",
    customerName: row.customer_name ?? "",
    customerPhone: row.customer_phone ?? "",
    customerEmail: row.customer_email ?? undefined,
    orderType: row.order_type,
    basketId: row.basket_id ?? undefined,
    basketName: row.basket_name ?? undefined,
    shoppingList: Array.isArray(row.shopping_list) ? row.shopping_list : [],
    marketId: row.market_id,
    marketName: row.market_name,
    deliveryDistrictId: row.delivery_district_id,
    deliveryDistrictName: row.delivery_district_name,
    deliveryAddress: row.delivery_address,
    deliveryWindow: row.delivery_window,
    distanceKm: Number(row.distance_km) || 5.0,
    heavyItemsCount: Number(row.heavy_items_count) || 0,
    specialInstructions: row.special_instructions ?? undefined,
    pricing: row.pricing ?? {
      goodsCost: 0,
      shoppingFee: 0,
      deliveryFee: 0,
      serviceFee: 0,
      extrasTotal: 0,
      totalFees: 0,
      customerTotal: 0,
    },
    shopperId: row.shopper_id ?? undefined,
    shopperName: row.shopper_name ?? undefined,
    shopperPhone: row.shopper_phone ?? undefined,
    riderPayout: row.rider_payout ?? {
      deliveryPay: 0,
      shoppingCut: 0,
      heavyShare: 0,
      totalRiderPay: 0,
    },
    receiptPhotoUrl: row.receipt_photo_url ?? undefined,
    goodsPhotos: Array.isArray(row.goods_photos) ? row.goods_photos : [],
    status: row.status,
    createdAt: row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? new Date().toISOString(),
    shoppingStartedAt: row.shopping_started_at ?? undefined,
    shoppingCompletedAt: row.shopping_completed_at ?? undefined,
    deliveredAt: row.delivered_at ?? undefined,
  };
}

export async function dbGetFoodstuffBaskets(): Promise<FoodstuffBasket[]> {
  const { FOODSTUFF_BASKETS } = await import("./data/foodstuff-baskets");
  if (!SUPABASE_CONFIGURED) {
    return FOODSTUFF_BASKETS;
  }

  try {
    const { createClient } = await import("./supabase/server");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("foodstuff_baskets")
      .select("*")
      .eq("is_active", true)
      .order("is_popular", { ascending: false });

    if (error || !data || data.length === 0) {
      return FOODSTUFF_BASKETS;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return data.map((row: any) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      badge: row.badge,
      subtitle: row.subtitle,
      description: row.description,
      category: row.category,
      servings: row.servings,
      estimatedGoodsCost: Number(row.estimated_goods_cost),
      defaultMarketId: row.default_market_id,
      items: Array.isArray(row.items) ? row.items : [],
      imageUrl: row.image_url,
      isPopular: row.is_popular ?? false,
    }));
  } catch {
    return FOODSTUFF_BASKETS;
  }
}

export async function dbGetFoodstuffBasketBySlug(slug: string): Promise<FoodstuffBasket | null> {
  const baskets = await dbGetFoodstuffBaskets();
  return baskets.find((b) => b.slug === slug || b.id === slug) || null;
}

export async function dbGetFoodstuffOrders(filter?: {
  customerId?: string;
  shopperId?: string;
  status?: FoodstuffOrderStatus;
  limit?: number;
}): Promise<FoodstuffOrder[]> {
  if (!SUPABASE_CONFIGURED) {
    const { MOCK_FOODSTUFF_ORDERS } = await import("./data/mock-foodstuff-orders");
    let orders = [...MOCK_FOODSTUFF_ORDERS];
    if (filter?.customerId) {
      orders = orders.filter((o) => o.customerId === filter.customerId);
    }
    if (filter?.shopperId) {
      orders = orders.filter((o) => o.shopperId === filter.shopperId);
    }
    if (filter?.status) {
      orders = orders.filter((o) => o.status === filter.status);
    }
    return orders.slice(0, filter?.limit ?? 50);
  }

  const { createClient } = await import("./supabase/server");
  const supabase = await createClient();

  let query = supabase.from("foodstuff_orders").select("*").order("created_at", { ascending: false });

  if (filter?.customerId) {
    query = query.eq("customer_id", filter.customerId);
  }
  if (filter?.shopperId) {
    query = query.eq("shopper_id", filter.shopperId);
  }
  if (filter?.status) {
    query = query.eq("status", filter.status);
  }
  if (filter?.limit) {
    query = query.limit(filter.limit);
  }

  const { data, error } = await query;
  if (error || !data) {
    const { MOCK_FOODSTUFF_ORDERS } = await import("./data/mock-foodstuff-orders");
    return MOCK_FOODSTUFF_ORDERS;
  }

  return data.map(mapFoodstuffOrder);
}

export async function dbGetFoodstuffOrderById(idOrRef: string): Promise<FoodstuffOrder | null> {
  if (!SUPABASE_CONFIGURED) {
    const { MOCK_FOODSTUFF_ORDERS } = await import("./data/mock-foodstuff-orders");
    return MOCK_FOODSTUFF_ORDERS.find((o) => o.id === idOrRef || o.orderReference === idOrRef) || null;
  }

  const { createClient } = await import("./supabase/server");
  const supabase = await createClient();

  // Try by id (uuid) or order_reference
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrRef);
  const column = isUuid ? "id" : "order_reference";

  const { data, error } = await supabase.from("foodstuff_orders").select("*").eq(column, idOrRef).maybeSingle();

  if (error || !data) {
    const { MOCK_FOODSTUFF_ORDERS } = await import("./data/mock-foodstuff-orders");
    return MOCK_FOODSTUFF_ORDERS.find((o) => o.id === idOrRef || o.orderReference === idOrRef) || null;
  }

  return mapFoodstuffOrder(data);
}

export async function dbCreateFoodstuffOrder(
  order: Omit<FoodstuffOrder, "id" | "createdAt" | "updatedAt">
): Promise<FoodstuffOrder> {
  const now = new Date().toISOString();

  if (!SUPABASE_CONFIGURED) {
    const { MOCK_FOODSTUFF_ORDERS } = await import("./data/mock-foodstuff-orders");
    const newOrder: FoodstuffOrder = {
      ...order,
      id: `f-order-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
    };
    MOCK_FOODSTUFF_ORDERS.unshift(newOrder);
    return newOrder;
  }

  const { createAdminClient } = await import("./supabase/admin");
  const adminClient = createAdminClient();

  const insertRow = {
    order_reference: order.orderReference,
    customer_id: order.customerId && order.customerId !== "guest" ? order.customerId : null,
    customer_name: order.customerName,
    customer_phone: order.customerPhone,
    customer_email: order.customerEmail ?? null,
    order_type: order.orderType,
    basket_id: order.basketId ?? null,
    basket_name: order.basketName ?? null,
    shopping_list: order.shoppingList,
    market_id: order.marketId,
    market_name: order.marketName,
    delivery_district_id: order.deliveryDistrictId,
    delivery_district_name: order.deliveryDistrictName,
    delivery_address: order.deliveryAddress,
    delivery_window: order.deliveryWindow,
    distance_km: order.distanceKm,
    heavy_items_count: order.heavyItemsCount,
    special_instructions: order.specialInstructions ?? null,
    pricing: order.pricing,
    shopper_id: order.shopperId ?? null,
    shopper_name: order.shopperName ?? null,
    shopper_phone: order.shopperPhone ?? null,
    rider_payout: order.riderPayout,
    receipt_photo_url: order.receiptPhotoUrl ?? null,
    goods_photos: order.goodsPhotos ?? [],
    status: order.status,
    created_at: now,
    updated_at: now,
  };

  const { data, error } = await adminClient.from("foodstuff_orders").insert(insertRow).select("*").single();

  if (error || !data) {
    throw new Error(`Failed to create foodstuff order: ${error?.message || "Unknown error"}`);
  }

  return mapFoodstuffOrder(data);
}

export async function dbUpdateFoodstuffOrder(
  id: string,
  updates: Partial<FoodstuffOrder>
): Promise<FoodstuffOrder | null> {
  const now = new Date().toISOString();

  if (!SUPABASE_CONFIGURED) {
    const { MOCK_FOODSTUFF_ORDERS } = await import("./data/mock-foodstuff-orders");
    const index = MOCK_FOODSTUFF_ORDERS.findIndex((o) => o.id === id || o.orderReference === id);
    if (index === -1) return null;
    const existing = MOCK_FOODSTUFF_ORDERS[index];
    const updated: FoodstuffOrder = {
      ...existing,
      ...updates,
      updatedAt: now,
    };
    MOCK_FOODSTUFF_ORDERS[index] = updated;
    return updated;
  }

  const { createAdminClient } = await import("./supabase/admin");
  const adminClient = createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rowUpdates: Record<string, any> = {
    updated_at: now,
  };

  if (updates.status !== undefined) rowUpdates.status = updates.status;
  if (updates.shopperId !== undefined) rowUpdates.shopper_id = updates.shopperId;
  if (updates.shopperName !== undefined) rowUpdates.shopper_name = updates.shopperName;
  if (updates.shopperPhone !== undefined) rowUpdates.shopper_phone = updates.shopperPhone;
  if (updates.receiptPhotoUrl !== undefined) rowUpdates.receipt_photo_url = updates.receiptPhotoUrl;
  if (updates.goodsPhotos !== undefined) rowUpdates.goods_photos = updates.goodsPhotos;
  if (updates.pricing !== undefined) rowUpdates.pricing = updates.pricing;
  if (updates.riderPayout !== undefined) rowUpdates.rider_payout = updates.riderPayout;
  if (updates.shoppingList !== undefined) rowUpdates.shopping_list = updates.shoppingList;
  if (updates.shoppingStartedAt !== undefined) rowUpdates.shopping_started_at = updates.shoppingStartedAt;
  if (updates.shoppingCompletedAt !== undefined) rowUpdates.shopping_completed_at = updates.shoppingCompletedAt;
  if (updates.deliveredAt !== undefined) rowUpdates.delivered_at = updates.deliveredAt;

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const column = isUuid ? "id" : "order_reference";

  const { data, error } = await adminClient
    .from("foodstuff_orders")
    .update(rowUpdates)
    .eq(column, id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return mapFoodstuffOrder(data);
}

