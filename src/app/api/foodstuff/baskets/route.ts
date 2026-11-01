import { NextResponse } from "next/server";
import { dbGetFoodstuffBaskets } from "@/lib/db";
import { ABUJA_DISTRICTS, ABUJA_MARKETS } from "@/lib/foodstuff-pricing";

export async function GET() {
  try {
    const baskets = await dbGetFoodstuffBaskets();

    return NextResponse.json({
      baskets,
      districts: ABUJA_DISTRICTS,
      markets: ABUJA_MARKETS,
    });
  } catch (error) {
    console.error("Failed to load foodstuff baskets:", error);
    return NextResponse.json({ error: "Failed to load foodstuff catalog" }, { status: 500 });
  }
}
