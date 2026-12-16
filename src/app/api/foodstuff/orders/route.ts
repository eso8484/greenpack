import { NextRequest, NextResponse } from "next/server";
import { dbCreateFoodstuffOrder, dbGetFoodstuffOrders } from "@/lib/db";
import {
  calculateFoodstuffPricing,
  getEstimatedDistanceKm,
  findRecommendedMarket,
  ABUJA_DISTRICTS,
  ABUJA_MARKETS,
} from "@/lib/foodstuff-pricing";
import { FoodstuffCustomItem, FoodstuffOrderStatus } from "@/types/foodstuff";
import { notifyFoodstuffOrderConfirmed } from "@/lib/termii";
import { requireCourierOrAdmin } from "@/lib/staff-auth";

export async function GET(req: NextRequest) {
  try {
    // Every order, with names, phones and addresses: staff only.
    const staff = await requireCourierOrAdmin();
    if (!staff.ok) return staff.response;

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") as FoodstuffOrderStatus | null;
    const customerId = searchParams.get("customerId") || undefined;
    const shopperId = searchParams.get("shopperId") || undefined;
    const limit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 50;

    const orders = await dbGetFoodstuffOrders({
      status: status || undefined,
      customerId,
      shopperId,
      limit,
    });

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Failed to fetch foodstuff orders:", error);
    return NextResponse.json({ error: "Failed to fetch orders" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      customerName,
      customerPhone,
      customerEmail,
      customerId,
      orderType = "basket",
      basketId,
      basketName,
      shoppingList = [],
      districtId = "wuse-2",
      deliveryAddress,
      deliveryWindow = "2:00 PM - 4:00 PM",
      marketId,
      heavyItemsCount = 0,
      specialInstructions,
      isPeak = false,
      isLateNight = false,
    } = body;

    if (!customerName || !customerPhone || !deliveryAddress) {
      return NextResponse.json(
        { error: "Name, phone number, and delivery address are required." },
        { status: 400 }
      );
    }

    if (!Array.isArray(shoppingList) || shoppingList.length === 0) {
      return NextResponse.json(
        { error: "Shopping list cannot be empty." },
        { status: 400 }
      );
    }

    // Resolve market and district
    const recommendedMarket = marketId
      ? ABUJA_MARKETS.find((m) => m.id === marketId) || ABUJA_MARKETS[0]
      : findRecommendedMarket(districtId);

    const district = ABUJA_DISTRICTS.find((d) => d.id === districtId) || ABUJA_DISTRICTS[0];
    const distanceKm = getEstimatedDistanceKm(district.id, recommendedMarket.id);

    // Sum estimated goods cost
    const computedGoodsCost = shoppingList.reduce((sum: number, item: FoodstuffCustomItem) => {
      return sum + (Number(item.estimatedPrice) || 0);
    }, 0);

    // Calculate canonical pricing
    const pricingBreakdown = calculateFoodstuffPricing({
      goodsCost: computedGoodsCost,
      distanceKm,
      heavyItemsCount: Number(heavyItemsCount) || 0,
      isPeak: Boolean(isPeak),
      isLateNight: Boolean(isLateNight),
      riderIsShopper: true,
    });

    // Unique reference: e.g. GPF-2610-8492
    const now = new Date();
    const dateStr = now.toISOString().slice(2, 10).replace(/-/g, "");
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const orderReference = `GPF-${dateStr}-${randomSuffix}`;

    const newOrder = await dbCreateFoodstuffOrder({
      orderReference,
      customerId: customerId || "guest",
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail ? customerEmail.trim() : undefined,
      orderType,
      basketId,
      basketName,
      shoppingList,
      marketId: recommendedMarket.id,
      marketName: recommendedMarket.name,
      deliveryDistrictId: district.id,
      deliveryDistrictName: district.name,
      deliveryAddress: deliveryAddress.trim(),
      deliveryWindow,
      distanceKm,
      heavyItemsCount: Number(heavyItemsCount) || 0,
      specialInstructions: specialInstructions ? specialInstructions.trim() : undefined,
      pricing: {
        goodsCost: pricingBreakdown.goodsCost,
        shoppingFee: pricingBreakdown.shoppingFee,
        deliveryFee: pricingBreakdown.deliveryFee,
        serviceFee: pricingBreakdown.serviceFee,
        extrasTotal: pricingBreakdown.extrasTotal,
        totalFees: pricingBreakdown.totalFees,
        customerTotal: pricingBreakdown.customerTotal,
      },
      riderPayout: {
        deliveryPay: pricingBreakdown.riderDeliveryPay,
        shoppingCut: pricingBreakdown.riderShoppingCut,
        heavyShare: pricingBreakdown.riderHeavyShare,
        totalRiderPay: pricingBreakdown.riderTotalPay,
      },
      goodsPhotos: [],
      status: "pending",
    });

    // Fire & forget confirmation SMS
    notifyFoodstuffOrderConfirmed(newOrder.customerPhone, newOrder.orderReference).catch((err) =>
      console.error("SMS notification failed:", err)
    );

    return NextResponse.json({ order: newOrder }, { status: 201 });
  } catch (error) {
    console.error("Failed to create foodstuff order:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create order" },
      { status: 500 }
    );
  }
}
