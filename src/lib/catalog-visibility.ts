/**
 * The visibility rule (build prompt §13.2): while FOODSTUFF_ONLY is on, every
 * public read of categories, shops, products, services, packages or search
 * results keeps only rows whose category has `categories.is_visible = true`.
 *
 * Server-only. Two properties are load-bearing:
 *
 * 1. **It fails closed.** If the `categories` table cannot be read — migration
 *    024 not applied yet, Supabase unreachable — the answer is "Foodstuff only",
 *    the launch configuration, never "everything". A missing table must not be
 *    the thing that reopens 45 hidden categories.
 *
 * 2. **Changes land within a minute.** Answers are cached per server instance
 *    for {@link TTL_MS}; the admin toggle also clears the cache on the instance
 *    that served it, so the admin sees their own change immediately and every
 *    other instance converges inside the TTL — the "within one minute" in §13.6.
 *
 * With FOODSTUFF_ONLY off there is no rule at all (`null`): the full
 * marketplace is visible regardless of the toggles, which is what "turning
 * FOODSTUFF_ONLY off restores the other categories" means.
 */
import { FOODSTUFF_CATEGORY_ID, isFoodstuffOnly } from "@/lib/storefront-mode";
import { createPublicClient, SUPABASE_CONFIGURED } from "@/lib/supabase/public";

const TTL_MS = 30_000;
const FAIL_CLOSED: ReadonlySet<string> = new Set([FOODSTUFF_CATEGORY_ID]);

let cache: { ids: ReadonlySet<string>; at: number } | null = null;

/**
 * The visible category ids, or `null` when nothing is restricted
 * (FOODSTUFF_ONLY off).
 */
export async function getVisibleCategoryIds(): Promise<ReadonlySet<string> | null> {
  if (!isFoodstuffOnly()) return null;
  if (cache && Date.now() - cache.at < TTL_MS) return cache.ids;
  if (!SUPABASE_CONFIGURED) return FAIL_CLOSED;

  let ids: ReadonlySet<string>;
  try {
    const { data, error } = await createPublicClient()
      .from("categories")
      .select("id")
      .eq("is_visible", true);
    if (error) throw error;
    ids = new Set((data ?? []).map((row: { id: string }) => row.id));
  } catch (err) {
    console.error(
      "[catalog-visibility] categories unreadable — failing closed to Foodstuff only. Is migration 024 applied?",
      err
    );
    ids = FAIL_CLOSED;
  }
  // Cache the fail-closed answer too, so a missing table costs one failed query
  // per TTL rather than one per request.
  cache = { ids, at: Date.now() };
  return ids;
}

/** Drop this instance's cached answer — called after an admin toggle. */
export function invalidateVisibilityCache(): void {
  cache = null;
}

/** Is this marketplace category public right now? */
export async function isCategoryPublic(categoryId: string | null | undefined): Promise<boolean> {
  const visible = await getVisibleCategoryIds();
  if (visible === null) return true;
  return Boolean(categoryId && visible.has(categoryId));
}

/** Packages all belong to Foodstuff — hiding it in admin hides every package. */
export function packagesArePublic(): Promise<boolean> {
  return isCategoryPublic(FOODSTUFF_CATEGORY_ID);
}

/**
 * The visible marketplace category ids as an array for a PostgREST `.in()`
 * filter, or `null` when unrestricted. Foodstuff is dropped: it holds packages,
 * not shops, so it never matches a `shops.category_id`.
 */
export async function visibleShopCategoryIds(): Promise<string[] | null> {
  const visible = await getVisibleCategoryIds();
  if (visible === null) return null;
  return [...visible].filter((id) => id !== FOODSTUFF_CATEGORY_ID);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * May the public see this shop (by id or slug) — and therefore its products,
 * services and reviews? Always true with FOODSTUFF_ONLY off. Fails closed: a
 * shop whose category cannot be read is treated as hidden.
 */
export async function shopIsPublic(shopIdOrSlug: string): Promise<boolean> {
  const visible = await visibleShopCategoryIds();
  if (visible === null) return true;
  if (visible.length === 0 || !SUPABASE_CONFIGURED) return false;
  try {
    const column = UUID_RE.test(shopIdOrSlug) ? "id" : "slug";
    const { data } = await createPublicClient()
      .from("shops")
      .select("category_id")
      .eq(column, shopIdOrSlug)
      .maybeSingle();
    const category = (data as { category_id?: string | null } | null)?.category_id;
    return Boolean(category && visible.includes(category));
  } catch {
    return false;
  }
}
