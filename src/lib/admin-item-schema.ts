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
});

export const ItemPatchSchema = ItemFieldsSchema.partial().refine((v) => Object.keys(v).length > 0, "Nothing to change");

/** A readable message for a failed write. */
export function itemWriteError(error: { code?: string; message?: string }): { status: number; message: string } {
  if (error.code === "23505") return { status: 409, message: "Another item already has that name." };
  if (error.code === "23514") return { status: 400, message: "Some values are out of range — check the price and the unit." };
  return { status: 500, message: "Failed to save the item" };
}
