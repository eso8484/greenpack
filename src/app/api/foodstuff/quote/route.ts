import { NextRequest, NextResponse } from "next/server";
import {
  calculateFoodstuffPricing,
  getEstimatedDistanceKm,
  findRecommendedMarket,
  ABUJA_MARKETS,
  ABUJA_DISTRICTS,
} from "@/lib/foodstuff-pricing";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      goodsCost = 0,
      districtId = "wuse-2",
      marketId,
      heavyItemsCount = 0,
      isPeak = false,
      isLateNight = false,
    } = body;

    const recommendedMarket = marketId
      ? ABUJA_MARKETS.find((m) => m.id === marketId) || ABUJA_MARKETS[0]
      : findRecommendedMarket(districtId);

    const distanceKm = getEstimatedDistanceKm(districtId, recommendedMarket.id);

    const breakdown = calculateFoodstuffPricing({
      goodsCost: Number(goodsCost) || 0,
      distanceKm,
      heavyItemsCount: Number(heavyItemsCount) || 0,
      isPeak: Boolean(isPeak),
      isLateNight: Boolean(isLateNight),
      riderIsShopper: true,
    });

    const district = ABUJA_DISTRICTS.find((d) => d.id === districtId);

    return NextResponse.json({
      breakdown,
      market: recommendedMarket,
      district: district || { id: districtId, name: districtId },
      distanceKm,
    });
  } catch (error) {
    console.error("Failed to calculate foodstuff quote:", error);
    return NextResponse.json({ error: "Failed to calculate quote" }, { status: 400 });
  }
}
