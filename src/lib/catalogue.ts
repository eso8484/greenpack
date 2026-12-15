/**
 * The item catalogue (migration 027) — server-only reads.
 *
 * Dual path, like the packages: Supabase when configured, the seed in
 * src/lib/data/packages.ts otherwise or when the read fails. The fallback is
 * safe for the same reason the package fallback is: the seed prices nothing, so
 * it can show the item list but can never make a change chargeable — and the
 * cart and order paths refuse to price from it at all (`fromDatabase`).
 */
import { cache } from "react";
import type { CatalogueItem } from "@/types";
import { SEED_CATALOGUE } from "@/lib/data/packages";
import { createPublicClient, SUPABASE_CONFIGURED } from "@/lib/supabase/public";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapCatalogueItem(row: any): CatalogueItem {
  return {
    id: row.id,
    name: row.name ?? "",
    unitLabel: row.unit_label ?? "",
    priceNgn: row.price_ngn == null ? null : Number(row.price_ngn),
    groupLabel: row.group_label ?? null,
    aliases: Array.isArray(row.aliases) ? row.aliases.map(String) : [],
    isAddable: row.is_addable !== false,
    isActive: row.is_active !== false,
    sortOrder: Number(row.sort_order) || 0,
    // Absent until migration 029 is applied — no photo, never an error.
    imageUrl: typeof row.image_url === "string" && row.image_url ? row.image_url : null,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface CatalogueRead {
  items: CatalogueItem[];
  fromDatabase: boolean;
}

/** Active items, read once per request. */
export const readCatalogue = cache(async (): Promise<CatalogueRead> => {
  const seed = () => SEED_CATALOGUE.filter((c) => c.isActive);
  if (!SUPABASE_CONFIGURED) return { items: seed(), fromDatabase: false };
  try {
    const { data, error } = await createPublicClient()
      .from("catalogue_items")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return { items: (data ?? []).map(mapCatalogueItem), fromDatabase: true };
  } catch (err) {
    console.error(
      "[catalogue] database read failed — serving the seed items (nothing changeable). Is migration 027 applied?",
      err
    );
    return { items: seed(), fromDatabase: false };
  }
});
