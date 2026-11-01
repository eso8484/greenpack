/**
 * GreenPack Fresh — Foodstuff Shop-and-Deliver Pricing Engine
 *
 * Implements the verified business plan pricing rules for Abuja:
 * - Transparent tiered shopping fee (flat or percentage of goods)
 * - Distance-based delivery fee (base + per-km)
 * - Flat packaging and administrative service fee
 * - Extras (heavy items, peak hours, late night, waiting)
 * - Fair rider payout split (delivery base/km, heavy share, shopper commission)
 * - Guaranteed platform margins with minimum order guardrails
 */

export interface AbujaMarket {
  id: string;
  name: string;
  district: string;
  description: string;
}

export const ABUJA_MARKETS: AbujaMarket[] = [
  {
    id: "wuse-market",
    name: "Wuse Market",
    district: "Wuse Zone 5",
    description: "Central general market — best for fresh vegetables, spices, grains, and meats",
  },
  {
    id: "utako-market",
    name: "Utako Market",
    district: "Utako",
    description: "Wholesale grain, tuber, and bulk produce hub with competitive farm-gate rates",
  },
  {
    id: "garki-market",
    name: "Garki Modern Market",
    district: "Garki 2",
    description: "South-central market known for organized meat, seafood, and soup ingredients",
  },
];

export interface AbujaDistrict {
  id: string;
  name: string;
  zone: "Central" | "Residential" | "Satellite";
  marketDistancesKm: Record<string, number>; // marketId -> km
}

export const ABUJA_DISTRICTS: AbujaDistrict[] = [
  {
    id: "wuse-2",
    name: "Wuse 2",
    zone: "Central",
    marketDistancesKm: { "wuse-market": 2.0, "utako-market": 3.5, "garki-market": 6.0 },
  },
  {
    id: "wuse-zones",
    name: "Wuse Zones (1-7)",
    zone: "Central",
    marketDistancesKm: { "wuse-market": 1.5, "utako-market": 3.0, "garki-market": 5.0 },
  },
  {
    id: "maitama",
    name: "Maitama",
    zone: "Central",
    marketDistancesKm: { "wuse-market": 4.5, "utako-market": 7.0, "garki-market": 8.5 },
  },
  {
    id: "jabi",
    name: "Jabi",
    zone: "Central",
    marketDistancesKm: { "wuse-market": 5.0, "utako-market": 2.5, "garki-market": 9.0 },
  },
  {
    id: "utako",
    name: "Utako",
    zone: "Central",
    marketDistancesKm: { "wuse-market": 3.5, "utako-market": 1.5, "garki-market": 7.5 },
  },
  {
    id: "garki",
    name: "Garki (Area 1-11 & Garki 2)",
    zone: "Central",
    marketDistancesKm: { "wuse-market": 5.5, "utako-market": 7.0, "garki-market": 2.0 },
  },
  {
    id: "asokoro",
    name: "Asokoro",
    zone: "Central",
    marketDistancesKm: { "wuse-market": 7.5, "utako-market": 9.5, "garki-market": 4.5 },
  },
  {
    id: "cbd",
    name: "Central Business District (CBD)",
    zone: "Central",
    marketDistancesKm: { "wuse-market": 4.0, "utako-market": 5.5, "garki-market": 4.0 },
  },
  {
    id: "gwarinpa",
    name: "Gwarinpa Estate",
    zone: "Residential",
    marketDistancesKm: { "wuse-market": 11.0, "utako-market": 9.0, "garki-market": 15.0 },
  },
  {
    id: "life-camp",
    name: "Life Camp",
    zone: "Residential",
    marketDistancesKm: { "wuse-market": 8.5, "utako-market": 6.5, "garki-market": 12.0 },
  },
  {
    id: "katampe",
    name: "Katampe & Katampe Ext.",
    zone: "Residential",
    marketDistancesKm: { "wuse-market": 6.5, "utako-market": 7.5, "garki-market": 11.0 },
  },
  {
    id: "jahi-mabushi",
    name: "Jahi / Mabushi",
    zone: "Residential",
    marketDistancesKm: { "wuse-market": 5.5, "utako-market": 4.5, "garki-market": 9.5 },
  },
  {
    id: "guzape",
    name: "Guzape",
    zone: "Residential",
    marketDistancesKm: { "wuse-market": 9.0, "utako-market": 11.0, "garki-market": 5.5 },
  },
  {
    id: "apo-gudu",
    name: "Apo / Gudu / Durumi",
    zone: "Residential",
    marketDistancesKm: { "wuse-market": 8.5, "utako-market": 10.0, "garki-market": 4.0 },
  },
  {
    id: "lokogoma",
    name: "Lokogoma",
    zone: "Residential",
    marketDistancesKm: { "wuse-market": 13.0, "utako-market": 13.5, "garki-market": 9.0 },
  },
  {
    id: "kubwa",
    name: "Kubwa",
    zone: "Satellite",
    marketDistancesKm: { "wuse-market": 18.0, "utako-market": 16.0, "garki-market": 22.0 },
  },
  {
    id: "lugbe",
    name: "Lugbe / Airport Road",
    zone: "Satellite",
    marketDistancesKm: { "wuse-market": 17.0, "utako-market": 16.0, "garki-market": 18.0 },
  },
];

export function getEstimatedDistanceKm(districtId: string, marketId: string = "wuse-market"): number {
  const district = ABUJA_DISTRICTS.find((d) => d.id === districtId);
  if (!district) return 5.0; // fallback standard central distance
  return district.marketDistancesKm[marketId] ?? 5.0;
}

export function findRecommendedMarket(districtId: string): AbujaMarket {
  const district = ABUJA_DISTRICTS.find((d) => d.id === districtId);
  if (!district) return ABUJA_MARKETS[0];

  let closestMarketId = "wuse-market";
  let minDistance = Infinity;

  for (const [marketId, distance] of Object.entries(district.marketDistancesKm)) {
    if (distance < minDistance) {
      minDistance = distance;
      closestMarketId = marketId;
    }
  }

  return ABUJA_MARKETS.find((m) => m.id === closestMarketId) || ABUJA_MARKETS[0];
}

export interface FoodstuffPricingInput {
  goodsCost: number; // Estimated naira value of items
  distanceKm: number; // Delivery distance from market
  heavyItemsCount?: number; // Bags of rice (25kg+), tubers of yam, 25L oil, etc.
  isPeak?: boolean; // Weekend, Friday evening, rain
  isLateNight?: boolean; // Order after 8:00 PM
  waitingMinutes?: number; // Courier waiting time over 10 min
  riderIsShopper?: boolean; // Default true: rider handles shopping and delivery
}

export interface FoodstuffPricingBreakdown {
  goodsCost: number;
  shoppingFee: number;
  shoppingTierLabel: string;
  deliveryFee: number;
  serviceFee: number;
  heavyItemFee: number;
  peakFee: number;
  lateNightFee: number;
  waitingFee: number;
  extrasTotal: number;
  rawFeesTotal: number;
  minimumFeeAdjustment: number;
  totalFees: number;
  customerTotal: number;

  // Courier / Rider Share
  riderDeliveryPay: number;
  riderHeavyShare: number;
  riderPeakShare: number;
  riderWaitingShare: number;
  riderShoppingCut: number;
  riderTotalPay: number;

  // GreenPack Platform Margin
  platformDeliveryMargin: number;
  platformShoppingMargin: number;
  platformServiceFee: number;
  platformNetProfit: number;

  // Validation
  isBelowMinimumBasket: boolean;
  minimumBasketShortfall: number;
}

export const FOODSTUFF_RATES = {
  MIN_BASKET_AMOUNT: 5000,
  MIN_TOTAL_FEES: 2000,
  SERVICE_FEE_FLAT: 300,
  DELIVERY_BASE: 700,
  DELIVERY_PER_KM: 150,
  DELIVERY_PER_KM_BEYOND_15KM: 200,
  HEAVY_ITEM_UNIT_FEE: 500,
  HEAVY_ITEM_RIDER_SHARE: 300,
  LATE_NIGHT_FEE: 500,
  PEAK_DELIVERY_SURCHARGE_PCT: 0.15,
  WAITING_FEE_PER_10MIN: 300,
  RIDER_DELIVERY_BASE: 500,
  RIDER_DELIVERY_PER_KM: 100,
  RIDER_SHOPPER_CUT_PCT: 0.45, // 45% of shopping fee
} as const;

export function calculateFoodstuffPricing(input: FoodstuffPricingInput): FoodstuffPricingBreakdown {
  const {
    goodsCost,
    distanceKm,
    heavyItemsCount = 0,
    isPeak = false,
    isLateNight = false,
    waitingMinutes = 0,
    riderIsShopper = true,
  } = input;

  const validGoodsCost = Math.max(0, Math.round(goodsCost));
  const validDistance = Math.max(0.5, Number(distanceKm) || 1.0);

  // 1. Tiered Shopping Fee
  let shoppingFee = 1000;
  let shoppingTierLabel = "Flat ₦1,000 (Orders up to ₦10,000)";

  if (validGoodsCost > 70000) {
    shoppingFee = Math.round(validGoodsCost * 0.05);
    shoppingTierLabel = "5% of goods (Orders above ₦70,000)";
  } else if (validGoodsCost > 30000) {
    shoppingFee = Math.round(validGoodsCost * 0.06);
    shoppingTierLabel = "6% of goods (₦30,001 to ₦70,000)";
  } else if (validGoodsCost > 10000) {
    shoppingFee = Math.round(validGoodsCost * 0.08);
    shoppingTierLabel = "8% of goods (₦10,001 to ₦30,000)";
  }

  // 2. Distance-based Delivery Fee
  let baseDelivery = FOODSTUFF_RATES.DELIVERY_BASE;
  if (validDistance <= 15) {
    baseDelivery += Math.round(validDistance * FOODSTUFF_RATES.DELIVERY_PER_KM);
  } else {
    // 15km standard + additional rate for distant satellite trips
    baseDelivery +=
      Math.round(15 * FOODSTUFF_RATES.DELIVERY_PER_KM) +
      Math.round((validDistance - 15) * FOODSTUFF_RATES.DELIVERY_PER_KM_BEYOND_15KM);
  }

  const peakFee = isPeak ? Math.round(baseDelivery * FOODSTUFF_RATES.PEAK_DELIVERY_SURCHARGE_PCT) : 0;
  const deliveryFee = baseDelivery + peakFee;

  // 3. Service Fee
  const serviceFee = FOODSTUFF_RATES.SERVICE_FEE_FLAT;

  // 4. Extras
  const heavyItemFee = Math.max(0, heavyItemsCount) * FOODSTUFF_RATES.HEAVY_ITEM_UNIT_FEE;
  const lateNightFee = isLateNight ? FOODSTUFF_RATES.LATE_NIGHT_FEE : 0;
  const extraWaitingBlocks = Math.max(0, Math.floor((waitingMinutes - 10) / 10));
  const waitingFee = extraWaitingBlocks * FOODSTUFF_RATES.WAITING_FEE_PER_10MIN;
  const extrasTotal = heavyItemFee + lateNightFee + waitingFee;

  // 5. Total Fees and Guardrails
  const rawFeesTotal = shoppingFee + deliveryFee + serviceFee + extrasTotal;
  const minimumFeeAdjustment = Math.max(0, FOODSTUFF_RATES.MIN_TOTAL_FEES - rawFeesTotal);
  const totalFees = rawFeesTotal + minimumFeeAdjustment;
  const customerTotal = validGoodsCost + totalFees;

  // 6. Rider Payout
  const riderBaseDeliveryPay =
    FOODSTUFF_RATES.RIDER_DELIVERY_BASE + Math.round(validDistance * FOODSTUFF_RATES.RIDER_DELIVERY_PER_KM);
  const riderPeakShare = isPeak ? Math.round(peakFee * 0.5) : 0;
  const riderHeavyShare = Math.max(0, heavyItemsCount) * FOODSTUFF_RATES.HEAVY_ITEM_RIDER_SHARE;
  const riderWaitingShare = waitingFee; // Rider keeps 100% of waiting fees
  const riderDeliveryPay = riderBaseDeliveryPay + riderPeakShare;

  const riderShoppingCut = riderIsShopper ? Math.round(shoppingFee * FOODSTUFF_RATES.RIDER_SHOPPER_CUT_PCT) : 0;

  const riderTotalPay = riderDeliveryPay + riderHeavyShare + riderWaitingShare + riderShoppingCut;

  // 7. GreenPack Net Margin
  const platformDeliveryMargin = deliveryFee - riderDeliveryPay;
  const platformShoppingMargin = shoppingFee - riderShoppingCut + minimumFeeAdjustment;
  const platformServiceFee = serviceFee;
  const platformNetProfit = totalFees - riderTotalPay;

  // 8. Basket Minimum Check
  const isBelowMinimumBasket = validGoodsCost > 0 && validGoodsCost < FOODSTUFF_RATES.MIN_BASKET_AMOUNT;
  const minimumBasketShortfall = isBelowMinimumBasket ? FOODSTUFF_RATES.MIN_BASKET_AMOUNT - validGoodsCost : 0;

  return {
    goodsCost: validGoodsCost,
    shoppingFee,
    shoppingTierLabel,
    deliveryFee,
    serviceFee,
    heavyItemFee,
    peakFee,
    lateNightFee,
    waitingFee,
    extrasTotal,
    rawFeesTotal,
    minimumFeeAdjustment,
    totalFees,
    customerTotal,
    riderDeliveryPay,
    riderHeavyShare,
    riderPeakShare,
    riderWaitingShare,
    riderShoppingCut,
    riderTotalPay,
    platformDeliveryMargin,
    platformShoppingMargin,
    platformServiceFee,
    platformNetProfit,
    isBelowMinimumBasket,
    minimumBasketShortfall,
  };
}
