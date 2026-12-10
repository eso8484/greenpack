/**
 * What the package editor may send — validated before it reaches
 * `admin_upsert_package()` (migration 025). The database re-checks the shape
 * (slug format, price > 0, one default size, items belong to their package);
 * this layer turns those into readable messages and caps sizes.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { isMissingTable, migrationMissingResponse } from "@/lib/admin-auth";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const PackageFieldsSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Web address: lowercase letters, numbers and dashes only")
    .max(80),
  name: z.string().trim().min(1, "Give the package a name").max(120),
  category: z.enum(["student", "family", "large_family", "occasional", "soup"]),
  occasion: optionalText(60),
  short_promise: z.string().trim().max(200),
  description: z.string().trim().max(2000),
  // https only: this lands in an <img src>.
  image_url: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https:\/\//i.test(v), "The photo must be an https:// link"),
  delivery_note: optionalText(500),
  best_before_note: optionalText(500),
  sort_order: z.number().int().min(0).max(100000),
  is_active: z.boolean(),
});

export const OptionSchema = z.object({
  /** Client-generated for a new size, so items can refer to it in the same save. */
  id: z.string().uuid(),
  label: z.string().trim().min(1, "Every size needs a name").max(60),
  serves: optionalText(120),
  price_ngn: z.number().int().positive("Prices must be above ₦0").max(100_000_000).nullable(),
  is_default: z.boolean(),
  is_active: z.boolean(),
  sort_order: z.number().int(),
});

export const ItemSchema = z.object({
  option_id: z.string().uuid().nullable(),
  group_label: optionalText(60),
  item_name: z.string().trim().min(1).max(120),
  quantity_text: z.string().trim().max(60),
  sort_order: z.number().int(),
  // Migration 027: the priced item this line is made of, and how many units.
  catalogue_item_id: z.string().uuid().nullish().transform((v) => v ?? null),
  units: z.number().int().min(1, "Unit counts start at 1").max(999).nullish().transform((v) => v ?? null),
});

export const PackageSaveSchema = z
  .object({
    package: PackageFieldsSchema,
    options: z.array(OptionSchema).min(1, "A package needs at least one size").max(10),
    items: z.array(ItemSchema).max(500),
  })
  .superRefine((value, ctx) => {
    const defaults = value.options.filter((o) => o.is_default).length;
    if (defaults !== 1) {
      ctx.addIssue({ code: "custom", message: "Choose exactly one default size", path: ["options"] });
    }
    const ids = new Set(value.options.map((o) => o.id));
    if (ids.size !== value.options.length) {
      ctx.addIssue({ code: "custom", message: "Two sizes share an id", path: ["options"] });
    }
    if (value.items.some((i) => i.option_id !== null && !ids.has(i.option_id))) {
      ctx.addIssue({ code: "custom", message: "An item refers to a size that isn't on this package", path: ["items"] });
    }
    // One item, one line per size: two lines of the same item would make a
    // customer's "take it out" ambiguous.
    const seen = new Set<string>();
    for (const item of value.items) {
      if (!item.catalogue_item_id) continue;
      const key = `${item.option_id ?? "all"}:${item.catalogue_item_id}`;
      if (seen.has(key)) {
        ctx.addIssue({ code: "custom", message: `${item.item_name} is linked to the same priced item twice in one size`, path: ["items"] });
        break;
      }
      seen.add(key);
    }
    if (value.package.category === "occasional" && !value.package.occasion) {
      ctx.addIssue({ code: "custom", message: "Occasional packages need an occasion (e.g. Birthday)", path: ["package", "occasion"] });
    }
  });

export type PackageSave = z.infer<typeof PackageSaveSchema>;

/** First human-readable message from a failed parse. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Some details are missing or invalid";
}

/** Database errors from admin_upsert_package() as messages an admin can act on. */
export function saveError(error: { code?: string; message?: string }) {
  if (isMissingTable(error) || error.code === "PGRST202") return migrationMissingResponse("025_packages");
  if (error.code === "23505") {
    const message = /slug/i.test(error.message ?? "")
      ? "Another package already uses that web address."
      : "Only one size can be the default.";
    return NextResponse.json({ success: false, error: message }, { status: 409 });
  }
  if (error.code === "23503") {
    const message = /catalogue/i.test(error.message ?? "")
      ? "A row is linked to an item that no longer exists. Pick another item for it."
      : "An item refers to a size that doesn't belong to this package.";
    return NextResponse.json({ success: false, error: message }, { status: 409 });
  }
  if (error.code === "23514") {
    return NextResponse.json(
      { success: false, error: "Some values are out of range — check prices and the web address." },
      { status: 400 }
    );
  }
  console.error("admin package save", error);
  return NextResponse.json({ success: false, error: "Failed to save the package" }, { status: 500 });
}
