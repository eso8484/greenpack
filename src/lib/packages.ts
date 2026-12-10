/**
 * Package reads for the storefront — server-only.
 *
 * Two paths, one catalogue (the dual-path rule in src/lib/db.ts): Supabase when
 * configured, the TypeScript seed in src/lib/data/packages.ts otherwise. Both
 * apply the same three rules, in the same order:
 *
 *   1. the Foodstuff category must be public (src/lib/catalog-visibility.ts);
 *   2. a package must be `is_active` (Soup is not — hidden, not deleted);
 *   3. only `is_active` options are offered.
 *
 * A failed database read falls back to the seed rather than to an empty page.
 * That is safe precisely because the seed prices nothing: a fallback can show
 * the catalogue, but it can never make anything purchasable. The order path
 * goes further and refuses to price from the fallback at all
 * (`resolvePurchasableOption`).
 */
import { cache } from "react";
import type { FoodPackage, PackageCustomisation, PackageItem, PackageOption } from "@/types";
import { SEED_PACKAGES } from "@/lib/data/packages";
import { packagesArePublic } from "@/lib/catalog-visibility";
import { createPublicClient, SUPABASE_CONFIGURED } from "@/lib/supabase/public";
import { activeOptions, isPurchasable } from "@/lib/package-utils";
import { readCatalogue } from "@/lib/catalogue";
import { getStoreSettings } from "@/lib/store-settings";
import {
  priceCustomisation,
  type CustomisationProblem,
  type CustomisationRequestLine,
} from "@/lib/customisation";

// ── Row mappers (snake_case → camelCase) ─────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapOption(row: any): PackageOption {
  return {
    id: row.id,
    packageId: row.package_id,
    label: row.label ?? "",
    serves: row.serves ?? null,
    priceNgn: row.price_ngn == null ? null : Number(row.price_ngn),
    isDefault: Boolean(row.is_default),
    isActive: row.is_active !== false,
    sortOrder: Number(row.sort_order) || 0,
  };
}

export function mapItem(row: any): PackageItem {
  return {
    id: row.id,
    packageId: row.package_id,
    optionId: row.option_id ?? null,
    groupLabel: row.group_label ?? null,
    itemName: row.item_name ?? "",
    quantityText: row.quantity_text ?? "",
    sortOrder: Number(row.sort_order) || 0,
    // Columns from migration 027; absent before it, which reads as "fixed".
    catalogueItemId: row.catalogue_item_id ?? null,
    units: row.units == null ? null : Number(row.units),
  };
}

export function mapPackage(row: any): FoodPackage {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    occasion: row.occasion ?? null,
    shortPromise: row.short_promise ?? "",
    description: row.description ?? "",
    imageUrl: row.image_url || null,
    deliveryNote: row.delivery_note || null,
    bestBeforeNote: row.best_before_note || null,
    sortOrder: Number(row.sort_order) || 0,
    isActive: row.is_active !== false,
    options: Array.isArray(row.package_options) ? row.package_options.map(mapOption) : [],
    items: Array.isArray(row.package_items) ? row.package_items.map(mapItem) : [],
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const PACKAGE_SELECT = "*, package_options(*), package_items(*)";

/** Active packages with only their active options — the public shape. */
function publicShape(packages: FoodPackage[]): FoodPackage[] {
  return packages
    .filter((p) => p.isActive)
    .map((p) => ({ ...p, options: activeOptions(p) }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function seedCatalogue(): FoodPackage[] {
  return publicShape(SEED_PACKAGES);
}

interface ReadResult {
  packages: FoodPackage[];
  /** True when the rows came from the database rather than the seed. */
  fromDatabase: boolean;
}

/**
 * One catalogue read per request. `cache()` memoizes for the life of a single
 * server render, so a package page's `generateMetadata` and the page itself —
 * and a checkout validating several lines — share one round trip instead of
 * repeating it. It never leaks between requests.
 */
const readActivePackages = cache(readActivePackagesUncached);

async function readActivePackagesUncached(): Promise<ReadResult> {
  if (!SUPABASE_CONFIGURED) return { packages: seedCatalogue(), fromDatabase: false };

  try {
    const { data, error } = await createPublicClient()
      .from("packages")
      .select(PACKAGE_SELECT)
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return { packages: publicShape((data ?? []).map(mapPackage)), fromDatabase: true };
  } catch (err) {
    console.error(
      "[packages] database read failed — serving the seed catalogue (nothing purchasable). Is migration 025 applied?",
      err
    );
    return { packages: seedCatalogue(), fromDatabase: false };
  }
}

/** Every package a visitor may see, in sort order. Empty if Foodstuff is hidden. */
export async function getPublicPackages(): Promise<FoodPackage[]> {
  if (!(await packagesArePublic())) return [];
  return (await readActivePackages()).packages;
}

export async function getPublicPackageBySlug(slug: string): Promise<FoodPackage | null> {
  const packages = await getPublicPackages();
  return packages.find((p) => p.slug === slug) ?? null;
}

export type PurchaseRefusal =
  | "hidden" // Foodstuff switched off, or the package is inactive / unknown
  | "option_unavailable" // no such active size on this package
  | "not_priced" // the owner has not set a price yet
  | "catalogue_unavailable" // the database could not be read
  | "customisation_off" // changes were asked for, but the owner has switched them off
  | "customisation_invalid"; // a change can't be honoured (item gone, unpriced, …)

export const PURCHASE_REFUSAL_MESSAGE: Record<PurchaseRefusal, string> = {
  hidden: "This package is no longer available.",
  option_unavailable: "That size is no longer available for this package.",
  not_priced: "This package isn't on sale yet — its price is still being set.",
  catalogue_unavailable: "We couldn't confirm this package right now. Please try again in a moment.",
  customisation_off: "Changing what's inside isn't available right now. You can still order the package as it is.",
  customisation_invalid: "Some of your changes to this box are no longer available. Please review your box.",
};

export type PurchaseCheck =
  | {
      ok: true;
      pkg: FoodPackage;
      option: PackageOption;
      /** The priced changes, or `null` for the package as sold. */
      customisation: PackageCustomisation | null;
      /** Changes dropped by a lenient check (the cart sweep), with why. */
      dropped: CustomisationProblem[];
    }
  | { ok: false; reason: PurchaseRefusal; problems?: CustomisationProblem[] };

export interface PurchaseLine {
  packageId: string;
  optionId: string;
  /** Items the shopper changed: units wanted in the box (0 = take out). */
  customisation?: CustomisationRequestLine[];
}

/**
 * The server's verdict on one package size, used by the cart endpoints and by
 * POST /api/orders. Prices only ever come from here — never from the browser.
 *
 * `requireDatabase` is for the order path: a price is only trusted when it was
 * read from the database, so a fallback read refuses rather than guesses.
 */
export async function resolvePurchasableOption(
  packageId: string,
  optionId: string,
  opts: { requireDatabase?: boolean } = {}
): Promise<PurchaseCheck> {
  const [check] = await resolvePurchasableOptions([{ packageId, optionId }], opts);
  return check;
}

/**
 * The same verdict for several lines, reading the catalogue once — including
 * each line's changes, priced by the one rule in src/lib/customisation.ts.
 *
 * `lenient` is for the cart sweep only: a change that can no longer be honoured
 * is dropped (and reported) instead of refusing the whole line, so a customer
 * keeps their box minus what we can't pack. Adding to the cart and placing an
 * order are strict — nobody is charged for a box other than the one they built.
 */
export async function resolvePurchasableOptions(
  lines: PurchaseLine[],
  { requireDatabase = false, lenient = false }: { requireDatabase?: boolean; lenient?: boolean } = {}
): Promise<PurchaseCheck[]> {
  if (!(await packagesArePublic())) {
    return lines.map(() => ({ ok: false, reason: "hidden" as const }));
  }

  const { packages, fromDatabase } = await readActivePackages();
  if (requireDatabase && !fromDatabase) {
    return lines.map(() => ({ ok: false, reason: "catalogue_unavailable" as const }));
  }

  const anyChanges = lines.some((l) => (l.customisation?.length ?? 0) > 0);
  const [settings, catalogueRead] = anyChanges
    ? await Promise.all([getStoreSettings(), readCatalogue()])
    : [null, null];

  return lines.map(({ packageId, optionId, customisation }): PurchaseCheck => {
    const pkg = packages.find((p) => p.id === packageId);
    if (!pkg) return { ok: false, reason: "hidden" };
    const option = pkg.options.find((o) => o.id === optionId);
    if (!option) return { ok: false, reason: "option_unavailable" };
    if (!isPurchasable(option)) return { ok: false, reason: "not_priced" };

    const request = customisation ?? [];
    if (request.length === 0 || !settings || !catalogueRead) {
      return { ok: true, pkg, option, customisation: null, dropped: [] };
    }
    if (requireDatabase && !catalogueRead.fromDatabase) {
      return { ok: false, reason: "catalogue_unavailable" };
    }
    if (!settings.customisationEnabled) {
      if (!lenient) return { ok: false, reason: "customisation_off" };
      return {
        ok: true,
        pkg,
        option,
        customisation: null,
        dropped: request.map((r) => ({ itemId: r.itemId, name: null, reason: "switched_off" as const })),
      };
    }

    const priced = priceCustomisation({
      pkg,
      optionId: option.id,
      catalogue: catalogueRead.items,
      request,
      lenient,
    });
    if (!priced.ok) return { ok: false, reason: "customisation_invalid", problems: priced.problems };
    return { ok: true, pkg, option, customisation: priced.customisation, dropped: priced.dropped };
  });
}
