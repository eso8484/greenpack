/**
 * Pure helpers for food packages — safe on the server and in the browser.
 *
 * Anything that decides *whether* a package is public lives server-side in
 * `src/lib/packages.ts`; this file only shapes data that has already been
 * judged public.
 */
import type {
  CartItem,
  CatalogueItem,
  FoodPackage,
  PackageCategory,
  PackageCustomisation,
  PackageItem,
  PackageOption,
} from "@/types";
import { SELLER_NAME } from "@/lib/storefront-mode";
import { customisationSignature } from "@/lib/customisation";

/** The core row's fixed order — smallest to largest, never re-sorted. */
export const CORE_CATEGORIES: PackageCategory[] = ["student", "family", "large_family"];

/**
 * The four "What's inside" headings, in reading order. Items with any other
 * label (or none) are listed after them, so an owner-added heading still shows.
 */
export const PACKAGE_GROUP_ORDER = [
  "Grains and staples",
  "Proteins",
  "Cooking essentials",
  "Breakfast and drinks",
];

export const DEFAULT_DELIVERY_NOTE =
  "Delivered across Abuja (FCT). Your delivery fee is worked out at checkout from your address.";

export const DEFAULT_BEST_BEFORE_NOTE =
  "Every item is sealed and checked before packing, with its best-before date printed on the pack. Use fresh produce such as tomatoes, pepper and onions first.";

const NAIRA = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });

/**
 * `₦45,000`. A fixed `en-NG` locale on purpose — `toLocaleString()` with no
 * locale formats differently on the server and in the browser, which is a
 * hydration mismatch waiting to happen.
 */
export function formatNaira(amount: number): string {
  return `₦${NAIRA.format(Math.round(amount))}`;
}

export function activeOptions(pkg: FoodPackage): PackageOption[] {
  return pkg.options
    .filter((o) => o.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/** The option a card or detail page starts on: the default, else the first. */
export function defaultOption(pkg: FoodPackage): PackageOption | null {
  const options = activeOptions(pkg);
  return options.find((o) => o.isDefault) ?? options[0] ?? null;
}

/** "From ₦…" — the cheapest priced option, or `null` while nothing is priced. */
export function startingPrice(pkg: FoodPackage): number | null {
  const priced = activeOptions(pkg)
    .map((o) => o.priceNgn)
    .filter((p): p is number => typeof p === "number" && p > 0);
  return priced.length ? Math.min(...priced) : null;
}

/** Can this exact option be bought right now? Priced and active. */
export function isPurchasable(option: PackageOption | null | undefined): option is PackageOption {
  return Boolean(option && option.isActive && typeof option.priceNgn === "number" && option.priceNgn > 0);
}

export interface PackageItemGroup {
  label: string;
  items: PackageItem[];
}

/**
 * The lines of "What's inside" for one option, under their headings.
 *
 * A line with `optionId === null` belongs to every option; a line tied to
 * another option is left out. That is how "Stockfish — None" on the Single size
 * works: the brief says create no record for that option, so there is simply no
 * line to show.
 */
export function itemGroupsForOption(
  pkg: FoodPackage,
  optionId: string | null
): PackageItemGroup[] {
  return groupByHeading(pkg.items.filter((item) => item.optionId === null || item.optionId === optionId));
}

/** Lines under their headings, in line order, headings in `PACKAGE_GROUP_ORDER`. */
function groupByHeading<T extends Pick<PackageItem, "groupLabel" | "sortOrder">>(
  unsorted: T[]
): { label: string; items: T[] }[] {
  const lines = [...unsorted].sort((a, b) => a.sortOrder - b.sortOrder);

  const byGroup = new Map<string, T[]>();
  for (const line of lines) {
    const label = line.groupLabel?.trim() || "What's inside";
    const bucket = byGroup.get(label);
    if (bucket) bucket.push(line);
    else byGroup.set(label, [line]);
  }

  const rank = (label: string) => {
    const index = PACKAGE_GROUP_ORDER.indexOf(label);
    return index === -1 ? PACKAGE_GROUP_ORDER.length : index;
  };

  return [...byGroup.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([label, items]) => ({ label, items }));
}

export function itemCountForOption(pkg: FoodPackage, optionId: string | null): number {
  return itemGroupsForOption(pkg, optionId).reduce((sum, g) => sum + g.items.length, 0);
}

/**
 * The core row: exactly one Student, one Family and one Large Family, in that
 * fixed order (build prompt §9: "exactly three core cards … in the fixed
 * order"). If an admin ever makes two packages of one kind, the one with the
 * lower sort order holds the card; the other stays reachable by its own URL.
 */
export function corePackages(packages: FoodPackage[]): FoodPackage[] {
  return CORE_CATEGORIES.flatMap((category) => {
    const first = packages
      .filter((p) => p.category === category)
      .sort((a, b) => a.sortOrder - b.sortOrder)[0];
    return first ? [first] : [];
  });
}

export function occasionalPackages(packages: FoodPackage[]): FoodPackage[] {
  return packages
    .filter((p) => p.category === "occasional")
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

// ── Item photos (migration 029) ─────────────────────────────────────────────

/** One item's photo, with the name its alt text and caption use. */
export interface ItemPhoto {
  url: string;
  name: string;
}

/** Catalogue item id → its photo, for every item that has one. */
export type ItemPhotoMap = Record<string, ItemPhoto>;

export function itemPhotoMap(items: CatalogueItem[]): ItemPhotoMap {
  const map: ItemPhotoMap = {};
  for (const item of items) if (item.imageUrl) map[item.id] = { url: item.imageUrl, name: item.name };
  return map;
}

/**
 * The fewest item photos that picture a package. With fewer, one or two items
 * would stand for a box of twenty-odd, so the illustrated box stays.
 */
export const MIN_PICTURE_PHOTOS = 3;

/** The most item photos a package picture shows. */
export const PICTURE_PHOTOS = 4;

/**
 * Photos of what a list of lines holds, one per item, a heading at a time: the
 * first photographed item under each heading, then the second under each, and
 * so on. So a picture shows a grain, a protein, an oil and a vegetable rather
 * than four sacks of staples (every package starts with the same staples).
 */
export function linePhotos(
  lines: Pick<PackageItem, "groupLabel" | "sortOrder" | "catalogueItemId">[],
  photos: ItemPhotoMap,
  limit = PICTURE_PHOTOS
): ItemPhoto[] {
  const seen = new Set<string>();
  const queues = groupByHeading(lines).map((group) =>
    group.items.flatMap((line) => {
      const id = line.catalogueItemId;
      if (!id || seen.has(id) || !photos[id]) return [];
      seen.add(id);
      return [photos[id]];
    })
  );
  const shown: ItemPhoto[] = [];
  for (let round = 0; shown.length < limit && queues.some((queue) => round < queue.length); round++) {
    for (const queue of queues) if (shown.length < limit && round < queue.length) shown.push(queue[round]);
  }
  return shown;
}

/**
 * Photos of what one size of a package holds (`linePhotos`), and how many
 * lines that size lists (for the picture's "+N more").
 */
export function packagePhotos(
  pkg: FoodPackage,
  optionId: string | null,
  photos: ItemPhotoMap,
  limit = PICTURE_PHOTOS
): { photos: ItemPhoto[]; itemCount: number } {
  const lines = pkg.items.filter((item) => item.optionId === null || item.optionId === optionId);
  return { photos: linePhotos(lines, photos, limit), itemCount: lines.length };
}

/**
 * What a card needs — no item list, no description. Cards are rendered for
 * every package on every listing, so this keeps ~150 item rows out of the
 * page's serialized props. `photos` are a few photos of what the default size
 * holds (empty until the owner photographs the items); `PackageVisual` decides
 * whether they picture the package.
 */
export type CardPackage = Omit<FoodPackage, "items" | "description" | "deliveryNote" | "bestBeforeNote"> & {
  photos: ItemPhoto[];
  itemCount: number;
};

export function toCardPackage(pkg: FoodPackage, photos: ItemPhotoMap = {}): CardPackage {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { items, description, deliveryNote, bestBeforeNote, ...card } = pkg;
  const option = pkg.options.find((o) => o.isDefault) ?? [...pkg.options].sort((a, b) => a.sortOrder - b.sortOrder)[0];
  return { ...card, ...packagePhotos(pkg, option?.id ?? null, photos) };
}

/** `?size=` value for an option — its label, kebab-cased ("single", "student"). */
export function sizeParam(label: string): string {
  return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Occasional packages always show the gift note box; the rest offer it. */
export function giftNoteAlwaysShown(pkg: Pick<FoodPackage, "category">): boolean {
  return pkg.category === "occasional";
}

export const GIFT_NOTE_MAX = 300;

/**
 * The cart line id for a package size — merges repeat adds into one line. A
 * customised box adds its signature, so only identical boxes merge.
 */
export function packageLineId(
  packageId: string,
  optionId: string,
  customisation?: PackageCustomisation | null
): string {
  const signature = customisationSignature(customisation);
  return `pkg:${packageId}:${optionId}${signature ? `:${signature}` : ""}`;
}

/**
 * A cart line for a package size, optionally customised. Built on the server
 * from the catalogue (POST /api/cart/items, the cart sweep); the browser only
 * displays it. Checkout re-prices everything again from the database.
 */
export function toPackageCartItem(
  pkg: FoodPackage,
  option: PackageOption,
  opts: {
    quantity?: number;
    giftNote?: string;
    customisation?: PackageCustomisation | null;
    aiRequestId?: string;
  } = {}
): CartItem {
  const base = option.priceNgn ?? 0;
  const customisation = opts.customisation ?? undefined;
  return {
    id: packageLineId(pkg.id, option.id, customisation),
    type: "package",
    shopId: "",
    shopName: SELLER_NAME,
    name: pkg.name,
    price: base + (customisation?.surchargeNgn ?? 0),
    quantity: Math.max(1, Math.min(20, opts.quantity ?? 1)),
    image: pkg.imageUrl ?? undefined,
    packageId: pkg.id,
    optionId: option.id,
    optionLabel: option.label,
    packageSlug: pkg.slug,
    packageCategory: pkg.category,
    giftNote: opts.giftNote?.trim().slice(0, GIFT_NOTE_MAX) || undefined,
    customisation,
    basePriceNgn: base,
    aiRequestId: opts.aiRequestId,
  };
}
