import type { Metadata } from "next";
import { getPublicPackages } from "@/lib/packages";
import { corePackages, occasionalPackages, toCardPackage } from "@/lib/package-utils";
import { CoreRow, PackagesHeaderBand, TrustStrip } from "@/components/packages/StorefrontSections";
import OccasionRow from "@/components/packages/OccasionRow";
import AssistantLauncher from "@/components/assistant/AssistantLauncher";
import { assistantAvailable } from "@/lib/ai/config";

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
  const [packages, assistantOn] = await Promise.all([getPublicPackages(), assistantAvailable()]);
  const core = corePackages(packages).map(toCardPackage);
  const occasions = occasionalPackages(packages).map(toCardPackage);
  const occasionNames = occasions.map((o) => o.occasion).filter((o): o is string => Boolean(o));

  return (
    <>
      <PackagesHeaderBand
        assistant={
          assistantOn && packages.length > 0 ? <AssistantLauncher variant="band" occasions={occasionNames} /> : null
        }
      />
      <CoreRow packages={core} />
      {occasions.length > 0 && <OccasionRow packages={occasions} />}
      <TrustStrip />
    </>
  );
}
