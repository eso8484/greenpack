import dynamic from "next/dynamic";
import { isFoodstuffOnly } from "@/lib/storefront-mode";
import { getPublicPackages } from "@/lib/packages";
import { corePackages, occasionalPackages, toCardPackage } from "@/lib/package-utils";
import { CoreRow, HomeHero, TrustStrip } from "@/components/packages/StorefrontSections";
import OccasionRow from "@/components/packages/OccasionRow";

// Lazy, so the marketplace homepage's client components (its hero carousel,
// category rail, shop tiles — and the category and shop data they carry) are
// not shipped to phones on the Foodstuff-only homepage, where they never render.
const MarketplaceHome = dynamic(() => import("@/components/home/MarketplaceHome"));

/**
 * The homepage.
 *
 * In Foodstuff-only mode (the launch configuration) it is the package hero, the
 * three core cards, the Occasional row and the trust strip — and nothing else
 * (build prompt §13.3: no categories grid, no featured businesses).
 *
 * With FOODSTUFF_ONLY off the marketplace homepage returns unchanged.
 */
export default async function Home() {
  if (!isFoodstuffOnly()) return <MarketplaceHome />;

  const packages = await getPublicPackages();
  const core = corePackages(packages).map(toCardPackage);
  const occasions = occasionalPackages(packages).map(toCardPackage);

  return (
    <>
      <HomeHero />
      <CoreRow packages={core} />
      {occasions.length > 0 && <OccasionRow packages={occasions} />}
      <TrustStrip />
    </>
  );
}
