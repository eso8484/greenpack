/**
 * What the assistant is allowed to know, and how it names things — server-only.
 *
 * The model never sees a uuid and never invents one: every package size gets a
 * short readable code ("family", "student/single") and every item a short code
 * ("i12"). The model answers in codes; the server maps them back and rejects
 * anything that isn't on the list. Prices are given to the model only so it can
 * respect a budget — it is told never to quote them, and every price a shopper
 * sees is read from the database by the server, not from the model.
 */
import type { CatalogueItem, FoodPackage, PackageOption } from "@/types";
import { getPublicPackages } from "@/lib/packages";
import { readCatalogue } from "@/lib/catalogue";
import { getStoreSettings } from "@/lib/store-settings";
import { formatNaira, isPurchasable, itemGroupsForOption, sizeParam } from "@/lib/package-utils";
import { baseUnitsByItem, isChangeable } from "@/lib/customisation";

export interface SizeRef {
  code: string;
  pkg: FoodPackage;
  option: PackageOption;
}

export interface AssistantCatalogue {
  packages: FoodPackage[];
  sizes: SizeRef[];
  sizeByCode: Map<string, SizeRef>;
  /** Every active item — the list reader maps a shopper's words onto these. */
  items: CatalogueItem[];
  /** Priced, active items — the only ones a change may touch. */
  changeable: CatalogueItem[];
  codeOf: (itemId: string) => string;
  itemByCode: Map<string, CatalogueItem>;
  customisationEnabled: boolean;
  /** The PACKAGES block for prompts. */
  packagesText: string;
  /** The ITEMS block for prompts (all active items, with other names). */
  itemsText: string;
  /** Items that may be added, with unit and price. */
  addableText: string;
}

export function sizeCode(pkg: FoodPackage, option: PackageOption): string {
  return pkg.options.length > 1 ? `${pkg.slug}/${sizeParam(option.label)}` : pkg.slug;
}

/** "1 student · 30 days" → [1,1]; "Shared by 2–3 students" → [2,3]; "4–5 people" → [4,5]. */
export function servesRange(serves: string | null): [number, number] | null {
  if (!serves) return null;
  const range = /(\d+)\s*[–-]\s*(\d+)/.exec(serves);
  if (range) return [Number(range[1]), Number(range[2])];
  const single = /(\d+)\s+(student|person|people|adult)/i.exec(serves);
  if (single) return [Number(single[1]), Number(single[1])];
  return null;
}

export async function loadAssistantCatalogue(): Promise<AssistantCatalogue> {
  const [packages, catalogueRead, settings] = await Promise.all([
    getPublicPackages(),
    readCatalogue(),
    getStoreSettings(),
  ]);
  const items = catalogueRead.items;
  // Changes are only ever priced from the database (never the unpriced seed).
  const customisationEnabled = settings.customisationEnabled && catalogueRead.fromDatabase;
  const changeable = customisationEnabled ? items.filter(isChangeable) : [];
  const changeableIds = new Set(changeable.map((c) => c.id));

  const codes = new Map(items.map((c, i) => [c.id, `i${i + 1}`]));
  const codeOf = (id: string) => codes.get(id) ?? "";
  const itemByCode = new Map(items.map((c) => [codeOf(c.id), c]));

  const sizes: SizeRef[] = packages.flatMap((pkg) =>
    pkg.options.map((option) => ({ code: sizeCode(pkg, option), pkg, option }))
  );

  const packagesText = sizes
    .map(({ code, pkg, option }) => {
      const base = baseUnitsByItem(pkg, option.id);
      const price = isPurchasable(option) ? formatNaira(option.priceNgn as number) : "not priced yet (can't be bought yet)";
      const kind = pkg.category === "occasional" ? `gift box for: ${pkg.occasion ?? "any occasion"}` : pkg.category.replace("_", " ");
      const contents = itemGroupsForOption(pkg, option.id)
        .flatMap((g) => g.items)
        .map((line) => {
          const id = line.catalogueItemId;
          const tag = id && base.has(id) && changeableIds.has(id) ? ` (${codeOf(id)}, changeable, ${base.get(id)} units)` : "";
          return `${line.itemName}${line.quantityText ? ` ${line.quantityText}` : ""}${tag}`;
        })
        .join("; ");
      return `[${code}] ${pkg.name}${pkg.options.length > 1 ? ` — ${option.label} size` : ""} (${kind}). Serves: ${option.serves ?? "—"}. Price: ${price}.\n  Contains: ${contents || "contents being finalised"}`;
    })
    .join("\n");

  const itemsText = items
    .map((c) => `${codeOf(c.id)}: ${c.name}${c.aliases.length ? ` [also: ${c.aliases.join(", ")}]` : ""}${c.unitLabel ? ` — sold per ${c.unitLabel}` : ""}`)
    .join("\n");

  const addableText = changeable
    .filter((c) => c.isAddable)
    .map((c) => `${codeOf(c.id)}: ${c.name} — ${formatNaira(c.priceNgn as number)} per ${c.unitLabel || "unit"}`)
    .join("\n");

  return {
    packages,
    sizes,
    sizeByCode: new Map(sizes.map((s) => [s.code, s])),
    items,
    changeable,
    codeOf,
    itemByCode,
    customisationEnabled,
    packagesText,
    itemsText,
    addableText,
  };
}
