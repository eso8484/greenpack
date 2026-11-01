"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { FoodstuffOrder, FoodstuffCustomItem } from "@/types/foodstuff";
import { formatPrice } from "@/lib/utils";

interface CourierMarketRunsProps {
  courierId?: string | null;
  courierName?: string | null;
  courierPhone?: string | null;
}

export function CourierMarketRuns({ courierId, courierName, courierPhone }: CourierMarketRunsProps) {
  const [orders, setOrders] = useState<FoodstuffOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Form state for submitting receipt
  const [activeReceiptFormOrderId, setActiveReceiptFormOrderId] = useState<string | null>(null);
  const [actualCostInput, setActualCostInput] = useState<string>("");
  const [receiptUrlInput, setReceiptUrlInput] = useState<string>("");
  const [produceUrlInput, setProduceUrlInput] = useState<string>("");
  const [expandedChecklistOrderId, setExpandedChecklistOrderId] = useState<string | null>(null);

  const fetchMarketOrders = async () => {
    try {
      const res = await fetch("/api/foodstuff/orders");
      const data = await res.json();
      if (res.ok && data.orders) {
        setOrders(data.orders);
      }
    } catch {
      toast.error("Failed to load market runs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMarketOrders();
    const interval = setInterval(fetchMarketOrders, 20000);
    return () => clearInterval(interval);
  }, []);

  // Split into available vs active vs completed
  const availableRuns = orders.filter((o) => o.status === "pending");
  const activeRuns = orders.filter(
    (o) =>
      ["assigned", "shopping", "goods_verified", "in_transit"].includes(o.status) &&
      (!o.shopperId || o.shopperId === courierId || !courierId)
  );
  const completedRuns = orders.filter((o) => o.status === "delivered");

  const handleAcceptRun = async (order: FoodstuffOrder) => {
    setActionLoading(order.id);
    try {
      const res = await fetch(`/api/foodstuff/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign",
          shopperId: courierId || "courier-self",
          shopperName: courierName || "Courier Shopper",
          shopperPhone: courierPhone || "08000000000",
        }),
      });

      if (!res.ok) throw new Error("Failed to accept market run");
      toast.success(`Market run #${order.orderReference} accepted! Head to ${order.marketName}.`);
      await fetchMarketOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error accepting job");
    } finally {
      setActionLoading(null);
    }
  };

  const handleStartShopping = async (order: FoodstuffOrder) => {
    setActionLoading(order.id);
    try {
      const res = await fetch(`/api/foodstuff/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start_shopping" }),
      });
      if (!res.ok) throw new Error("Failed to start shopping");
      toast.success("Shopping started! Checklist active.");
      await fetchMarketOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error updating status");
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleItemBought = async (order: FoodstuffOrder, itemId: string) => {
    const updatedList = order.shoppingList.map((item) =>
      item.id === itemId ? { ...item, isBought: !item.isBought } : item
    );

    // Optimistic UI update
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, shoppingList: updatedList } : o))
    );

    try {
      await fetch(`/api/foodstuff/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shoppingList: updatedList }),
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmitReceipt = async (order: FoodstuffOrder) => {
    const cost = Number(actualCostInput);
    if (!cost || cost <= 0) {
      toast.error("Please enter the actual total amount spent on the paper receipt.");
      return;
    }
    if (!receiptUrlInput.trim()) {
      toast.error("Please enter or upload the market paper receipt photo.");
      return;
    }

    setActionLoading(order.id);
    try {
      const res = await fetch(`/api/foodstuff/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_receipt",
          actualGoodsCost: cost,
          receiptPhotoUrl: receiptUrlInput.trim(),
          goodsPhotos: produceUrlInput.trim() ? [produceUrlInput.trim()] : [],
        }),
      });

      if (!res.ok) throw new Error("Failed to submit receipt proof");
      toast.success("Receipt verified! You can now start delivery.");
      setActiveReceiptFormOrderId(null);
      setActualCostInput("");
      setReceiptUrlInput("");
      setProduceUrlInput("");
      await fetchMarketOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error submitting proof");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDispatch = async (order: FoodstuffOrder) => {
    setActionLoading(order.id);
    try {
      const res = await fetch(`/api/foodstuff/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "dispatch" }),
      });
      if (!res.ok) throw new Error("Failed to dispatch order");
      toast.success("Dispatched! Customer notified you are on the way.");
      await fetchMarketOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error dispatching");
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmDelivery = async (order: FoodstuffOrder) => {
    setActionLoading(order.id);
    try {
      const res = await fetch(`/api/foodstuff/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deliver" }),
      });
      if (!res.ok) throw new Error("Failed to complete delivery");
      toast.success(`Order #${order.orderReference} completed! Payout added to your balance.`);
      await fetchMarketOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error completing delivery");
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center">
        <div className="w-8 h-8 border-2 border-green-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
        <p className="text-xs text-gray-400">Loading Abuja market runs...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Active Market Runs Section */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
            <span>🛒</span> Active Market Runs ({activeRuns.length})
          </h2>
          <span className="text-xs text-green-600 dark:text-green-400 font-semibold">
            In-Market Checklist & Delivery
          </span>
        </div>

        {activeRuns.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center">
            <span className="text-3xl block mb-2">🥬</span>
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
              No active market runs right now.
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Accept a job from the Available Market Runs section below to start shopping!
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {activeRuns.map((order) => {
              const boughtCount = order.shoppingList.filter((i) => i.isBought).length;
              const totalItems = order.shoppingList.length;
              const isReceiptOpen = activeReceiptFormOrderId === order.id;

              return (
                <div
                  key={order.id}
                  className="bg-white dark:bg-gray-800 rounded-2xl border-2 border-green-500/40 p-5 shadow-sm space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 dark:border-gray-700 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300">
                          {order.orderType === "basket" ? "Curated Basket" : "Custom List"}
                        </span>
                        <span className="text-xs text-gray-400 font-medium">#{order.orderReference}</span>
                      </div>
                      <h3 className="font-extrabold text-base text-gray-900 dark:text-white mt-1">
                        {order.marketName} ➔ {order.deliveryDistrictName}
                      </h3>
                      <p className="text-xs text-gray-500">
                        Deliver to: <span className="text-gray-700 dark:text-gray-300">{order.deliveryAddress}</span>
                      </p>
                    </div>

                    <div className="sm:text-right">
                      <span className="text-xs text-gray-400 block">Your Guaranteed Payout</span>
                      <span className="text-xl font-black text-green-600 dark:text-green-400">
                        {formatPrice(order.riderPayout.totalRiderPay)}
                      </span>
                      <span className="block text-[11px] text-gray-400">
                        Delivery {formatPrice(order.riderPayout.deliveryPay)} + Shopper Cut {formatPrice(order.riderPayout.shoppingCut)}
                      </span>
                    </div>
                  </div>

                  {/* Customer Contact & Delivery Window */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-gray-50 dark:bg-gray-900/60 p-3 rounded-xl text-xs">
                    <div>
                      <span className="text-gray-400 block">Customer</span>
                      <span className="font-bold">{order.customerName}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Contact Phone</span>
                      <a href={`tel:${order.customerPhone}`} className="font-bold text-green-600 underline">
                        {order.customerPhone}
                      </a>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Delivery Window</span>
                      <span className="font-bold">{order.deliveryWindow}</span>
                    </div>
                  </div>

                  {/* In-Market Interactive Checklist */}
                  <div className="border border-gray-100 dark:border-gray-700 rounded-xl p-3 bg-white dark:bg-gray-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                        <span>📝</span> Shopping Checklist ({boughtCount}/{totalItems} items bought)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedChecklistOrderId(
                            expandedChecklistOrderId === order.id ? null : order.id
                          )
                        }
                        className="text-xs text-green-600 font-semibold"
                      >
                        {expandedChecklistOrderId === order.id ? "Collapse ▲" : "View Items ▼"}
                      </button>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden mb-2">
                      <div
                        className="bg-green-500 h-full transition-all duration-300"
                        style={{ width: `${(boughtCount / Math.max(1, totalItems)) * 100}%` }}
                      />
                    </div>

                    {/* Items List */}
                    {(expandedChecklistOrderId === order.id || order.status === "shopping") && (
                      <div className="divide-y divide-gray-100 dark:divide-gray-700 mt-2 text-xs">
                        {order.shoppingList.map((item: FoodstuffCustomItem) => (
                          <div
                            key={item.id}
                            onClick={() => handleToggleItemBought(order, item.id)}
                            className="py-2 flex items-center justify-between cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/40 px-2 rounded-lg transition"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={Boolean(item.isBought)}
                                onChange={() => {}}
                                className="w-4 h-4 rounded text-green-600"
                              />
                              <span
                                className={
                                  item.isBought
                                    ? "line-through text-gray-400"
                                    : "font-semibold text-gray-800 dark:text-gray-200"
                                }
                              >
                                {item.quantity} {item.unit.replace("_", " ")} — {item.name}
                              </span>
                            </div>
                            <span className="text-gray-400">
                              ≈ {formatPrice(item.estimatedPrice || 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Receipt & Produce Verification Form */}
                  {isReceiptOpen ? (
                    <div className="p-4 rounded-xl border border-green-500/50 bg-green-50/50 dark:bg-green-950/20 space-y-3">
                      <div className="flex justify-between items-center">
                        <h4 className="font-bold text-xs uppercase tracking-wider text-green-800 dark:text-green-300">
                          Upload Paper Receipt & Produce Photo
                        </h4>
                        <button
                          onClick={() => setActiveReceiptFormOrderId(null)}
                          className="text-xs text-gray-400 hover:text-gray-600"
                        >
                          Cancel
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                          Actual Total Spent on Goods (₦): *
                        </label>
                        <input
                          type="number"
                          placeholder="e.g. 23800"
                          value={actualCostInput}
                          onChange={(e) => setActualCostInput(e.target.value)}
                          className="w-full text-sm font-bold px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800"
                        />
                        <span className="text-[10px] text-gray-500">
                          Estimated was ₦{order.pricing.goodsCost.toLocaleString()}. Difference will be calculated automatically.
                        </span>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                          Paper Receipt Photo URL: *
                        </label>
                        <input
                          type="url"
                          placeholder="https://... (or photo link)"
                          value={receiptUrlInput}
                          onChange={(e) => setReceiptUrlInput(e.target.value)}
                          className="w-full text-xs px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                          Produce Packed Photo URL (optional):
                        </label>
                        <input
                          type="url"
                          placeholder="https://... (photo of packed bags)"
                          value={produceUrlInput}
                          onChange={(e) => setProduceUrlInput(e.target.value)}
                          className="w-full text-xs px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSubmitReceipt(order)}
                        disabled={actionLoading === order.id}
                        className="w-full py-2.5 rounded-xl font-bold text-xs bg-green-600 hover:bg-green-700 text-white transition disabled:opacity-60"
                      >
                        {actionLoading === order.id ? "Submitting Proof..." : "Verify & Save Proof"}
                      </button>
                    </div>
                  ) : null}

                  {/* Action Buttons Depending on Order State */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {order.status === "assigned" && (
                      <button
                        onClick={() => handleStartShopping(order)}
                        disabled={actionLoading === order.id}
                        className="flex-1 py-2 px-4 rounded-xl font-bold text-xs bg-green-600 hover:bg-green-700 text-white shadow-sm transition"
                      >
                        {actionLoading === order.id ? "Updating..." : "🥬 I've Arrived at Market (Start Shopping)"}
                      </button>
                    )}

                    {order.status === "shopping" && !isReceiptOpen && (
                      <button
                        onClick={() => {
                          setActiveReceiptFormOrderId(order.id);
                          setActualCostInput(String(order.pricing.goodsCost));
                        }}
                        className="flex-1 py-2 px-4 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition flex items-center justify-center gap-1.5"
                      >
                        <span>🧾</span> Upload Receipt Photo & Actual Cost
                      </button>
                    )}

                    {order.status === "goods_verified" && (
                      <button
                        onClick={() => handleDispatch(order)}
                        disabled={actionLoading === order.id}
                        className="flex-1 py-2 px-4 rounded-xl font-bold text-xs bg-purple-600 hover:bg-purple-700 text-white shadow-sm transition"
                      >
                        {actionLoading === order.id ? "Updating..." : "🚚 Start Delivery Route (Notify Customer)"}
                      </button>
                    )}

                    {order.status === "in_transit" && (
                      <button
                        onClick={() => handleConfirmDelivery(order)}
                        disabled={actionLoading === order.id}
                        className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs bg-green-600 hover:bg-green-700 text-white shadow-sm transition"
                      >
                        {actionLoading === order.id ? "Confirming..." : "✅ Confirm Doorstep Handover (Complete Delivery)"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Available Market Runs (Queue for Acceptance) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
            <span>⚡</span> Available Market Runs ({availableRuns.length})
          </h2>
          <span className="text-xs text-gray-400">Abuja Queue</span>
        </div>

        {availableRuns.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center">
            <span className="text-3xl block mb-2">🛵</span>
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
              No new market runs waiting.
            </p>
            <p className="text-xs text-gray-400 mt-1">
              New market orders placed by customers in Abuja will appear here instantly.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {availableRuns.map((order) => (
              <div
                key={order.id}
                className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-green-500/40 transition"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300">
                      {order.orderType === "basket" ? "Ready-Made Basket" : "Custom List"}
                    </span>
                    <span className="text-xs text-gray-400">#{order.orderReference}</span>
                  </div>
                  <h3 className="font-extrabold text-sm text-gray-900 dark:text-white mt-1">
                    Shop at {order.marketName} ➔ Deliver to {order.deliveryDistrictName}
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {order.shoppingList.length} items to pick • Approx {order.distanceKm} km trip
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-3 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <span className="text-[11px] text-gray-400 block">Total Courier Payout</span>
                    <span className="text-base font-extrabold text-green-600 dark:text-green-400">
                      {formatPrice(order.riderPayout.totalRiderPay)}
                    </span>
                  </div>

                  <button
                    onClick={() => handleAcceptRun(order)}
                    disabled={actionLoading === order.id}
                    className="py-2 px-4 rounded-xl font-bold text-xs bg-green-600 hover:bg-green-700 text-white shadow-sm transition disabled:opacity-60"
                  >
                    {actionLoading === order.id ? "Accepting..." : "Accept Market Run"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
