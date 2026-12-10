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
 * stripping) — that is how the SQL seed is regenerated.
 */
import type { FoodPackage, PackageItem, PackageOption } from "@/types/packages";

// ── Fixed ids ────────────────────────────────────────────────────────────────
const P = (n: string) => `5eed0000-0000-4000-8000-0000000000${n}`;
const O = (n: string) => `5eed0001-0000-4000-8000-0000000000${n}`;
const I = (n: number) => `5eed0002-0000-4000-8000-${String(n).padStart(12, "0")}`;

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
// The brief gives quantities only where it names them; elsewhere the quantity is
// left blank for the owner rather than made up.
const GIFT_GROUP = "In the gift box";
const PRESENTATION: [string, string] = ["Gift wrap, ribbon and handwritten card", "Included"];

const OCCASION_CONTENTS: Record<"birthday" | "festive" | "wedding" | "thankYou", [string, string][]> = {
  birthday: [
    ["Biscuits and cookies", ""],
    ["Chocolate", ""],
    ["Juice or malt drinks", ""],
    ["Popcorn", ""],
    ["Groundnuts", ""],
    ["Small cake mix", ""],
  ],
  festive: [
    ["Rice", "10 kg"],
    ["Vegetable oil", "3 litres"],
    ["Tomato paste", ""],
    ["Seasoning cubes", ""],
    ["Curry and thyme", ""],
    ["Spices", ""],
    ["Drinks", ""],
    ["Biscuits", ""],
  ],
  wedding: [
    ["Rice", "5 kg"],
    ["Sugar", ""],
    ["Powdered milk", ""],
    ["Chocolate drink", ""],
    ["Biscuits", ""],
    ["Dates", ""],
    ["Groundnuts", ""],
    ["Drinks", ""],
  ],
  thankYou: [
    ["Tea and chocolate drink", ""],
    ["Biscuits", ""],
    ["Groundnuts", ""],
    ["Dates", ""],
    ["Honey", ""],
    ["Small sweet treat", ""],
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

// ── Builders ─────────────────────────────────────────────────────────────────
let itemSeq = 0;
function item(
  packageId: string,
  optionId: string,
  groupLabel: string,
  itemName: string,
  quantityText: string,
  sortOrder: number
): PackageItem {
  itemSeq += 1;
  return { id: I(itemSeq), packageId, optionId, groupLabel, itemName, quantityText, sortOrder };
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
      out.push(item(packageId, optionId, group, row[0], qty, order));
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
  const lines = rows.map(([name, qty], i) => item(packageId, optionId, group, name, qty, (i + 1) * 10));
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
