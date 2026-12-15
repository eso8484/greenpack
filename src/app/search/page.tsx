import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import dynamic from "next/dynamic";
import { isFoodstuffOnly } from "@/lib/storefront-mode";
import { getPublicPackages } from "@/lib/packages";
import { searchPackages } from "@/lib/package-search";
import { itemPhotoMap, toCardPackage } from "@/lib/package-utils";
import { readCatalogue } from "@/lib/catalogue";
import PackageCard from "@/components/packages/PackageCard";
import { btnPrimary, eyebrow } from "@/components/packages/styles";

// Lazy: only rendered with the marketplace on, so its code (and the mock data
// its helpers import) stays out of the Foodstuff-only search page.
const MarketplaceSearchResults = dynamic(() => import("@/components/search/MarketplaceSearchResults"));

export const metadata: Metadata = {
  title: "Search",
  // Result pages are never worth indexing.
  robots: { index: false, follow: true },
};

/**
 * /search — packages only in Foodstuff-only mode (build prompt §13.3), matched
 * on name, occasion and every item inside. Server-rendered: no client round
 * trip, so results paint with the page.
 *
 * With the marketplace back on, package hits still lead and the marketplace's
 * own results follow beneath them.
 */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const raw = (await searchParams).q;
  const query = (Array.isArray(raw) ? raw[0] : raw ?? "").trim().slice(0, 80);
  const hits = query ? searchPackages(await getPublicPackages(), query) : [];
  const photos = hits.length > 0 ? itemPhotoMap((await readCatalogue()).items) : {};
  const foodstuffOnly = isFoodstuffOnly();

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 md:px-6 md:pt-12">
      <p className={eyebrow}>Search</p>
      <h1 className="mt-3 font-display text-3xl text-forest dark:text-ivory md:text-4xl">
        {query ? (
          <>
            Results for <span className="italic">&ldquo;{query}&rdquo;</span>
          </>
        ) : (
          "Search our packages"
        )}
      </h1>

      <form action="/search" className="mt-6 flex max-w-xl gap-2" role="search">
        <label htmlFor="search-q" className="sr-only">
          Search packages
        </label>
        <input
          id="search-q"
          name="q"
          defaultValue={query}
          placeholder="Try rice, eggs, birthday, student…"
          className="min-h-[48px] w-full rounded-full border border-forest/15 bg-ivory-50 px-5 text-sm text-ink outline-none focus:border-forest/40 focus:ring-2 focus:ring-gold/40 dark:border-ivory/15 dark:bg-forest-900 dark:text-ivory"
        />
        <button type="submit" className={`${btnPrimary} min-h-[48px] shrink-0`}>
          Search
        </button>
      </form>

      {query && (
        <p className="mt-6 text-sm text-ink-muted dark:text-ivory/60">
          {hits.length === 0
            ? "No packages match that search."
            : `${hits.length} ${hits.length === 1 ? "package" : "packages"} found`}
        </p>
      )}

      {hits.length > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          {hits.map((hit) => (
            <div key={hit.pkg.id} className="flex flex-col gap-2">
              <PackageCard pkg={toCardPackage(hit.pkg, photos)} />
              {hit.matchedItems.length > 0 && (
                <p className="px-1 text-xs leading-relaxed text-ink-muted dark:text-ivory/60">
                  <span className="font-semibold text-forest dark:text-ivory">Inside: </span>
                  {hit.matchedItems.join(", ")}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {query && hits.length === 0 && foodstuffOnly && (
        <div className="mt-8 rounded-xl border border-dashed border-forest/20 p-8 text-center dark:border-white/15">
          <p className="font-display text-2xl text-forest dark:text-ivory">Nothing quite matches</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted dark:text-ivory/60">
            Try a package name, an occasion, or something you cook with — every item inside each
            package is searchable.
          </p>
          <Link href="/packages" className={`${btnPrimary} mt-6`}>
            See all packages
          </Link>
        </div>
      )}

      {!foodstuffOnly && query && (
        <div className="mt-12">
          <Suspense fallback={null}>
            <MarketplaceSearchResults />
          </Suspense>
        </div>
      )}
    </div>
  );
}
