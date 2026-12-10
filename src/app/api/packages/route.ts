import { NextResponse } from "next/server";
import { getPublicPackages } from "@/lib/packages";
import { startingPrice } from "@/lib/package-utils";

/**
 * GET /api/packages — active packages with their options and starting price,
 * in sort order (build prompt §6). Empty when the Foodstuff category is
 * switched off; the Soup package (inactive) never appears.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const packages = await getPublicPackages();
    return NextResponse.json({
      success: true,
      data: packages.map((pkg) => ({ ...pkg, startingPrice: startingPrice(pkg) })),
    });
  } catch (err) {
    console.error("GET /api/packages", err);
    return NextResponse.json({ success: false, error: "Failed to load packages" }, { status: 500 });
  }
}
