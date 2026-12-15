import type { Metadata } from "next";
import { getPublicPackages } from "@/lib/packages";
import { corePackages, itemPhotoMap, occasionalPackages, toCardPackage } from "@/lib/package-utils";
import { readCatalogue } from "@/lib/catalogue";
import { CoreRow, PackagesHeaderBand, TrustStrip } from "@/components/packages/StorefrontSections";
import OccasionRow from "@/components/packages/OccasionRow";
import AssistantLauncher from "@/components/assistant/AssistantLauncher";
import { assistantAvailable } from "@/lib/ai/config";
import { speechConfig } from "@/lib/ai/speech";

export const metadata: Metadata = {
  title: "Packages",
  description:
    "Student, Family and Large Family foodstuff packages for the month, plus gift packages for birthdays, the festive season, weddings and namings. Delivered across Abuja.",
  alternates: { canonical: "/packages" },
};

/**
 * /packages (build prompt §3): the header band, the three core cards in fixed
 * order, the Occasional row, the trust strip. No filters, no tiers, no tabs.
 */
export default async function PackagesPage() {
  const [packages, assistantOn, catalogue] = await Promise.all([
    getPublicPackages(),
    assistantAvailable(),
    readCatalogue(),
  ]);
  const photos = itemPhotoMap(catalogue.items);
  const core = corePackages(packages).map((p) => toCardPackage(p, photos));
  const occasions = occasionalPackages(packages).map((p) => toCardPackage(p, photos));
  const occasionNames = occasions.map((o) => o.occasion).filter((o): o is string => Boolean(o));

  return (
    <>
      <PackagesHeaderBand
        assistant={
          assistantOn && packages.length > 0 ? (
            <AssistantLauncher occasions={occasionNames} voice={speechConfig() !== null} />
          ) : null
        }
      />
      <CoreRow packages={core} />
      {occasions.length > 0 && <OccasionRow packages={occasions} />}
      <TrustStrip />
    </>
  );
}
