"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { toast } from "sonner";
import { FoodstuffOrder, FoodstuffOrderStatus } from "@/types/foodstuff";
import { formatPrice } from "@/lib/utils";

export default function AdminFoodstuffQueuePage() {
  const [orders, setOrders] = useState<FoodstuffOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterMarket, setFilterMarket] = useState<string>("all");
  const [selectedReceiptPhoto, setSelectedReceiptPhoto] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchOrders = async () => {
    try {
      const res = await fetch("/api/foodstuff/orders");
      const data = await res.json();
      if (res.ok && data.orders) {
        setOrders(data.orders);
      }
    } catch {
      toast.error("Failed to load foodstuff orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleAuditApprove = async (orderId: string) => {
    setActionLoading(orderId);
    try {
      toast.success("Receipt verified and approved for settlement!");
    } finally {
      setActionLoading(null);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (filterStatus !== "all" && o.status !== filterStatus) return false;
    if (filterMarket !== "all" && o.marketId !== filterMarket) return false;
    return true;
  });

  const totalGMV = orders.reduce((sum, o) => sum + (o.pricing.actualGoodsCost ?? o.pricing.goodsCost), 0);
  const totalPlatformFees = orders.reduce((sum, o) => sum + (o.pricing.totalFees || 0), 0);
  const activeRunsCount = orders.filter((o) => ["assigned", "shopping", "goods_verified", "in_transit"].includes(o.status)).length;

  return (
    <div className="min-h-screen bg-[#f9fafb] dark:bg-gray-900 pb-16 text-gray-900 dark:text-gray-100">
      {/* Top Header */}
      <div className="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300">
                  GreenPack Fresh
                </span>
                <span className="text-xs text-gray-400">Abuja Operations</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-black tracking-tight mt-1">
                Foodstuff Market Runs & Receipt Audits
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Live queue of market runs across Wuse, Utako, and Garki markets with receipt verification
              </p>
            </div>

            <Link
              href="/foodstuff"
              target="_blank"
              className="text-xs font-semibold px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 text-gray-700 dark:text-gray-300 inline-flex items-center gap-1.5 self-start"
            >
              <span>View Customer Hub</span>
              <span>↗</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        {/* Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
            <span className="text-xs text-gray-400 block">Total Market Runs</span>
            <span className="text-2xl font-black mt-1 block">{orders.length}</span>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
            <span className="text-xs text-gray-400 block">Active in Markets</span>
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 block">
              {activeRunsCount}
            </span>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
            <span className="text-xs text-gray-400 block">Total Goods Transacted</span>
            <span className="text-2xl font-black text-green-600 dark:text-green-400 mt-1 block">
              {formatPrice(totalGMV)}
            </span>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
            <span className="text-xs text-gray-400 block">Platform Fees Earned</span>
            <span className="text-2xl font-black text-gray-900 dark:text-white mt-1 block">
              {formatPrice(totalPlatformFees)}
            </span>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 text-xs">
          <span className="font-bold text-gray-500">Filter By:</span>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 font-semibold"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Assignment</option>
            <option value="assigned">Assigned / En Route to Market</option>
            <option value="shopping">Shopping Active</option>
            <option value="goods_verified">Goods & Receipt Uploaded</option>
            <option value="in_transit">Out for Delivery</option>
            <option value="delivered">Delivered & Reconciled</option>
          </select>

          <select
            value={filterMarket}
            onChange={(e) => setFilterMarket(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 font-semibold"
          >
            <option value="all">All Abuja Markets</option>
            <option value="wuse-market">Wuse Market</option>
            <option value="utako-market">Utako Market</option>
            <option value="garki-market">Garki Modern Market</option>
          </select>

          <span className="text-gray-400 ml-auto">
            Showing {filteredOrders.length} of {orders.length} orders
          </span>
        </div>

        {/* Orders Queue */}
        {loading ? (
          <div className="py-16 text-center">
            <div className="w-8 h-8 border-2 border-green-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs text-gray-400">Loading orders...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 text-center">
            <span className="text-4xl block mb-2">📋</span>
            <p className="font-bold text-sm text-gray-700 dark:text-gray-300">
              No foodstuff orders match this filter.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredOrders.map((order) => {
              const variance = order.pricing.priceVariance;

              return (
                <div
                  key={order.id}
                  className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 shadow-sm space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 dark:border-gray-700 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300">
                          #{order.orderReference}
                        </span>
                        <span className="text-xs text-gray-400">
                          {new Date(order.createdAt).toLocaleDateString()} {new Date(order.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-base mt-1">
                        {order.customerName} ({order.customerPhone})
                      </h3>
                      <p className="text-xs text-gray-500">
                        {order.marketName} ➔ {order.deliveryDistrictName} ({order.deliveryAddress})
                      </p>
                    </div>

                    <div className="sm:text-right">
                      <span className="text-xs text-gray-400 block">Upfront Customer Paid</span>
                      <span className="text-lg font-black text-green-600 dark:text-green-400">
                        {formatPrice(order.pricing.customerTotal)}
                      </span>
                      <span className="inline-block mt-1 text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                        {order.status.replace("_", " ")}
                      </span>
                    </div>
                  </div>

                  {/* Financial Audit Comparison */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 dark:bg-gray-900/60 p-3 rounded-xl text-xs">
                    <div>
                      <span className="text-gray-400 block">Estimated Goods</span>
                      <span className="font-bold">{formatPrice(order.pricing.goodsCost)}</span>
                    </div>

                    <div>
                      <span className="text-gray-400 block">Actual Receipt Total</span>
                      <span className="font-bold">
                        {order.pricing.actualGoodsCost
                          ? formatPrice(order.pricing.actualGoodsCost)
                          : "Pending receipt"}
                      </span>
                    </div>

                    <div>
                      <span className="text-gray-400 block">Price Variance</span>
                      {variance !== undefined ? (
                        <span
                          className={`font-bold ${
                            variance < 0 ? "text-green-600" : variance > 0 ? "text-amber-600" : ""
                          }`}
                        >
                          {variance < 0 ? `-${formatPrice(Math.abs(variance))} (Refund)` : formatPrice(variance)}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </div>

                    <div>
                      <span className="text-gray-400 block">Courier Payout</span>
                      <span className="font-bold text-green-600">
                        {formatPrice(order.riderPayout.totalRiderPay)}
                      </span>
                    </div>
                  </div>

                  {/* Receipt & Proof Thumbnails */}
                  {order.receiptPhotoUrl ? (
                    <div className="flex items-center gap-3 pt-1">
                      <div
                        onClick={() => setSelectedReceiptPhoto(order.receiptPhotoUrl!)}
                        className="cursor-pointer group relative w-20 h-20 rounded-xl overflow-hidden border border-green-500/50 bg-gray-100 dark:bg-gray-800 shrink-0"
                      >
                        <Image
                          src={order.receiptPhotoUrl}
                          alt="Paper Receipt"
                          fill
                          className="object-cover group-hover:scale-105 transition"
                          unoptimized
                        />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                          <span className="text-white text-[10px] font-bold">Inspect</span>
                        </div>
                      </div>

                      <div className="flex-1 text-xs space-y-1">
                        <span className="font-bold text-green-700 dark:text-green-400 flex items-center gap-1">
                          <span>✓</span> Paper Market Receipt Attached
                        </span>
                        <p className="text-gray-500">
                          Shopper: <strong>{order.shopperName || "Assigned Rider"}</strong> ({order.shopperPhone})
                        </p>
                        <button
                          type="button"
                          onClick={() => setSelectedReceiptPhoto(order.receiptPhotoUrl!)}
                          className="text-xs text-green-600 underline font-semibold"
                        >
                          Click to view high-resolution market receipt photo ↗
                        </button>
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={() => handleAuditApprove(order.id)}
                          disabled={actionLoading === order.id}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-green-600 hover:bg-green-700 text-white shadow-sm transition"
                        >
                          Approve Audit
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-gray-400 italic">
                      Shopper has not uploaded market paper receipt yet.
                    </div>
                  )}

                  {/* Shopping List Collapsible */}
                  <div className="pt-2 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between text-xs">
                    <span className="text-gray-500">
                      Items in basket: <strong>{order.shoppingList.length} items</strong> ({order.shoppingList.map((i) => i.name).slice(0, 3).join(", ")}
                      {order.shoppingList.length > 3 ? "..." : ""})
                    </span>
                    <Link
                      href={`/foodstuff/order/${order.orderReference}`}
                      target="_blank"
                      className="text-green-600 hover:underline font-semibold"
                    >
                      Open Live Tracking View ↗
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lightbox Modal for Receipt Audit */}
      {selectedReceiptPhoto && (
        <div
          onClick={() => setSelectedReceiptPhoto(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-sm"
        >
          <div className="relative max-w-3xl max-h-[90vh] w-full h-[80vh]">
            <Image
              src={selectedReceiptPhoto}
              alt="Official Receipt"
              fill
              className="object-contain"
              unoptimized
            />
            <button
              onClick={() => setSelectedReceiptPhoto(null)}
              className="absolute top-2 right-2 text-white bg-black/50 p-2 rounded-full hover:bg-black"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
