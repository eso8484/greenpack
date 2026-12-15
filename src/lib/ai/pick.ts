/**
 * Turning "this size, these changes" into a priced recommendation — server-only,
 * shared by "Help me choose" and "Use my list", and by their rule-based
 * fallbacks. Prices come from the catalogue; changes go through the one pricing
 * rule; anything that can't be honoured is dropped and named, never guessed.
 */
import { formatNaira, isPurchasable, itemPhotoMap, packagePhotos } from "@/lib/package-utils";
import { CUSTOMISATION_PROBLEM_TEXT, priceCustomisation, type CustomisationRequestLine } from "@/lib/customisation";
import type { AssistantCatalogue, SizeRef } from "./catalogue-context";
import { servesRange } from "./catalogue-context";
import type { AssistantPick } from "./types";

export function buildPick(
  cat: AssistantCatalogue,
  ref: SizeRef,
  {
    boxes = 1,
    reasons = [],
    changes = [],
    budget = null,
  }: { boxes?: number; reasons?: string[]; changes?: CustomisationRequestLine[]; budget?: number | null }
): AssistantPick {
  const { pkg, option } = ref;
  const purchasable = isPurchasable(option);
  let customisation = null;
  const notApplied: string[] = [];

  if (changes.length > 0) {
    if (!cat.customisationEnabled) {
      notApplied.push("Changing what's inside isn't available right now");
    } else {
      const priced = priceCustomisation({
        pkg,
        optionId: option.id,
        catalogue: cat.changeable,
        request: changes,
        lenient: true,
      });
      if (priced.ok) {
        customisation = priced.customisation;
        for (const p of priced.dropped) {
          const name = p.name ?? cat.items.find((c) => c.id === p.itemId)?.name ?? "An item";
          notApplied.push(`${name} ${CUSTOMISATION_PROBLEM_TEXT[p.reason]}`);
        }
      }
    }
  }

  const base = purchasable ? (option.priceNgn as number) : null;
  const boxPrice = base === null ? null : base + (customisation?.surchargeNgn ?? 0);
  const n = Math.max(1, Math.min(5, Math.round(boxes)));
  const total = boxPrice === null ? null : boxPrice * n;

  let budgetNote: string | null = null;
  if (budget && total && total > budget) {
    budgetNote = `About ${formatNaira(total - budget)} over your ${formatNaira(budget)} budget.`;
  } else if (budget && total) {
    budgetNote = `Within your ${formatNaira(budget)} budget.`;
  }

  return {
    packageId: pkg.id,
    slug: pkg.slug,
    name: pkg.name,
    category: pkg.category,
    imageUrl: pkg.imageUrl,
    ...packagePhotos(pkg, option.id, itemPhotoMap(cat.items)),
    optionId: option.id,
    optionLabel: option.label,
    multiSize: pkg.options.length > 1,
    serves: option.serves,
    boxes: n,
    purchasable,
    basePriceNgn: base,
    boxPriceNgn: boxPrice,
    totalNgn: total,
    reasons: reasons.slice(0, 3),
    customisation,
    notApplied: notApplied.slice(0, 4),
    budgetNote,
  };
}

/**
 * The rule-based size for a number of people among some sizes: the smallest
 * whose "Serves" range reaches them, else the largest, doubled up.
 */
export function sizeForPeople(sizes: SizeRef[], people: number): { ref: SizeRef; boxes: number } | null {
  const ranged = sizes
    .map((ref) => ({ ref, range: servesRange(ref.option.serves) }))
    .filter((x): x is { ref: SizeRef; range: [number, number] } => x.range !== null)
    .sort((a, b) => a.range[1] - b.range[1]);
  if (ranged.length === 0) return sizes[0] ? { ref: sizes[0], boxes: 1 } : null;
  const fit = ranged.find((x) => x.range[1] >= people);
  if (fit) return { ref: fit.ref, boxes: 1 };
  const largest = ranged[ranged.length - 1];
  return { ref: largest.ref, boxes: Math.min(5, Math.ceil(people / largest.range[1])) };
}
