export type FoodstuffUnit =
  | "mudu"
  | "paint_bucket"
  | "bag"
  | "tuber"
  | "kg"
  | "basket"
  | "bunch"
  | "bottle"
  | "pieces"
  | "derica";

export interface FoodstuffBasketItem {
  name: string;
  quantity: number;
  unit: FoodstuffUnit;
  unitLabel: string;
  estimatedPrice: number;
  notes?: string;
}

export interface FoodstuffBasket {
  id: string;
  slug: string;
  name: string;
  badge?: string;
  subtitle: string;
  description: string;
  category: "family" | "soup" | "student" | "festive";
  servings: string;
  estimatedGoodsCost: number;
  defaultMarketId: string;
  items: FoodstuffBasketItem[];
  imageUrl: string;
  isPopular?: boolean;
}

export interface FoodstuffCustomItem {
  id: string;
  name: string;
  quantity: number;
  unit: FoodstuffUnit;
  notes?: string;
  estimatedPrice?: number;
  actualPrice?: number;
  isBought?: boolean;
}

export type FoodstuffOrderStatus =
  | "pending" // Order paid upfront, awaiting courier assignment
  | "assigned" // Shopper assigned & heading to market
  | "shopping" // Shopper active in market, checking off items
  | "goods_verified" // Paper receipt & produce photos uploaded
  | "in_transit" // Courier heading to customer estate
  | "delivered" // Handover complete, price reconciled
  | "cancelled";

export interface FoodstuffOrder {
  id: string;
  orderReference: string; // e.g. "GPF-2610-4821"
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  orderType: "basket" | "custom_list" | "standing_order";
  basketId?: string;
  basketName?: string;
  shoppingList: FoodstuffCustomItem[];
  marketId: string;
  marketName: string;
  deliveryDistrictId: string;
  deliveryDistrictName: string;
  deliveryAddress: string;
  deliveryWindow: string; // e.g. "2:00 PM - 4:00 PM"
  distanceKm: number;
  heavyItemsCount: number;
  specialInstructions?: string;

  // Financial Breakdown
  pricing: {
    goodsCost: number;
    shoppingFee: number;
    deliveryFee: number;
    serviceFee: number;
    extrasTotal: number;
    totalFees: number;
    customerTotal: number; // What customer authorized upfront
    actualGoodsCost?: number; // Verified from paper receipt
    priceVariance?: number; // actualGoodsCost - goodsCost
    refundAmount?: number; // If actual < estimated
    additionalAmountDue?: number; // If actual > estimated (under ₦1k)
  };

  // Courier & Shopper Details
  shopperId?: string;
  shopperName?: string;
  shopperPhone?: string;
  riderPayout: {
    deliveryPay: number;
    shoppingCut: number;
    heavyShare: number;
    totalRiderPay: number;
  };

  // Verification Proof Assets
  receiptPhotoUrl?: string;
  goodsPhotos: string[];

  status: FoodstuffOrderStatus;
  createdAt: string;
  updatedAt: string;
  shoppingStartedAt?: string;
  shoppingCompletedAt?: string;
  deliveredAt?: string;
}
