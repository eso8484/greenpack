import { NextRequest, NextResponse } from "next/server";
import { dbGetFoodstuffOrderById, dbUpdateFoodstuffOrder } from "@/lib/db";
import {
  notifyFoodstuffShopperAssigned,
  notifyFoodstuffShoppingStarted,
  notifyFoodstuffReceiptUploaded,
  notifyFoodstuffRiderApproaching,
  notifyFoodstuffDelivered,
} from "@/lib/termii";
import { requireCourierOrAdmin } from "@/lib/staff-auth";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const order = await dbGetFoodstuffOrderById(id);

    if (!order) {
      return NextResponse.json({ error: "Foodstuff order not found" }, { status: 404 });
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error("Failed to fetch foodstuff order:", error);
    return NextResponse.json({ error: "Failed to fetch order" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    // Status changes text the customer: staff only (couriers and admins).
    const staff = await requireCourierOrAdmin();
    if (!staff.ok) return staff.response;

    const { id } = await params;
    const body = await req.json();
    const existing = await dbGetFoodstuffOrderById(id);

    if (!existing) {
      return NextResponse.json({ error: "Foodstuff order not found" }, { status: 404 });
    }

    const {
      action,
      shopperId,
      shopperName,
      shopperPhone,
      receiptPhotoUrl,
      goodsPhotos,
      actualGoodsCost,
      shoppingList,
      status,
    } = body;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updates: Record<string, any> = {};

    if (action === "assign" || (shopperId && !existing.shopperId)) {
      updates.shopperId = shopperId;
      updates.shopperName = shopperName || "GreenPack Shopper";
      updates.shopperPhone = shopperPhone || "";
      updates.status = "assigned";

      notifyFoodstuffShopperAssigned(
        existing.customerPhone,
        updates.shopperName,
        existing.marketName,
        existing.orderReference
      ).catch((err) => console.error("SMS error:", err));
    } else if (action === "start_shopping") {
      updates.status = "shopping";
      updates.shoppingStartedAt = new Date().toISOString();

      notifyFoodstuffShoppingStarted(
        existing.customerPhone,
        existing.shopperName || "Your shopper",
        existing.marketName
      ).catch((err) => console.error("SMS error:", err));
    } else if (action === "submit_receipt") {
      const verifiedActual = Number(actualGoodsCost) || existing.pricing.goodsCost;
      const variance = verifiedActual - existing.pricing.goodsCost;
      const refundAmount = variance < 0 ? Math.abs(variance) : 0;
      const additionalDue = variance > 0 ? variance : 0;

      updates.receiptPhotoUrl = receiptPhotoUrl || existing.receiptPhotoUrl;
      updates.goodsPhotos = Array.isArray(goodsPhotos) ? goodsPhotos : existing.goodsPhotos;
      updates.shoppingList = Array.isArray(shoppingList) ? shoppingList : existing.shoppingList;
      updates.shoppingCompletedAt = new Date().toISOString();
      updates.status = "goods_verified";

      updates.pricing = {
        ...existing.pricing,
        actualGoodsCost: verifiedActual,
        priceVariance: variance,
        refundAmount,
        additionalAmountDue: additionalDue,
      };

      notifyFoodstuffReceiptUploaded(
        existing.customerPhone,
        existing.orderReference,
        verifiedActual,
        refundAmount
      ).catch((err) => console.error("SMS error:", err));
    } else if (action === "dispatch") {
      updates.status = "in_transit";

      notifyFoodstuffRiderApproaching(
        existing.customerPhone,
        existing.shopperName || "Your courier",
        existing.shopperPhone || ""
      ).catch((err) => console.error("SMS error:", err));
    } else if (action === "deliver") {
      updates.status = "delivered";
      updates.deliveredAt = new Date().toISOString();

      notifyFoodstuffDelivered(
        existing.customerPhone,
        existing.orderReference,
        existing.pricing.refundAmount
      ).catch((err) => console.error("SMS error:", err));
    } else if (status) {
      // Direct status update (e.g. from admin)
      updates.status = status;
    }

    if (shoppingList && !updates.shoppingList) {
      updates.shoppingList = shoppingList;
    }

    const updated = await dbUpdateFoodstuffOrder(existing.id, updates);

    return NextResponse.json({ order: updated });
  } catch (error) {
    console.error("Failed to update foodstuff order:", error);
    return NextResponse.json({ error: "Failed to update order" }, { status: 500 });
  }
}
