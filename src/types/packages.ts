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
