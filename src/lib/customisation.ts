/**
 * Changing what is in a package — the one pricing rule, shared by the browser
 * (to show the price as the shopper edits) and the server (to charge it). The
 * server's answer is the only one that is ever stored or paid; the browser's is
 * a preview of the same arithmetic. Client-safe, no server imports.
 *
 * The model:
 *   - A package line linked to a catalogue item holds N units of it
 *     (package_items.units). Only linked lines can change; the rest are fixed.
 *   - A customisation request is "this item, this many units in my box" for
 *     every item the shopper changed — 0 takes it out, more than the package
 *     holds adds some, an item the package doesn't hold is an addition.
 *   - Swap pricing: added value is charged at the item price, taken-out value is
 *     credited against it, and the box never costs less than the package price.
 *     surcharge = max(0, added − removed).
 *
 * Keys are catalogue item ids, never package line ids: the admin editor
 * re-creates line ids on every save, and a cart must survive that.
 */
import type {
  CatalogueItem,
  CustomisationChange,
  FoodPackage,
  PackageCustomisation,
} from "@/types/packages";
import { formatUnits } from "@/lib/units";

/** Most units of one item a customer may ask for. */
export const CUSTOMISE_MAX_UNITS = 50;
/** Most items a customer may change in one box. */
export const CUSTOMISE_MAX_CHANGES = 30;

export interface CustomisationRequestLine {
  itemId: string;
  /** Units wanted in the box. 0 = take it out. */
  units: number;
}

export type CustomisationProblemReason =
  | "unknown_item" // not in the catalogue, or switched off
  | "not_priced" // the owner hasn't priced it
  | "not_addable" // the owner doesn't let customers add it, or add more of it
  | "bad_units" // outside 0–CUSTOMISE_MAX_UNITS, or not a whole number
  | "too_many_changes"
  | "switched_off"; // the owner has turned customisation off

export interface CustomisationProblem {
  itemId: string;
  name: string | null;
  reason: CustomisationProblemReason;
}

export const CUSTOMISATION_PROBLEM_TEXT: Record<CustomisationProblemReason, string> = {
  unknown_item: "is no longer available",
  not_priced: "isn't priced yet",
  not_addable: "can't be added",
  bad_units: "has an amount we can't pack",
  too_many_changes: "is one change too many for one box",
  switched_off: "can't be changed right now",
};

/** "Rice (parboiled) isn't priced yet; Honey is no longer available." */
export function describeProblems(problems: CustomisationProblem[] | undefined): string | null {
  if (!problems?.length) return null;
  return (
    problems
      .slice(0, 3)
      .map((p) => `${p.name ?? "An item"} ${CUSTOMISATION_PROBLEM_TEXT[p.reason]}`)
      .join("; ") + "."
  );
}

/**
 * Units of each linked item in one size of a package, as sold. A line with no
 * option belongs to every size; two lines of one item add up.
 */
export function baseUnitsByItem(pkg: Pick<FoodPackage, "items">, optionId: string): Map<string, number> {
  const base = new Map<string, number>();
  for (const line of pkg.items) {
    if (line.optionId !== null && line.optionId !== optionId) continue;
    if (!line.catalogueItemId || !line.units) continue;
    base.set(line.catalogueItemId, (base.get(line.catalogueItemId) ?? 0) + line.units);
  }
  return base;
}

/** Can a shopper change this item at all? Active and priced. */
export function isChangeable(item: CatalogueItem | undefined): boolean {
  return Boolean(item && item.isActive && typeof item.priceNgn === "number" && item.priceNgn > 0);
}

/** Items a shopper may add to a box: changeable and addable. */
export function addableItems(catalogue: CatalogueItem[]): CatalogueItem[] {
  return catalogue
    .filter((c) => isChangeable(c) && c.isAddable)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

export type PriceCustomisationResult =
  | {
      ok: true;
      /** `null` when nothing actually changed — the plain package. */
      customisation: PackageCustomisation | null;
      /** Changes dropped in lenient mode, with why. */
      dropped: CustomisationProblem[];
    }
  | { ok: false; problems: CustomisationProblem[] };

/**
 * Price a set of changes against one size of a package.
 *
 * Strict (the default, for adding to the cart and for orders): any change that
 * can't be honoured fails the whole request, so a customer is never charged for
 * a box other than the one they built. Lenient (the cart sweep): such changes
 * are dropped and reported, and the rest of the box survives.
 */
export function priceCustomisation({
  pkg,
  optionId,
  catalogue,
  request,
  lenient = false,
}: {
  pkg: Pick<FoodPackage, "items">;
  optionId: string;
  catalogue: CatalogueItem[];
  request: CustomisationRequestLine[];
  lenient?: boolean;
}): PriceCustomisationResult {
  const base = baseUnitsByItem(pkg, optionId);
  const byId = new Map(catalogue.map((c) => [c.id, c]));

  // Last word per item wins; no-ops vanish.
  const wanted = new Map<string, number>();
  for (const line of request) wanted.set(line.itemId, line.units);

  const problems: CustomisationProblem[] = [];
  const changes: CustomisationChange[] = [];

  for (const [itemId, units] of wanted) {
    const item = byId.get(itemId);
    const from = base.get(itemId) ?? 0;
    if (!Number.isInteger(units) || units < 0 || units > CUSTOMISE_MAX_UNITS) {
      problems.push({ itemId, name: item?.name ?? null, reason: "bad_units" });
      continue;
    }
    if (units === from) continue;
    if (!item || !item.isActive) {
      problems.push({ itemId, name: item?.name ?? null, reason: "unknown_item" });
      continue;
    }
    if (!isChangeable(item)) {
      problems.push({ itemId, name: item.name, reason: "not_priced" });
      continue;
    }
    if (units > from && !item.isAddable) {
      problems.push({ itemId, name: item.name, reason: "not_addable" });
      continue;
    }
    if (changes.length >= CUSTOMISE_MAX_CHANGES) {
      problems.push({ itemId, name: item.name, reason: "too_many_changes" });
      continue;
    }
    changes.push({
      itemId,
      name: item.name,
      unitLabel: item.unitLabel,
      unitPriceNgn: item.priceNgn as number,
      from,
      to: units,
    });
  }

  if (problems.length > 0 && !lenient) return { ok: false, problems };
  if (changes.length === 0) return { ok: true, customisation: null, dropped: problems };

  // Stable reading order: what the package already held first (taken out or
  // changed), then additions by name.
  changes.sort((a, b) => {
    const aAdded = a.from === 0 ? 1 : 0;
    const bAdded = b.from === 0 ? 1 : 0;
    return aAdded - bAdded || a.name.localeCompare(b.name);
  });

  let addedNgn = 0;
  let removedNgn = 0;
  for (const c of changes) {
    if (c.to > c.from) addedNgn += (c.to - c.from) * c.unitPriceNgn;
    else removedNgn += (c.from - c.to) * c.unitPriceNgn;
  }

  return {
    ok: true,
    customisation: {
      version: 1,
      changes,
      addedNgn,
      removedNgn,
      surchargeNgn: Math.max(0, addedNgn - removedNgn),
    },
    dropped: problems,
  };
}

/** The request that would rebuild a priced customisation. */
export function requestFromCustomisation(c: PackageCustomisation | null | undefined): CustomisationRequestLine[] {
  return (c?.changes ?? []).map((ch) => ({ itemId: ch.itemId, units: ch.to }));
}

/**
 * A short, stable signature of a box's changes — part of its cart line id, so
 * two identical boxes merge and two different ones never do. FNV-1a over the
 * sorted "item=units" list; collisions only need to be rare inside one cart.
 */
export function customisationSignature(c: PackageCustomisation | null | undefined): string {
  if (!c || c.changes.length === 0) return "";
  const text = c.changes
    .map((ch) => `${ch.itemId}=${ch.to}`)
    .sort()
    .join(",");
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export type ChangeKind = "added" | "removed" | "more" | "less";

export function changeKind(c: Pick<CustomisationChange, "from" | "to">): ChangeKind {
  if (c.from === 0) return "added";
  if (c.to === 0) return "removed";
  return c.to > c.from ? "more" : "less";
}

/**
 * One change as a sentence fragment: "Added 2 kg Rice (parboiled)",
 * "Taken out: Beans (brown or white)", "Garri: 12 kg → 15 kg".
 */
export function describeChange(c: CustomisationChange): string {
  switch (changeKind(c)) {
    case "added":
      return `Added ${formatUnits(c.to, c.unitLabel)} ${c.name}`;
    case "removed":
      return `Taken out: ${c.name}`;
    default:
      return `${c.name}: ${formatUnits(c.from, c.unitLabel)} → ${formatUnits(c.to, c.unitLabel)}`;
  }
}

/** "3 changes" — for compact places (cart line, admin queue). */
export function changesCountLabel(c: PackageCustomisation | null | undefined): string | null {
  const n = c?.changes.length ?? 0;
  if (n === 0) return null;
  return `${n} ${n === 1 ? "change" : "changes"}`;
}
