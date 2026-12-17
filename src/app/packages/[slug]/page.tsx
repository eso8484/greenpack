import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicPackageBySlug } from "@/lib/packages";
import { startingPrice, formatNaira, itemPhotoMap } from "@/lib/package-utils";
import { readCatalogue } from "@/lib/catalogue";
import { isChangeable } from "@/lib/customisation";
import { getStoreSettings } from "@/lib/store-settings";
import { assistantAvailable } from "@/lib/ai/config";
import PackageDetail from "@/components/packages/PackageDetail";
import { packageJsonLd, jsonLdText } from "@/lib/package-jsonld";

type Params = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ size?: string; edit?: string; draft?: string }>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const pkg = await getPublicPackageBySlug(slug);
  if (!pkg) return { title: "Package not found", robots: { index: false } };
  const from = startingPrice(pkg);
  return {
    title: pkg.name,
    description: `${pkg.shortPromise}${from ? ` From ${formatNaira(from)}.` : ""} Sold by Green Pack Delight, delivered across Abuja.`,
    alternates: { canonical: `/packages/${pkg.slug}` },
    openGraph: { title: `${pkg.name} · Green Pack Delight`, description: pkg.shortPromise },
  };
}

/**
 * One package (build prompt §3): picture, name, price, size selector, What's
 * inside, delivery and best-before notes, gift note, Add to cart — and, when the
 * owner allows it, "Change what's inside" (migration 027).
 *
 * A hidden package — Soup, anything switched off, anything when the Foodstuff
 * category is hidden — is a plain 404, never a page that cannot be bought.
 */
export default async function PackagePage({ params, searchParams }: Params) {
  const [{ slug }, { size, edit, draft }] = await Promise.all([params, searchParams]);
  const pkg = await getPublicPackageBySlug(slug);
  if (!pkg) notFound();

  const [settings, catalogue, assistantOn] = await Promise.all([
    getStoreSettings(),
    readCatalogue(),
    assistantAvailable(),
  ]);
  // Priced, active items: what each line of the box is worth (shown on every
  // line, whether or not customising is switched on) and what can be added.
  // Prices come from the database alone — the seed fallback prices nothing.
  const pricedItems = catalogue.fromDatabase ? catalogue.items.filter(isChangeable) : [];

  const photos = itemPhotoMap(catalogue.items);
  const jsonLd = packageJsonLd(pkg, photos);

  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(jsonLd) }} />}
      <PackageDetail
        pkg={pkg}
        initialSize={typeof size === "string" ? size : undefined}
        catalogue={pricedItems}
        itemPhotos={photos}
        customisationEnabled={settings.customisationEnabled && pricedItems.length > 0}
        assistantOn={assistantOn}
        editLineId={typeof edit === "string" ? edit : undefined}
        fromAssistant={draft === "1"}
      />
    </>
  );
}
