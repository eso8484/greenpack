"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { FoodstuffOrder, FoodstuffOrderStatus } from "@/types/foodstuff";

const STATUS_STEPS: { status: FoodstuffOrderStatus; label: string; desc: string; icon: string }[] = [
  {
    status: "pending",
    label: "Order Confirmed",
    desc: "Order received and queued for Abuja market shopper",
    icon: "📋",
  },
  {
    status: "assigned",
    label: "Shopper Assigned",
    desc: "Your personal shopper is on their way to the market",
    icon: "🛵",
  },
  {
    status: "shopping",
    label: "Shopping in Progress",
    desc: "Shopper is hand-picking fresh items at the market",
    icon: "🥬",
  },
  {
    status: "goods_verified",
    label: "Receipt & Produce Verified",
    desc: "Paper receipt & produce photos uploaded for audit",
    icon: "🧾",
  },
  {
    status: "in_transit",
    label: "Out for Delivery",
    desc: "Courier is en route to your estate / address",
    icon: "🚚",
  },
  {
    status: "delivered",
    label: "Delivered & Reconciled",
    desc: "Order completed and price difference credited",
    icon: "✅",
  },
];

function getStepIndex(status: FoodstuffOrderStatus): number {
  switch (status) {
    case "pending":
      return 0;
    case "assigned":
      return 1;
    case "shopping":
      return 2;
    case "goods_verified":
      return 3;
    case "in_transit":
      return 4;
    case "delivered":
      return 5;
    case "cancelled":
      return -1;
    default:
      return 0;
  }
}

export default function FoodstuffOrderTrackingPage() {
  const params = useParams();
  const orderId = params?.orderId as string;

  const [order, setOrder] = useState<FoodstuffOrder | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  const fetchOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await fetch(`/api/foodstuff/orders/${orderId}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Order not found");
      }
      setOrder(data.order);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load order");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchOrder();
    // Poll every 15 seconds while order is active
    const interval = setInterval(fetchOrder, 15000);
    return () => clearInterval(interval);
  }, [fetchOrder]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f8f7] dark:bg-gray-950 p-4">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-3 border-green-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-gray-600 dark:text-gray-400 font-medium">
            Loading your market order...
          </p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f8f7] dark:bg-gray-950 p-4">
        <div className="max-w-md w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center space-y-4">
          <span className="text-4xl">🔍</span>
          <h2 className="text-lg font-bold">Order Not Found</h2>
          <p className="text-xs text-gray-500">
            We couldn&apos;t find an order with reference: <code className="text-green-600 font-bold">{orderId}</code>
          </p>
          <Link
            href="/foodstuff"
            className="inline-block px-4 py-2 rounded-xl bg-green-600 text-white text-xs font-bold"
          >
            Back to Foodstuff Hub
          </Link>
        </div>
      </div>
    );
  }

  const currentStep = getStepIndex(order.status);
  const isCancelled = order.status === "cancelled";

  return (
    <div className="min-h-screen bg-[#f6f8f7] dark:bg-gray-950 text-gray-900 dark:text-gray-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Header Card */}
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300">
                GreenPack Fresh Market Run
              </span>
              <span className="text-xs text-gray-400">
                {new Date(order.createdAt).toLocaleDateString("en-NG", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold mt-1">
              Order #{order.orderReference}
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Shopping at <strong className="text-gray-700 dark:text-gray-300">{order.marketName}</strong> for delivery to <strong className="text-gray-700 dark:text-gray-300">{order.deliveryDistrictName}</strong>
            </p>
          </div>

          <div className="sm:text-right">
            <span className="text-xs text-gray-400 block">Upfront Paid</span>
            <div className="text-xl font-extrabold text-green-700 dark:text-green-400">
              ₦{order.pricing.customerTotal.toLocaleString()}
            </div>
            <span className="inline-block mt-1 text-xs px-2.5 py-0.5 rounded-md font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 uppercase tracking-wider">
              {order.status.replace("_", " ")}
            </span>
          </div>
        </div>

        {/* Real-Time Progress Stepper */}
        {!isCancelled && (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500 mb-6">
              Live Market & Delivery Progress
            </h2>

            <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-200 dark:before:bg-gray-800">
              {STATUS_STEPS.map((step, idx) => {
                const isPassed = currentStep > idx;
                const isCurrent = currentStep === idx;

                return (
                  <div key={step.status} className="relative flex items-start gap-4">
                    <span
                      className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border-2 transition-all ${
                        isPassed
                          ? "bg-green-600 border-green-600 text-white"
                          : isCurrent
                          ? "bg-white dark:bg-gray-900 border-green-600 text-green-600 ring-4 ring-green-500/20"
                          : "bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-400"
                      }`}
                    >
                      {isPassed ? "✓" : idx + 1}
                    </span>

                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm">{step.icon}</span>
                        <h3
                          className={`text-sm font-bold ${
                            isCurrent
                              ? "text-green-700 dark:text-green-400"
                              : isPassed
                              ? "text-gray-900 dark:text-gray-100"
                              : "text-gray-400"
                          }`}
                        >
                          {step.label}
                        </h3>
                        {isCurrent && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300 animate-pulse">
                            In Progress
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Transparency Vault: Paper Receipt & Produce Photos */}
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <span>🧾</span> Market Proof & Receipt Verification
            </h2>
            <span className="text-xs text-gray-400">Honest Pricing Audit</span>
          </div>

          {order.receiptPhotoUrl ? (
            <div className="space-y-4">
              {/* Price Variance Banner */}
              {order.pricing.actualGoodsCost !== undefined && (
                <div
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    (order.pricing.priceVariance ?? 0) < 0
                      ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-900/40 text-green-900 dark:text-green-300"
                      : "bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/40 text-blue-900 dark:text-blue-300"
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wide">
                      Price Reconciliation Result:
                    </span>
                    <div className="text-sm font-medium mt-0.5">
                      Estimated goods: <strong>₦{order.pricing.goodsCost.toLocaleString()}</strong> — Actual receipt: <strong>₦{order.pricing.actualGoodsCost.toLocaleString()}</strong>
                    </div>
                  </div>
                  {(order.pricing.priceVariance ?? 0) < 0 && (
                    <div className="text-sm font-bold bg-green-600 text-white px-3 py-1.5 rounded-lg text-center">
                      Refund Due: ₦{Math.abs(order.pricing.priceVariance!).toLocaleString()}
                    </div>
                  )}
                </div>
              )}

              {/* Photo Previews */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {/* Official Receipt Card */}
                <div
                  onClick={() => setSelectedPhoto(order.receiptPhotoUrl!)}
                  className="cursor-pointer group relative aspect-square rounded-xl overflow-hidden border border-green-500/40 bg-gray-100 dark:bg-gray-800"
                >
                  <Image
                    src={order.receiptPhotoUrl}
                    alt="Official Market Receipt"
                    fill
                    className="object-cover group-hover:scale-105 transition duration-200"
                    unoptimized
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end p-2.5">
                    <span className="text-white text-xs font-bold flex items-center gap-1">
                      <span>🔍</span> Market Receipt
                    </span>
                  </div>
                </div>

                {/* Fresh Produce Photos */}
                {order.goodsPhotos.map((photo, i) => (
                  <div
                    key={i}
                    onClick={() => setSelectedPhoto(photo)}
                    className="cursor-pointer group relative aspect-square rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-100 dark:bg-gray-800"
                  >
                    <Image
                      src={photo}
                      alt={`Fresh produce ${i + 1}`}
                      fill
                      className="object-cover group-hover:scale-105 transition duration-200"
                      unoptimized
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end p-2.5">
                      <span className="text-white text-xs font-medium">Produce Photo #{i + 1}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-8 text-center bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-dashed border-gray-200 dark:border-gray-800">
              <span className="text-3xl block mb-2">📸</span>
              <p className="text-xs font-medium text-gray-700 dark:text-gray-300">
                Receipt and produce photos will appear here once your shopper finishes buying in the market.
              </p>
              <p className="text-[11px] text-gray-400 mt-1">
                You will be able to inspect the exact prices written by the market vendor.
              </p>
            </div>
          )}
        </div>

        {/* Assigned Courier & Shopper Card */}
        {order.shopperName && (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300 flex items-center justify-center text-xl font-bold">
                🛵
              </div>
              <div>
                <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">
                  Assigned Market Shopper
                </span>
                <h3 className="font-bold text-sm text-gray-900 dark:text-white">
                  {order.shopperName}
                </h3>
                {order.shopperPhone && (
                  <p className="text-xs text-gray-500">{order.shopperPhone}</p>
                )}
              </div>
            </div>

            {order.shopperPhone && (
              <a
                href={`tel:${order.shopperPhone}`}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-green-600 text-white hover:bg-green-700 transition"
              >
                Call Shopper
              </a>
            )}
          </div>
        )}

        {/* Itemised Shopping List */}
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-sm space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500">
            Shopping List ({order.shoppingList.length} items)
          </h2>

          <div className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
            {order.shoppingList.map((item, idx) => (
              <div key={idx} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-gray-900 dark:text-gray-100">
                    {item.quantity} {item.unit.replace("_", " ")} — {item.name}
                  </span>
                  {item.notes && (
                    <span className="block text-[11px] text-gray-500 italic">
                      &ldquo;{item.notes}&rdquo;
                    </span>
                  )}
                </div>
                <div className="text-right">
                  {item.isBought && (
                    <span className="text-[10px] font-bold text-green-600 mr-2">Bought ✓</span>
                  )}
                  <span className="font-semibold text-gray-700 dark:text-gray-300">
                    ₦{(item.actualPrice ?? item.estimatedPrice ?? 0).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex justify-between text-xs">
            <span className="text-gray-500">Estimated Goods Total:</span>
            <span className="font-bold">₦{order.pricing.goodsCost.toLocaleString()}</span>
          </div>
        </div>

        {/* Back navigation */}
        <div className="text-center pt-4">
          <Link
            href="/foodstuff"
            className="text-xs text-green-700 dark:text-green-400 font-semibold hover:underline"
          >
            ← Back to Foodstuff Order Hub
          </Link>
        </div>
      </div>

      {/* Lightbox Modal for Full Receipt View */}
      {selectedPhoto && (
        <div
          onClick={() => setSelectedPhoto(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-sm"
        >
          <div className="relative max-w-3xl max-h-[90vh] w-full h-[80vh]">
            <Image
              src={selectedPhoto}
              alt="Expanded view"
              fill
              className="object-contain"
              unoptimized
            />
            <button
              onClick={() => setSelectedPhoto(null)}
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
