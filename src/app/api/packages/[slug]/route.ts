import { NextResponse } from "next/server";
import { getPublicPackageBySlug } from "@/lib/packages";
import { startingPrice } from "@/lib/package-utils";

/** GET /api/packages/{slug} — one package with its options and item list (§6). */
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const pkg = await getPublicPackageBySlug(slug);
    if (!pkg) {
      return NextResponse.json({ success: false, error: "Package not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: { ...pkg, startingPrice: startingPrice(pkg) } });
  } catch (err) {
    console.error("GET /api/packages/[slug]", err);
    return NextResponse.json({ success: false, error: "Failed to load package" }, { status: 500 });
  }
}
