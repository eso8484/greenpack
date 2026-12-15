/**
 * The launch catalogue — the mock path's half of `packages`, `package_options`
 * and `package_items`, and the source the SQL seed in
 * `supabase/migrations/025_packages.sql` was generated from.
 *
 * The two are one catalogue in two runtimes and must agree (the same rule as
 * every other dual-path pair in `src/lib/db.ts`): the ids below are fixed so a
 * cart line built while the database is unreachable still names real rows once
 * it is back.
 *
 * Source: "Green Pack Delight: Simple Luxury Packages — Developer Build Prompt",
 * §2 (the packages), §12 "Food item lists per package (starter content)" (the
 * quantities and the four `group_label` headings) and its Occasional table.
 * Every quantity is the owner's planning estimate, to be confirmed and edited in
 * admin — never in code.
 *
 * **Prices are deliberately `null`.** The brief says "Do not invent prices":
 * the owner sets every naira figure in /admin/packages. Until then a package is
 * shown with "Price coming soon" and cannot be added to a cart.
 *
 * Type-only imports, so this file also runs under plain `node` (type
 * stripping) — that is how the SQL seed is regenerated
 * (`node scripts/generate-package-seed.mjs`).
 *
 * The item catalogue (migration 027) lives here too, because it is derived from
 * these same lists: every distinct item becomes one row of `catalogue_items`,
 * and each line is linked to it with a unit count (`PACKS` and `GIFT_UNITS`
 * below) so a customer can see its price and change it. Since migration 028
 * (2026-12-11) every line of every live box is linked except the gift wrap.
 * Catalogue prices are `null` for the same reason the package prices are.
 */
import type { CatalogueItem, FoodPackage, PackageItem, PackageOption } from "@/types/packages";

// ── Fixed ids ────────────────────────────────────────────────────────────────
const P = (n: string) => `5eed0000-0000-4000-8000-0000000000${n}`;
const O = (n: string) => `5eed0001-0000-4000-8000-0000000000${n}`;
const I = (n: number) => `5eed0002-0000-4000-8000-${String(n).padStart(12, "0")}`;
const C = (n: number) => `5eed0003-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const PACKAGE_IDS = {
  student: P("01"),
  family: P("02"),
  largeFamily: P("03"),
  birthday: P("11"),
  festive: P("12"),
  wedding: P("13"),
  thankYou: P("14"),
  soup: P("21"),
} as const;

export const OPTION_IDS = {
  studentSingle: O("01"),
  studentShared: O("02"),
  family: O("03"),
  largeFamily: O("04"),
  birthday: O("11"),
  festive: O("12"),
  wedding: O("13"),
  thankYou: O("14"),
  soup: O("21"),
} as const;

// ── §12 quantities: [item, Single, Student (shared), Family, Large Family] ────
// `null` is the brief's "None" — no record is created for that option.
type Row = [string, string | null, string | null, string | null, string | null];

const CORE_MATRIX: { group: string; rows: Row[] }[] = [
  {
    group: "Grains and staples",
    rows: [
      ["Rice (parboiled)", "5 kg", "12 kg", "25 kg", "50 kg"],
      ["Beans (brown or white)", "2 kg", "5 kg", "10 kg", "20 kg"],
      ["Garri", "3 kg", "7 kg", "12 kg", "25 kg"],
      ["Spaghetti or macaroni", "1 kg", "2.5 kg", "4 kg", "8 kg"],
      ["Semovita or wheat meal", "1 kg", "2 kg", "4 kg", "8 kg"],
      ["Yam flour (elubo)", "1 kg", "2 kg", "3 kg", "6 kg"],
      ["Instant noodles", "10 packs", "25 packs", "40 packs", "80 packs"],
      ["Oats", "500 g", "1 kg", "2 kg", "4 kg"],
      ["Custard or pap (ogi)", "500 g", "1 kg", "2 kg", "4 kg"],
    ],
  },
  {
    group: "Proteins",
    rows: [
      ["Eggs", "15", "1 crate (30)", "1 crate (30)", "2 crates (60)"],
      ["Dried fish", "200 g", "500 g", "1 kg", "2 kg"],
      ["Stockfish", null, "300 g", "500 g", "1 kg"],
      ["Crayfish (ground)", "100 g", "200 g", "400 g", "800 g"],
      ["Sardines (tin)", "3", "6", "8", "16"],
      ["Groundnuts (roasted or raw)", "500 g", "1 kg", "2 kg", "4 kg"],
    ],
  },
  {
    group: "Cooking essentials",
    rows: [
      ["Vegetable oil", "1 litre", "3 litres", "5 litres", "10 litres"],
      ["Palm oil", "500 ml", "1 litre", "2 litres", "4 litres"],
      ["Tomato paste (tin)", "2", "4", "8", "16"],
      ["Tomatoes and pepper mix", "1 kg", "3 kg", "5 kg", "10 kg"],
      ["Onions", "1 kg", "2 kg", "3 kg", "6 kg"],
      ["Seasoning cubes", "1 pack", "2 packs", "3 packs", "6 packs"],
      ["Salt", "500 g", "1 kg", "1 kg", "2 kg"],
      ["Curry and thyme", "1 each", "2 each", "3 each", "5 each"],
    ],
  },
  {
    group: "Breakfast and drinks",
    rows: [
      ["Powdered milk", "400 g", "900 g", "1.8 kg", "3.6 kg"],
      ["Chocolate or malt drink", "400 g", "900 g", "1.8 kg", "3.6 kg"],
      ["Tea bags", "25", "50", "100", "100"],
      ["Sugar", "500 g", "1 kg", "2 kg", "4 kg"],
      ["Margarine or spread", "250 g", "500 g", "1 kg", "2 kg"],
    ],
  },
];

// ── Occasional contents (§12, "Occasional package contents (by occasion)") ───
// The brief named quantities only for rice and oil. The rest are the quantities
// the estimated prices of 2026-12-11 were built from, written down so a shopper
// can see what each line's price buys (migration 028) — the owner's to change.
const GIFT_GROUP = "In the gift box";
const TEA_SET = "1 set (25 tea bags + 400 g chocolate drink)";
const PRESENTATION: [string, string] = ["Gift wrap, ribbon and handwritten card", "Included"];

const OCCASION_CONTENTS: Record<"birthday" | "festive" | "wedding" | "thankYou", [string, string][]> = {
  birthday: [
    ["Biscuits and cookies", "5 packs"],
    ["Chocolate", "2 bars"],
    ["Juice or malt drinks", "6 bottles"],
    ["Popcorn", "3 packs"],
    ["Groundnuts", "1 jar"],
    ["Small cake mix", "1 pack"],
  ],
  festive: [
    ["Rice", "10 kg"],
    ["Vegetable oil", "3 litres"],
    ["Tomato paste", "4 tins"],
    ["Seasoning cubes", "2 packs"],
    ["Curry and thyme", "1 each"],
    ["Spices", "3 packs"],
    ["Drinks", "7 bottles"],
    ["Biscuits", "3 packs"],
  ],
  wedding: [
    ["Rice", "5 kg"],
    ["Sugar", "1 kg"],
    ["Powdered milk", "400 g"],
    ["Chocolate drink", "400 g"],
    ["Biscuits", "3 packs"],
    ["Dates", "500 g"],
    ["Groundnuts", "1 jar"],
    ["Drinks", "5 bottles"],
  ],
  thankYou: [
    ["Tea and chocolate drink", TEA_SET],
    ["Biscuits", "3 packs"],
    ["Groundnuts", "1 jar"],
    ["Dates", "500 g"],
    ["Honey", "1 jar"],
    ["Small sweet treat", "1 treat"],
  ],
};

// The hidden Soup package keeps the contents of the "Traditional Soup Pot
// Basket" that was live on /foodstuff, so it can return without re-keying.
const SOUP_CONTENTS: [string, string][] = [
  ["Egusi (ground melon seeds)", "4 mudu"],
  ["Cow leg and tripe (shaki)", "1 kg"],
  ["Smoked catfish (medium)", "4 pieces"],
  ["Stockfish", "1 bundle"],
  ["Crayfish (ground)", "2 derica"],
  ["Palm oil", "2 litres"],
  ["Ugu and waterleaf", "6 bunches"],
  ["Pepper and seasonings", "1 pack"],
];

// ── Packs: how each core line is counted, so a customer can change it ────────
// [unit, Single, Student (shared), Family, Large Family] — every count checked
// against the §12 quantity it stands for (25 kg = 25 × "1 kg"; 1 crate (30) =
// 2 × "half crate (15 eggs)"). Powdered milk and the malt drink (400 g / 900 g /
// 1.8 kg / 3.6 kg) match no common pack, so they are counted in 100 g (028).
type Packs = [string, number | null, number | null, number | null, number | null];
const PACKS: Record<string, Packs> = {
  "Rice (parboiled)": ["1 kg", 5, 12, 25, 50],
  "Beans (brown or white)": ["1 kg", 2, 5, 10, 20],
  Garri: ["1 kg", 3, 7, 12, 25],
  "Spaghetti or macaroni": ["500 g", 2, 5, 8, 16],
  "Semovita or wheat meal": ["1 kg", 1, 2, 4, 8],
  "Yam flour (elubo)": ["1 kg", 1, 2, 3, 6],
  "Instant noodles": ["pack", 10, 25, 40, 80],
  Oats: ["500 g", 1, 2, 4, 8],
  "Custard or pap (ogi)": ["500 g", 1, 2, 4, 8],
  Eggs: ["half crate (15 eggs)", 1, 2, 2, 4],
  "Dried fish": ["100 g", 2, 5, 10, 20],
  Stockfish: ["100 g", null, 3, 5, 10],
  "Crayfish (ground)": ["100 g", 1, 2, 4, 8],
  "Sardines (tin)": ["tin", 3, 6, 8, 16],
  "Groundnuts (roasted or raw)": ["500 g", 1, 2, 4, 8],
  "Vegetable oil": ["1 litre", 1, 3, 5, 10],
  "Palm oil": ["500 ml", 1, 2, 4, 8],
  "Tomato paste (tin)": ["tin", 2, 4, 8, 16],
  "Tomatoes and pepper mix": ["1 kg", 1, 3, 5, 10],
  Onions: ["1 kg", 1, 2, 3, 6],
  "Seasoning cubes": ["pack", 1, 2, 3, 6],
  Salt: ["500 g", 1, 2, 2, 4],
  "Curry and thyme": ["curry + thyme (1 each)", 1, 2, 3, 5],
  "Powdered milk": ["100 g", 4, 9, 18, 36],
  "Chocolate or malt drink": ["100 g", 4, 9, 18, 36],
  "Tea bags": ["pack of 25", 1, 2, 4, 4],
  Sugar: ["500 g", 1, 2, 4, 8],
  "Margarine or spread": ["250 g", 1, 2, 4, 8],
};

// Other names shoppers write — searched by the item picker, read by the
// assistant. Local names and the brands people use as the word for the thing.
const ALIASES: Record<string, string[]> = {
  "Rice (parboiled)": ["rice", "parboiled rice"],
  "Beans (brown or white)": ["beans", "oloyin", "honey beans", "black-eyed beans"],
  Garri: ["gari"],
  "Spaghetti or macaroni": ["spaghetti", "macaroni", "pasta"],
  "Semovita or wheat meal": ["semo", "semovita", "semolina", "wheat"],
  "Yam flour (elubo)": ["elubo", "amala", "yam flour"],
  "Instant noodles": ["indomie", "noodles"],
  "Custard or pap (ogi)": ["custard", "pap", "ogi", "akamu"],
  Eggs: ["egg", "crate of eggs"],
  "Dried fish": ["dry fish"],
  Stockfish: ["okporoko"],
  "Crayfish (ground)": ["crayfish"],
  "Sardines (tin)": ["sardine", "titus"],
  "Groundnuts (roasted or raw)": ["groundnut", "groundnuts", "peanuts"],
  "Vegetable oil": ["ororo", "veg oil", "cooking oil"],
  "Palm oil": ["red oil", "epo pupa"],
  "Tomato paste (tin)": ["tomato paste", "tin tomato", "gino"],
  "Tomatoes and pepper mix": ["tomatoes", "pepper", "tatashe", "rodo"],
  Onions: ["onion", "alubosa"],
  "Seasoning cubes": ["maggi", "knorr", "cubes", "seasoning"],
  "Curry and thyme": ["curry", "thyme"],
  "Powdered milk": ["milk", "peak", "dano"],
  "Chocolate or malt drink": ["milo", "bournvita", "ovaltine", "beverage"],
  "Tea bags": ["tea", "lipton"],
  "Margarine or spread": ["margarine", "blue band", "butter"],
  "Egusi (ground melon seeds)": ["egusi", "melon"],
  "Cow leg and tripe (shaki)": ["shaki", "cow leg", "tripe"],
  "Smoked catfish (medium)": ["catfish"],
  "Ugu and waterleaf": ["ugu", "ugwu", "pumpkin leaves", "waterleaf"],
};

// Headings for items that only appear in the gift boxes or the hidden Soup
// package, used when a customer adds one to a core box.
const EXTRA_GROUPS: Record<string, string> = {
  "Egusi (ground melon seeds)": "Cooking essentials",
  "Cow leg and tripe (shaki)": "Proteins",
  "Smoked catfish (medium)": "Proteins",
  "Ugu and waterleaf": "Cooking essentials",
  "Pepper and seasonings": "Cooking essentials",
};
const TREATS_GROUP = "Treats and drinks";

// Units of the items that only the gift boxes hold (028).
const GIFT_ITEM_UNITS: Record<string, string> = {
  "Biscuits and cookies": "pack",
  Chocolate: "bar",
  "Juice or malt drinks": "bottle",
  Popcorn: "pack",
  Groundnuts: "jar",
  "Small cake mix": "pack",
  Spices: "pack",
  Drinks: "bottle",
  Biscuits: "pack",
  Dates: "500 g",
  "Tea and chocolate drink": "set",
  Honey: "jar",
  "Small sweet treat": "treat",
};

// A gift line that names a core item is linked to that item, so it is priced the
// same everywhere; the gift-only duplicate stays in the catalogue (ids are
// positional) but switched off.
const LINK_AS: Record<string, string> = {
  Rice: "Rice (parboiled)",
  "Tomato paste": "Tomato paste (tin)",
  "Chocolate drink": "Chocolate or malt drink",
};
const RETIRED = new Set(Object.keys(LINK_AS));

// Units of each gift-box line, by "item|quantity" (028).
const GIFT_UNITS: Record<string, number> = {
  "Biscuits and cookies|5 packs": 5,
  "Chocolate|2 bars": 2,
  "Juice or malt drinks|6 bottles": 6,
  "Popcorn|3 packs": 3,
  "Groundnuts|1 jar": 1,
  "Small cake mix|1 pack": 1,
  "Rice|10 kg": 10,
  "Vegetable oil|3 litres": 3,
  "Tomato paste|4 tins": 4,
  "Seasoning cubes|2 packs": 2,
  "Curry and thyme|1 each": 1,
  "Spices|3 packs": 3,
  "Drinks|7 bottles": 7,
  "Biscuits|3 packs": 3,
  "Rice|5 kg": 5,
  "Sugar|1 kg": 2,
  "Powdered milk|400 g": 4,
  "Chocolate drink|400 g": 4,
  "Dates|500 g": 1,
  "Drinks|5 bottles": 5,
  [`Tea and chocolate drink|${TEA_SET}`]: 1,
  "Honey|1 jar": 1,
  "Small sweet treat|1 treat": 1,
};

/**
 * The launch catalogue: every distinct item named anywhere above, in the order
 * it first appears, minus the gift wrap (presentation, not stock). Units come
 * from `PACKS`; items without one keep an empty unit for the owner to set.
 */
export const SEED_CATALOGUE: CatalogueItem[] = (() => {
  const seen = new Map<string, CatalogueItem>();
  const add = (name: string, group: string) => {
    if (seen.has(name) || name === PRESENTATION[0]) return;
    const n = seen.size + 1;
    seen.set(name, {
      id: C(n),
      name,
      unitLabel: PACKS[name]?.[0] ?? GIFT_ITEM_UNITS[name] ?? "",
      priceNgn: null,
      groupLabel: EXTRA_GROUPS[name] ?? group,
      aliases: ALIASES[name] ?? [],
      isAddable: true,
      isActive: !RETIRED.has(name),
      sortOrder: n * 10,
      imageUrl: null,
    });
  };
  for (const { group, rows } of CORE_MATRIX) for (const row of rows) add(row[0], group);
  for (const rows of Object.values(OCCASION_CONTENTS)) for (const [name] of rows) add(name, TREATS_GROUP);
  for (const [name] of SOUP_CONTENTS) add(name, "Cooking essentials");
  return [...seen.values()];
})();

const CATALOGUE_ID_BY_NAME = new Map(SEED_CATALOGUE.map((c) => [c.name, c.id]));

// ── Builders ─────────────────────────────────────────────────────────────────
let itemSeq = 0;
function item(
  packageId: string,
  optionId: string,
  groupLabel: string,
  itemName: string,
  quantityText: string,
  sortOrder: number,
  units: number | null = null
): PackageItem {
  itemSeq += 1;
  // Linked only when the unit count is known: a line with no count cannot be
  // changed, because there is nothing to take one unit away from.
  const catalogueItemId = units ? CATALOGUE_ID_BY_NAME.get(LINK_AS[itemName] ?? itemName) ?? null : null;
  return {
    id: I(itemSeq),
    packageId,
    optionId,
    groupLabel,
    itemName,
    quantityText,
    sortOrder,
    catalogueItemId,
    units: catalogueItemId ? units : null,
  };
}

/** Column 1–4 of the matrix → one option's lines. "None" cells produce nothing. */
function coreItems(packageId: string, optionId: string, column: 1 | 2 | 3 | 4): PackageItem[] {
  const out: PackageItem[] = [];
  let order = 0;
  for (const { group, rows } of CORE_MATRIX) {
    for (const row of rows) {
      order += 10;
      const qty = row[column];
      if (qty === null) continue;
      out.push(item(packageId, optionId, group, row[0], qty, order, PACKS[row[0]]?.[column] ?? null));
    }
  }
  return out;
}

function listItems(
  packageId: string,
  optionId: string,
  group: string,
  rows: [string, string][],
  withPresentation: boolean
): PackageItem[] {
  const lines = rows.map(([name, qty], i) =>
    item(packageId, optionId, group, name, qty, (i + 1) * 10, GIFT_UNITS[`${name}|${qty}`] ?? null)
  );
  if (withPresentation) {
    lines.push(item(packageId, optionId, "Presentation", PRESENTATION[0], PRESENTATION[1], 1000));
  }
  return lines;
}

function option(
  id: string,
  packageId: string,
  label: string,
  serves: string | null,
  sortOrder: number,
  isDefault: boolean
): PackageOption {
  return { id, packageId, label, serves, priceNgn: null, isDefault, isActive: true, sortOrder };
}

const occasion = (
  key: keyof typeof OCCASION_CONTENTS,
  occasionName: string,
  name: string,
  slug: string,
  shortPromise: string,
  description: string,
  sortOrder: number
): FoodPackage => {
  const packageId = PACKAGE_IDS[key];
  const optionId = OPTION_IDS[key];
  return {
    id: packageId,
    slug,
    name,
    category: "occasional",
    occasion: occasionName,
    shortPromise,
    description,
    imageUrl: null,
    deliveryNote: null,
    bestBeforeNote: null,
    sortOrder,
    isActive: true,
    options: [option(optionId, packageId, "Standard", "One gift box", 10, true)],
    items: listItems(packageId, optionId, GIFT_GROUP, OCCASION_CONTENTS[key], true),
  };
};

export const SEED_PACKAGES: FoodPackage[] = [
  {
    id: PACKAGE_IDS.student,
    slug: "student",
    name: "Student Package",
    category: "student",
    occasion: null,
    shortPromise: "Everything one student needs for the month.",
    description:
      "A month of everyday staples, breakfast and protein for one student — or shared by a room or flat. Packed in a neat box with a printed label, with an optional note card.",
    imageUrl: null,
    deliveryNote: null,
    bestBeforeNote: null,
    sortOrder: 10,
    isActive: true,
    options: [
      option(OPTION_IDS.studentSingle, PACKAGE_IDS.student, "Single", "1 student · 30 days", 10, true),
      option(OPTION_IDS.studentShared, PACKAGE_IDS.student, "Student", "Shared by 2–3 students · 30 days", 20, false),
    ],
    items: [
      ...coreItems(PACKAGE_IDS.student, OPTION_IDS.studentSingle, 1),
      ...coreItems(PACKAGE_IDS.student, OPTION_IDS.studentShared, 2),
    ],
  },
  {
    id: PACKAGE_IDS.family,
    slug: "family",
    name: "Family Package",
    category: "family",
    occasion: null,
    shortPromise: "A full month of good food for the whole household.",
    description:
      "The month's staples, proteins, cooking essentials and breakfast for a household of four to five. Sealed items in a premium box, with a note card included.",
    imageUrl: null,
    deliveryNote: null,
    bestBeforeNote: null,
    sortOrder: 20,
    isActive: true,
    options: [option(OPTION_IDS.family, PACKAGE_IDS.family, "Standard", "4–5 people · 30 days", 10, true)],
    items: coreItems(PACKAGE_IDS.family, OPTION_IDS.family, 3),
  },
  {
    id: PACKAGE_IDS.largeFamily,
    slug: "large-family",
    name: "Large Family Package",
    category: "large_family",
    occasion: null,
    shortPromise: "Plenty for big households and extended families.",
    description:
      "A generous month of food for eight to ten people. Sealed items in a premium double box, with a note card included.",
    imageUrl: null,
    deliveryNote: null,
    bestBeforeNote: null,
    sortOrder: 30,
    isActive: true,
    options: [
      option(OPTION_IDS.largeFamily, PACKAGE_IDS.largeFamily, "Standard", "8–10 people · 30 days", 10, true),
    ],
    items: coreItems(PACKAGE_IDS.largeFamily, OPTION_IDS.largeFamily, 4),
  },
  occasion(
    "birthday",
    "Birthday",
    "Birthday Package",
    "birthday",
    "A box of treats to make the day.",
    "Sweet treats, drinks and snacks for a birthday, gift-wrapped with ribbon and a handwritten card.",
    110
  ),
  occasion(
    "festive",
    "Festive Season",
    "Festive Season Package",
    "festive-season",
    "Stock the kitchen for the season's feasts.",
    "The festive staples, oil, seasonings, drinks and biscuits — gift-wrapped with ribbon and a handwritten card.",
    120
  ),
  occasion(
    "wedding",
    "Wedding and Naming",
    "Wedding and Naming Package",
    "wedding-and-naming",
    "A generous gift for a new beginning.",
    "Rice, sugar, milk, drinks, dates and treats to celebrate a wedding or a naming — gift-wrapped with ribbon and a handwritten card.",
    130
  ),
  occasion(
    "thankYou",
    "Thank You",
    "Thank You Package",
    "thank-you",
    "A thoughtful way to say thank you.",
    "Tea, chocolate drink, honey, dates and something sweet — gift-wrapped with ribbon and a handwritten card.",
    140
  ),
  {
    // Hidden, not deleted (brief §1): `isActive: false` keeps it off every
    // public surface — the pages, search, the sitemap and the cart — while the
    // record survives for the day it returns.
    id: PACKAGE_IDS.soup,
    slug: "soup",
    name: "Soup Package",
    category: "soup",
    occasion: null,
    shortPromise: "Everything for a rich pot of Nigerian soup.",
    description:
      "Egusi, proteins, palm oil, leaves and seasonings for egusi, ogbono, afang or efo.",
    imageUrl: null,
    deliveryNote: null,
    bestBeforeNote: null,
    sortOrder: 900,
    isActive: false,
    options: [option(OPTION_IDS.soup, PACKAGE_IDS.soup, "Standard", null, 10, true)],
    items: listItems(PACKAGE_IDS.soup, OPTION_IDS.soup, "What's inside", SOUP_CONTENTS, false),
  },
];
