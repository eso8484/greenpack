import type { Metadata } from "next";
import { getPublicPackages } from "@/lib/packages";
import { corePackages, occasionalPackages, toCardPackage } from "@/lib/package-utils";
import { CoreRow, PackagesHeaderBand, TrustStrip } from "@/components/packages/StorefrontSections";
import OccasionRow from "@/components/packages/OccasionRow";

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
  const packages = await getPublicPackages();
  const core = corePackages(packages).map(toCardPackage);
  const occasions = occasionalPackages(packages).map(toCardPackage);

  return (
    <>
      <PackagesHeaderBand />
      <CoreRow packages={core} />
      {occasions.length > 0 && <OccasionRow packages={occasions} />}
      <TrustStrip />
    </>
  );
}
