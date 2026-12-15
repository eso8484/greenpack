import dynamic from "next/dynamic";
import { isFoodstuffOnly } from "@/lib/storefront-mode";
import { getPublicPackages } from "@/lib/packages";
import { PICTURE_PHOTOS, corePackages, itemPhotoMap, occasionalPackages, toCardPackage } from "@/lib/package-utils";
import { readCatalogue } from "@/lib/catalogue";
import { AssistantHomeHero, CoreRow, HomeHero, TrustStrip } from "@/components/packages/StorefrontSections";
import OccasionRow from "@/components/packages/OccasionRow";
import HeroAssistant from "@/components/assistant/HeroAssistant";
import { assistantAvailable } from "@/lib/ai/config";
import { speechConfig } from "@/lib/ai/speech";

// Lazy, so the marketplace homepage's client components (its hero carousel,
// category rail, shop tiles — and the category and shop data they carry) are
// not shipped to phones on the Foodstuff-only homepage, where they never render.
const MarketplaceHome = dynamic(() => import("@/components/home/MarketplaceHome"));

/**
 * The homepage.
 *
 * In Foodstuff-only mode (the launch configuration) it is the hero, the three
 * core cards, the Occasional row and the trust strip — and nothing else (build
 * prompt §13.3: no categories grid, no featured businesses). While the shopping
 * assistant is on, the hero is the assistant's (the owner wants the AI to be
 * the first thing a visitor sees); otherwise it is the package hero.
 *
 * With FOODSTUFF_ONLY off the marketplace homepage returns unchanged.
 */
export default async function Home() {
  if (!isFoodstuffOnly()) return <MarketplaceHome />;

  const [packages, assistantOn, catalogue] = await Promise.all([
    getPublicPackages(),
    assistantAvailable(),
    readCatalogue(),
  ]);
  const photos = itemPhotoMap(catalogue.items);
  const core = corePackages(packages).map((p) => toCardPackage(p, photos));
  const occasions = occasionalPackages(packages).map((p) => toCardPackage(p, photos));
  const occasionNames = occasions.map((o) => o.occasion).filter((o): o is string => Boolean(o));
  // The hero's photos: what the everyday packages hold, one photo per item.
  const heroPhotos = [...new Map(core.flatMap((c) => c.photos).map((p) => [p.url, p])).values()].slice(0, PICTURE_PHOTOS);
  // Voice feeds the assistant: it needs the assistant on, and a speech key.
  const voiceOn = assistantOn && speechConfig() !== null;

  return (
    <>
      {assistantOn && packages.length > 0 ? (
        <AssistantHomeHero
          assistant={<HeroAssistant occasions={occasionNames} voice={voiceOn} />}
          photos={heroPhotos}
          voice={voiceOn}
        />
      ) : (
        <HomeHero photos={heroPhotos} />
      )}
      <CoreRow packages={core} />
      {occasions.length > 0 && <OccasionRow packages={occasions} />}
      <TrustStrip />
    </>
  );
}
