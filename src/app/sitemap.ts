import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/hosts";
import { isFoodstuffOnly } from "@/lib/storefront-mode";
import { getPublicPackages } from "@/lib/packages";

/**
 * sitemap.xml — only what a visitor may actually open (build prompt §13.3:
 * "Google's sitemap lists no hidden pages").
 *
 * Package pages come from the same public read the storefront uses, so an
 * inactive package (Soup) or a hidden Foodstuff category simply drops out.
 * The marketplace's /browse joins only when FOODSTUFF_ONLY is off.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const packages = await getPublicPackages();

  const pages: MetadataRoute.Sitemap = [
    { url: siteUrl("/"), lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: siteUrl("/packages"), lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    ...packages.map((pkg) => ({
      url: siteUrl(`/packages/${pkg.slug}`),
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: pkg.category === "occasional" ? 0.7 : 0.8,
    })),
    { url: siteUrl("/help"), lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: siteUrl("/terms"), lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: siteUrl("/privacy"), lastModified: now, changeFrequency: "yearly", priority: 0.2 },
  ];

  if (!isFoodstuffOnly()) {
    pages.push({ url: siteUrl("/browse"), lastModified: now, changeFrequency: "daily", priority: 0.8 });
  }
  return pages;
}
