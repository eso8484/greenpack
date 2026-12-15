/**
 * What /admin/items may send for one catalogue item (migration 027).
 */
import { z } from "zod";

export const ItemFieldsSchema = z.object({
  name: z.string().trim().min(1, "Give the item a name").max(120),
  unit_label: z.string().trim().max(60),
  // Whole naira per unit; null = not priced (customers can't add or change it).
  price_ngn: z.number().int().positive("Prices must be above ₦0").max(10_000_000).nullable(),
  group_label: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((v) => (v ? v : null)),
  aliases: z
    .array(z.string().trim().min(1).max(40))
    .max(20)
    .transform((list) => [...new Set(list.map((a) => a.toLowerCase()))]),
  is_addable: z.boolean(),
  is_active: z.boolean(),
  sort_order: z.number().int().min(0).max(100000),
  // The item's photo (migration 029): an https link from /api/upload, or null to
  // remove it. https only — it lands in an <img src> on every package page. Not
  // sent = not changed, so a new item is created without the column.
  image_url: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v ? v : null))
    .refine((v) => v == null || /^https:\/\//i.test(v), "The photo must be an https:// link"),
});

export const ItemPatchSchema = ItemFieldsSchema.partial().refine((v) => Object.keys(v).length > 0, "Nothing to change");

/** A readable message for a failed write. */
export function itemWriteError(error: { code?: string; message?: string }): { status: number; message: string } {
  // PostgREST's "no such column": the code is out ahead of migration 029.
  if (error.code === "PGRST204" && /image_url/.test(error.message ?? "")) {
    return { status: 503, message: "Item photos need database migration 029. Apply it, then try again." };
  }
  if (error.code === "23505") return { status: 409, message: "Another item already has that name." };
  if (error.code === "23514") return { status: 400, message: "Some values are out of range — check the price and the unit." };
  return { status: 500, message: "Failed to save the item" };
}
