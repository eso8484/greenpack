import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicPackageBySlug } from "@/lib/packages";
import { startingPrice, formatNaira } from "@/lib/package-utils";
import PackageDetail from "@/components/packages/PackageDetail";

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<{ size?: string }> };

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
 * inside, delivery and best-before notes, gift note, Add to cart.
 *
 * A hidden package — Soup, anything switched off, anything when the Foodstuff
 * category is hidden — is a plain 404, never a page that cannot be bought.
 */
export default async function PackagePage({ params, searchParams }: Params) {
  const [{ slug }, { size }] = await Promise.all([params, searchParams]);
  const pkg = await getPublicPackageBySlug(slug);
  if (!pkg) notFound();
  return <PackageDetail pkg={pkg} initialSize={typeof size === "string" ? size : undefined} />;
}
