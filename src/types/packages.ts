// === FOOD PACKAGES (single-seller store) ===
//
// Mirrors migration 025_packages.sql. A package is what a customer buys; an
// option is the size they pick (Student has two, everything else has one); an
// item is one line of "What's inside", either common to every option
// (`optionId === null`) or specific to one.

/**
 * The package's kind — what the brief calls its "category". Not to be confused
 * with the marketplace category (`categories` table), which for every package
 * is Foodstuff. `soup` exists so the hidden Soup package keeps its data.
 */
export type PackageCategory =
  | "student"
  | "family"
  | "large_family"
  | "occasional"
  | "soup";

export interface PackageOption {
  id: string;
  packageId: string;
  /** "Single", "Student", "Standard" — what the size toggle shows. */
  label: string;
  /** Who it feeds, for how long — "1 student · 30 days". Optional copy. */
  serves: string | null;
  /**
   * Whole naira. `null` means the owner has not priced it yet: the package is
   * still shown, but it cannot be added to a cart. Prices are never invented.
   */
  priceNgn: number | null;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface PackageItem {
  id: string;
  packageId: string;
  /** `null` = the same line for every option. */
  optionId: string | null;
  /** "Grains and staples", "Proteins", … — the heading it is listed under. */
  groupLabel: string | null;
  itemName: string;
  /** Free text, exactly as the owner wrote it — "5 kg", "1 crate (30)". */
  quantityText: string;
  sortOrder: number;
  /**
   * The priced item this line is made of (migration 027). A linked line is one
   * a customer may change — more, less, or none of it. `null` = fixed: always
   * in the box, never repriced (the gift wrap, anything not yet linked).
   */
  catalogueItemId: string | null;
  /** How many of that item's packs the line holds — 25 × "1 kg". Set with `catalogueItemId`. */
  units: number | null;
}

/**
 * One thing Green Pack Delight stocks, sold by the pack (migration 027). The
 * owner prices it once in /admin/items; customers then add it to a package or
 * take it out at that price.
 */
export interface CatalogueItem {
  id: string;
  name: string;
  /** What one unit is — "1 kg", "500 ml", "tin", "half crate (15 eggs)". */
  unitLabel: string;
  /** Whole naira per unit. `null` = not priced: it cannot be added or changed. */
  priceNgn: number | null;
  /** The "What's inside" heading it sits under when added. */
  groupLabel: string | null;
  /** Other names shoppers use — "ororo", "elubo", "Indomie". Search and the assistant read them. */
  aliases: string[];
  /** Customers may add it, or add more of it. Taking it out only needs a price. */
  isAddable: boolean;
  isActive: boolean;
  sortOrder: number;
  /**
   * A photo of the item (migration 029), uploaded in /admin/items. `null` = no
   * photo yet. Shown beside the item in "What's inside", and used to picture a
   * package that has no photo of its own (`PackageVisual`).
   */
  imageUrl: string | null;
}

/** One changed item in a customised box. `from` 0 = added; `to` 0 = taken out. */
export interface CustomisationChange {
  itemId: string;
  name: string;
  unitLabel: string;
  unitPriceNgn: number;
  /** Units in the package as sold. */
  from: number;
  /** Units the customer wants. */
  to: number;
}

/**
 * A customised box, as the server priced it. Stored on the cart line and on the
 * order line (order_items.customisation), so the packing slip, the emails and
 * the customer's order history all read the same snapshot.
 *
 * Swap pricing: whatever is taken out is credited against whatever is added,
 * and the box never costs less than the package price.
 */
export interface PackageCustomisation {
  version: 1;
  changes: CustomisationChange[];
  /** Value of everything added, at the item prices. */
  addedNgn: number;
  /** Value of everything taken out, at the item prices. */
  removedNgn: number;
  /** What the box costs on top of the package price — max(0, added − removed). */
  surchargeNgn: number;
}

export interface FoodPackage {
  id: string;
  slug: string;
  name: string;
  category: PackageCategory;
  /** The occasion chip an Occasional package answers to — "Birthday". */
  occasion: string | null;
  /** One line under the name — "Everything one student needs for the month." */
  shortPromise: string;
  description: string;
  /** A photo of the packed box. `null` renders the illustrated box instead. */
  imageUrl: string | null;
  deliveryNote: string | null;
  bestBeforeNote: string | null;
  sortOrder: number;
  isActive: boolean;
  options: PackageOption[];
  items: PackageItem[];
}
