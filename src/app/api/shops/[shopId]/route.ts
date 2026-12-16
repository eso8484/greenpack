import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { geocodeAddress } from "@/lib/geocode";
import { UpdateShopSchema } from "@/lib/shop-schema";
import { isCategoryPublic } from "@/lib/catalog-visibility";
import { SHOP_PUBLIC_COLUMNS } from "@/lib/shop-columns";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ shopId: string }> }
) {
  try {
    const { shopId } = await params;
    const supabase = await createClient();

    // Detect UUID first — Postgres raises invalid_text_representation when a
    // slug like "my-shop" is compared against the UUID id column, which
    // previously short-circuited the slug fallback and caused 404s.
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(shopId);

    let data: Record<string, unknown> | null = null;

    if (isUuid) {
      const res = await supabase
        .from("shops")
        .select(SHOP_PUBLIC_COLUMNS)
        .eq("id", shopId)
        .maybeSingle();
      if (!res.error && res.data) data = res.data;
    }

    if (!data) {
      const res = await supabase
        .from("shops")
        .select(SHOP_PUBLIC_COLUMNS)
        .eq("slug", shopId)
        .maybeSingle();
      if (res.error && isUuid) {
        // Both lookups failed with errors — surface
        throw res.error;
      }
      data = res.data ?? null;
    }

    // A shop in a hidden category reads exactly like one that does not exist.
    if (!data || !(await isCategoryPublic(data.category_id as string | null))) {
      return NextResponse.json({ success: false, error: "Shop not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("GET /api/shops/[shopId]", err);
    return NextResponse.json({ success: false, error: "Failed to fetch shop" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ shopId: string }> }
) {
  try {
    const { shopId } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    // Confirm ownership before any role transition. This also supplies the
    // previous location for the geocoding comparison later in the handler.
    const { data: existing, error: existingError } = await supabase
      .from("shops")
      .select("location, lat, lng")
      .eq("id", shopId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (existingError) throw existingError;
    if (!existing) {
      return NextResponse.json({ success: false, error: "Shop not found or not yours" }, { status: 404 });
    }

    // Validate before anything mutates — deliberately ahead of the role
    // promotion below, not beside the `.update()` it feeds. The promotion flips
    // a `customer` to `vendor` and that write is not rolled back, so validating
    // afterwards would leave an account promoted by a request whose save was
    // then rejected: the vendor role, and none of the shop edit that justified
    // it. Ownership first (it needs `existing`), body second, side effects last.
    const body = await request.json();
    const parsed = UpdateShopSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    // Recover shops created by an earlier onboarding attempt that did not get
    // as far as flipping the account role. The authenticated owner is allowed
    // to edit this shop already; promoting before the edit makes the account
    // and shop consistent again instead of leaving the seller stranded.
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile) {
      return NextResponse.json({ success: false, error: "Profile not found" }, { status: 404 });
    }

    if (profile.role === "customer") {
      const admin = createAdminClient();
      const { error: roleError } = await admin
        .from("profiles")
        .update({ role: "vendor", updated_at: new Date().toISOString() })
        .eq("id", user.id);

      if (roleError) {
        console.error("Failed to activate vendor role before shop update", roleError);
        return NextResponse.json(
          { success: false, error: "We couldn't activate your vendor account. Please try again." },
          { status: 500 }
        );
      }
    } else if (!["vendor", "admin"].includes(profile.role)) {
      return NextResponse.json(
        { success: false, error: "This account cannot manage a vendor shop." },
        { status: 403 }
      );
    }

    // Columns come from `parsed.data`, never from `body`. The spread that used
    // to be here (`{ ...body }`) made every column on `shops` writable by key
    // injection from a vendor's own session: `trg_guard_shop_elite` covers only
    // `is_elite`, `is_verified`, and `is_featured`, which left `rating`,
    // `review_count`, and `owner_id` reachable. `UpdateShopSchema` strips
    // unknown keys, so `parsed.data` is exactly the writable set — see its
    // header before relaxing that.
    const { data, error } = await supabase
      .from("shops")
      .update({ ...parsed.data, updated_at: new Date().toISOString() })
      .eq("id", shopId)
      .eq("owner_id", user.id)
      .select(SHOP_PUBLIC_COLUMNS)
      .single();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ success: false, error: "Shop not found or not yours" }, { status: 404 });
    }

    // Decide whether we need to (re)geocode
    const oldLoc = (existing?.location ?? {}) as {
      address?: string;
      city?: string;
      state?: string;
    };
    const newLoc = (data.location ?? {}) as {
      address?: string;
      city?: string;
      state?: string;
    };
    const addressChanged =
      oldLoc.address !== newLoc.address ||
      oldLoc.city !== newLoc.city ||
      oldLoc.state !== newLoc.state;
    const missingCoords =
      existing?.lat == null || existing?.lng == null || data.lat == null || data.lng == null;

    if ((addressChanged || missingCoords) && (newLoc.address || newLoc.city || newLoc.state)) {
      try {
        const geo = await geocodeAddress(
          newLoc.address ?? "",
          newLoc.city,
          newLoc.state
        );
        if (geo) {
          const admin = createAdminClient();
          const { data: updated, error: geoUpdateError } = await admin
            .from("shops")
            .update({ lat: geo.lat, lng: geo.lng, updated_at: new Date().toISOString() })
            .eq("id", shopId)
            .select(SHOP_PUBLIC_COLUMNS)
            .single();
          if (geoUpdateError) {
            console.warn("Failed to persist geocoded coords for shop", shopId, geoUpdateError);
          } else if (updated) {
            return NextResponse.json({ success: true, data: updated });
          }
        } else {
          console.warn("Geocoding returned no result for shop", shopId, newLoc);
        }
      } catch (geoErr) {
        console.warn("Geocoding failed for shop", shopId, geoErr);
      }
    }

    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("PUT /api/shops/[shopId]", err);
    return NextResponse.json({ success: false, error: "Failed to update shop" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ shopId: string }> }
) {
  try {
    const { shopId } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { error } = await supabase
      .from("shops")
      .delete()
      .eq("id", shopId)
      .eq("owner_id", user.id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/shops/[shopId]", err);
    return NextResponse.json({ success: false, error: "Failed to delete shop" }, { status: 500 });
  }
}
