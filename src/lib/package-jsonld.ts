import type { FoodPackage } from "@/types/packages";
import type { ItemPhotoMap } from "@/lib/package-utils";
import { activeOptions } from "@/lib/package-utils";
import { siteUrl } from "@/lib/hosts";

/**
 * Structured data for one package page (schema.org Product), so search engines
 * can show the name, price and picture of a box. Built from what the page itself
 * shows: the same priced sizes, the box's photo or its items' photos. An
 * unpriced package gets none — a Product with no offer is not eligible anyway,
 * and prices are never invented.
 */
export function packageJsonLd(pkg: FoodPackage, photos: ItemPhotoMap): Record<string, unknown> | null {
  const prices = activeOptions(pkg)
    .map((o) => o.priceNgn)
    .filter((p): p is number => typeof p === "number" && p > 0);
  if (prices.length === 0) return null;

  const url = siteUrl(`/packages/${pkg.slug}`);
  const seller = { "@type": "Organization", name: "Green Pack Delight", url: siteUrl("/") };
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const offers =
    prices.length === 1
      ? { "@type": "Offer", price: low, priceCurrency: "NGN", availability: "https://schema.org/InStock", url, seller }
      : {
          "@type": "AggregateOffer",
          lowPrice: low,
          highPrice: high,
          offerCount: prices.length,
          priceCurrency: "NGN",
          availability: "https://schema.org/InStock",
          url,
          seller,
        };

  const images = pkg.imageUrl
    ? [pkg.imageUrl]
    : [...new Set(pkg.items.map((i) => (i.catalogueItemId ? photos[i.catalogueItemId]?.url : undefined)))]
        .filter((u): u is string => typeof u === "string" && u.startsWith("https://"))
        .slice(0, 4);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: pkg.name,
    description: pkg.description || pkg.shortPromise,
    url,
    brand: { "@type": "Brand", name: "Green Pack Delight" },
    category: "Food packages",
    ...(images.length ? { image: images } : {}),
    offers,
  };
}

/** JSON for an inline <script type="application/ld+json">: no "<" can close the tag. */
export function jsonLdText(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
