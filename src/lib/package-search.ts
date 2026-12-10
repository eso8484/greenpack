/**
 * Package search — what /api/search, /api/search/suggest and the /search page
 * use while the store sells packages (build prompt §13.3: "Search returns
 * packages only").
 *
 * It searches what a shopper actually types: a package name ("family"), an
 * occasion ("birthday"), or a food ("semovita", "eggs") — the last matched
 * against every line of "What's inside", so the answer to "which package has
 * stockfish?" is a search away. Every term must match somewhere (AND).
 *
 * Takes the already-public catalogue, so it can never surface a hidden
 * package: visibility is decided before this runs (src/lib/packages.ts).
 */
import type { FoodPackage } from "@/types";

const KIND_WORDS: Record<FoodPackage["category"], string> = {
  student: "student single shared students campus",
  family: "family household home",
  large_family: "large family big household extended",
  occasional: "gift occasion occasional present hamper",
  soup: "soup",
};

export interface PackageSearchHit {
  pkg: FoodPackage;
  score: number;
  /** Item names that matched, in "What's inside" order, de-duplicated. */
  matchedItems: string[];
}

export function searchPackages(packages: FoodPackage[], query: string): PackageSearchHit[] {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ""))
    .filter((t) => t.length > 0);
  if (terms.length === 0) return [];

  const hits: PackageSearchHit[] = [];
  for (const pkg of packages) {
    const name = pkg.name.toLowerCase();
    const occasion = (pkg.occasion ?? "").toLowerCase();
    const kind = KIND_WORDS[pkg.category] ?? "";
    const prose = `${pkg.shortPromise} ${pkg.description}`.toLowerCase();
    const itemNames = [...new Set(pkg.items.map((i) => i.itemName))];

    let score = 0;
    const matched = new Set<string>();
    let allTermsFound = true;

    for (const term of terms) {
      let found = false;
      if (name.includes(term)) {
        score += 10;
        found = true;
      }
      if (occasion.includes(term)) {
        score += 8;
        found = true;
      }
      if (kind.includes(term)) {
        score += 5;
        found = true;
      }
      if (prose.includes(term)) {
        score += 2;
        found = true;
      }
      for (const item of itemNames) {
        if (item.toLowerCase().includes(term)) {
          matched.add(item);
          found = true;
        }
      }
      if (!found) {
        allTermsFound = false;
        break;
      }
    }

    if (!allTermsFound) continue;
    score += Math.min(matched.size, 4) * 2;
    // A food search ("rice", "eggs") is usually a monthly shop, not a gift:
    // let the core packages lead when the match came from what's inside.
    if (matched.size > 0 && pkg.category !== "occasional") score += 3;
    hits.push({ pkg, score, matchedItems: itemNames.filter((n) => matched.has(n)) });
  }

  return hits.sort((a, b) => b.score - a.score || a.pkg.sortOrder - b.pkg.sortOrder);
}

/** "Includes Rice (parboiled), Garri" — or the promise when nothing inside matched. */
export function hitSummary(hit: PackageSearchHit): string {
  if (hit.matchedItems.length === 0) return hit.pkg.shortPromise;
  const shown = hit.matchedItems.slice(0, 3).join(", ");
  const more = hit.matchedItems.length > 3 ? ` +${hit.matchedItems.length - 3} more` : "";
  return `Includes ${shown}${more}`;
}
