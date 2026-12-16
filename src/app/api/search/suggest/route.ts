import { NextResponse } from "next/server";
import { categories } from "@/lib/data/categories";
import { shopImagesComplete } from "@/lib/utils";
import { isFoodstuffOnly } from "@/lib/storefront-mode";
import { getPublicPackages } from "@/lib/packages";
import { hitSummary, searchPackages } from "@/lib/package-search";
import { likeTerm } from "@/lib/postgrest-text";

/**
 * Lightweight autocomplete endpoint for the header + hero search bars.
 *
 * Returns up to 12 suggestions across shops, services, products, and
 * categories — matched against the user's query (partial, case-insensitive).
 * Results are intentionally thin (label/sublabel/href/icon only) so the
 * dropdown stays fast even on slow connections.
 *
 * The full search page at /api/search returns rich Shop/Service/Product
 * objects — this endpoint is purely UI-facing and not a replacement.
 */

export const dynamic = "force-dynamic";

export interface Suggestion {
  type: "package" | "shop" | "service" | "product" | "category";
  label: string;
  sublabel?: string;
  href: string;
  icon?: string;
  image?: string;
}

const SUPABASE_CONFIGURED =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_URL !== "your_supabase_project_url";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawQuery = searchParams.get("q") ?? "";
    const query = rawQuery.trim();

    if (query.length < 1) {
      return NextResponse.json({ success: true, data: [] });
    }

    const normalized = query.toLowerCase();

    // Packages first, always. In Foodstuff-only mode they are the ONLY answer
    // (build prompt §13.3): no shop, service, product or category — hidden
    // categories must never appear in suggestions — so return before the
    // marketplace queries below even run.
    const packageMatches: Suggestion[] = searchPackages(await getPublicPackages(), query)
      .slice(0, 6)
      .map((hit) => ({
        type: "package",
        label: hit.pkg.name,
        sublabel: hitSummary(hit),
        href: `/packages/${hit.pkg.slug}`,
      }));

    if (isFoodstuffOnly()) {
      return NextResponse.json({ success: true, data: packageMatches });
    }

    // Category matches come from the static list — instant, no DB hit.
    const categoryMatches: Suggestion[] = categories
      .filter(
        (cat) =>
          cat.name.toLowerCase().includes(normalized) ||
          cat.slug.toLowerCase().includes(normalized)
      )
      .slice(0, 3)
      .map((cat) => ({
        type: "category",
        label: cat.name,
        sublabel: `${cat.shopCount} shops`,
        href: `/browse?category=${cat.slug}`,
        icon: cat.icon,
      }));

    if (!SUPABASE_CONFIGURED) {
      // Mock fallback — fetch from mock data files.
      const [{ shops }, { services }, { products }] = await Promise.all([
        import("@/lib/data/shops"),
        import("@/lib/data/services"),
        import("@/lib/data/products"),
      ]);

      // The display rule, applied once and reused. Every suggestion below that
      // carries a shop link is gated on this set, services and products
      // included: /shop/[shopId] applies the same rule to anyone who is not the
      // owner, so a suggestion pointing at a hidden shop is a dead link — worse
      // than no suggestion at all. See shopImagesComplete() in utils.ts.
      const displayableShops = shops.filter((shop) =>
        shopImagesComplete(shop.images)
      );

      const shopMatches: Suggestion[] = displayableShops
        .filter(
          (shop) =>
            shop.name.toLowerCase().includes(normalized) ||
            shop.shortDescription?.toLowerCase().includes(normalized) ||
            shop.categoryName?.toLowerCase().includes(normalized) ||
            shop.tags?.some((t) => t.toLowerCase().includes(normalized))
        )
        .slice(0, 6)
        .map((shop) => ({
          type: "shop",
          label: shop.name,
          sublabel: shop.categoryName,
          href: `/shop/${shop.slug || shop.id}`,
          image: shop.images?.thumbnail,
        }));

      const serviceMatches: Suggestion[] = services
        .filter(
          (service) =>
            service.name.toLowerCase().includes(normalized) &&
            displayableShops.some((s) => s.id === service.shopId)
        )
        .slice(0, 3)
        .map((service) => {
          const shop = shops.find((s) => s.id === service.shopId);
          return {
            type: "service" as const,
            label: service.name,
            sublabel: shop ? `at ${shop.name}` : undefined,
            href: shop ? `/shop/${shop.slug || shop.id}` : "/browse",
          };
        });

      const productMatches: Suggestion[] = products
        .filter(
          (product) =>
            product.name.toLowerCase().includes(normalized) &&
            displayableShops.some((s) => s.id === product.shopId)
        )
        .slice(0, 3)
        .map((product) => {
          const shop = shops.find((s) => s.id === product.shopId);
          return {
            type: "product" as const,
            label: product.name,
            sublabel: shop ? `at ${shop.name}` : undefined,
            href: shop ? `/shop/${shop.slug || shop.id}` : "/browse",
            image: product.image,
          };
        });

      return NextResponse.json({
        success: true,
        data: dedupe([...packageMatches, ...shopMatches, ...categoryMatches, ...serviceMatches, ...productMatches]),
      });
    }

    // Supabase path. The text goes inside PostgREST filter strings, where a
    // comma or bracket would add a condition of its own: likeTerm() strips
    // those and escapes the LIKE wildcards.
    const safeQuery = likeTerm(normalized);

    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();

    const [shopsRes, servicesRes, productsRes] = await Promise.all([
      supabase
        .from("shops")
        .select("id, slug, name, category_name, images, short_description")
        .or(
          `name.ilike.%${safeQuery}%,short_description.ilike.%${safeQuery}%,category_name.ilike.%${safeQuery}%`
        )
        // The display rule, before `.limit(6)` — filtering after the cut would
        // return a short page while displayable shops sit just past it. Same
        // generated column migration 021 adds and dbGetShops() filters on.
        .eq("images_complete", true)
        .limit(6),
      // Same rule on the services and products queries. Filtering an embedded
      // many-to-one resource narrows the *parent* rows (the pattern is already
      // used in orders/[orderId]/route.ts), so a service whose shop is not yet
      // displayable simply does not surface — and the filter runs before
      // `.limit(3)`, for the same reason it does on the shops query.
      supabase
        .from("services")
        .select("id, name, shops(name, slug)")
        .ilike("name", `%${safeQuery}%`)
        .eq("shops.images_complete", true)
        .limit(3),
      supabase
        .from("products")
        .select("id, name, image, shops(name, slug)")
        .ilike("name", `%${safeQuery}%`)
        .eq("shops.images_complete", true)
        .limit(3),
    ]);

    const shopMatches: Suggestion[] = (shopsRes.data ?? []).map((row) => {
      const images = row.images as { thumbnail?: string } | null;
      return {
        type: "shop",
        label: row.name,
        sublabel: row.category_name ?? undefined,
        href: `/shop/${row.slug || row.id}`,
        image: images?.thumbnail,
      };
    });

    const serviceMatches: Suggestion[] = (servicesRes.data ?? []).map((row) => {
      const shop = row.shops as { name?: string; slug?: string } | null;
      return {
        type: "service",
        label: row.name,
        sublabel: shop?.name ? `at ${shop.name}` : undefined,
        href: shop?.slug ? `/shop/${shop.slug}` : "/browse",
      };
    });

    const productMatches: Suggestion[] = (productsRes.data ?? []).map((row) => {
      const shop = row.shops as { name?: string; slug?: string } | null;
      return {
        type: "product",
        label: row.name,
        sublabel: shop?.name ? `at ${shop.name}` : undefined,
        href: shop?.slug ? `/shop/${shop.slug}` : "/browse",
        image: typeof row.image === "string" ? row.image : undefined,
      };
    });

    return NextResponse.json({
      success: true,
      data: dedupe([...packageMatches, ...shopMatches, ...categoryMatches, ...serviceMatches, ...productMatches]),
    });
  } catch (err) {
    console.error("GET /api/search/suggest", err);
    return NextResponse.json({ success: false, error: "Failed to fetch suggestions" }, { status: 500 });
  }
}

/**
 * Strip duplicates by label+type and cap to 12 so the dropdown stays compact.
 */
function dedupe(items: Suggestion[]): Suggestion[] {
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const item of items) {
    const key = `${item.type}::${item.label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= 12) break;
  }
  return out;
}
