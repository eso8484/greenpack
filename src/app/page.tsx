import dynamic from "next/dynamic";
import { isFoodstuffOnly } from "@/lib/storefront-mode";
import { getPublicPackages } from "@/lib/packages";
import { corePackages, occasionalPackages, toCardPackage } from "@/lib/package-utils";
import { CoreRow, HomeHero, TrustStrip } from "@/components/packages/StorefrontSections";
import OccasionRow from "@/components/packages/OccasionRow";
import AssistantLauncher from "@/components/assistant/AssistantLauncher";
import { assistantAvailable } from "@/lib/ai/config";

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

  const [packages, assistantOn] = await Promise.all([getPublicPackages(), assistantAvailable()]);
  const core = corePackages(packages).map(toCardPackage);
  const occasions = occasionalPackages(packages).map(toCardPackage);
  const occasionNames = occasions.map((o) => o.occasion).filter((o): o is string => Boolean(o));

  return (
    <>
      <HomeHero
        assistant={
          assistantOn && packages.length > 0 ? <AssistantLauncher variant="hero" occasions={occasionNames} /> : null
        }
      />
      <CoreRow packages={core} />
      {occasions.length > 0 && <OccasionRow packages={occasions} />}
      <TrustStrip />
    </>
  );
}
