import { NextResponse } from "next/server";
import { getPublicPackages } from "@/lib/packages";
import { itemPhotoMap, startingPrice } from "@/lib/package-utils";
import { readCatalogue } from "@/lib/catalogue";

/**
 * GET /api/packages — active packages with their options and starting price,
 * in sort order (build prompt §6). Empty when the Foodstuff category is
 * switched off; the Soup package (inactive) never appears. `photos` maps a
 * catalogue item id to its photo (migration 029), for pictures built in the
 * browser (`toCardPackage`).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [packages, catalogue] = await Promise.all([getPublicPackages(), readCatalogue()]);
    return NextResponse.json({
      success: true,
      data: packages.map((pkg) => ({ ...pkg, startingPrice: startingPrice(pkg) })),
      photos: itemPhotoMap(catalogue.items),
    });
  } catch (err) {
    console.error("GET /api/packages", err);
    return NextResponse.json({ success: false, error: "Failed to load packages" }, { status: 500 });
  }
}
