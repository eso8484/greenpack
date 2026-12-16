"use client";

import React, { useState, useMemo } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { FOODSTUFF_BASKETS } from "@/lib/data/foodstuff-baskets";
import {
  ABUJA_DISTRICTS,
  ABUJA_MARKETS,
  calculateFoodstuffPricing,
  getEstimatedDistanceKm,
  findRecommendedMarket,
} from "@/lib/foodstuff-pricing";
import { FoodstuffBasket, FoodstuffCustomItem, FoodstuffUnit } from "@/types/foodstuff";

const POPULAR_STAPLES: { name: string; unit: FoodstuffUnit; estimatedPrice: number }[] = [
  { name: "Fresh Jos Tomatoes", unit: "paint_bucket", estimatedPrice: 5500 },
  { name: "Scotch Bonnet Pepper (Rodo)", unit: "paint_bucket", estimatedPrice: 3800 },
  { name: "Dry Red Onions", unit: "basket", estimatedPrice: 2200 },
  { name: "Fresh Beef (Stew Cuts)", unit: "kg", estimatedPrice: 5600 },
  { name: "Caprice Foreign Rice", unit: "mudu", estimatedPrice: 2200 },
  { name: "White Iron Beans", unit: "mudu", estimatedPrice: 1800 },
  { name: "Pure Palm Oil", unit: "bottle", estimatedPrice: 1500 },
  { name: "Benue Yam Tubers", unit: "tuber", estimatedPrice: 1200 },
  { name: "Ripe Cooking Plantains", unit: "bunch", estimatedPrice: 2500 },
  { name: "Machine Ground Egusi", unit: "mudu", estimatedPrice: 1500 },
  { name: "Red Oron Crayfish", unit: "derica", estimatedPrice: 1300 },
  { name: "Farm Fresh Eggs", unit: "basket", estimatedPrice: 4200 },
];

export default function FoodstuffLandingPage() {
  const router = useRouter();

  // Mode: "baskets" or "custom"
  const [activeTab, setActiveTab] = useState<"baskets" | "custom">("baskets");

  // Selected Basket (if in baskets mode)
  const [selectedBasket, setSelectedBasket] = useState<FoodstuffBasket>(FOODSTUFF_BASKETS[0]);

  // Custom List Items
  const [customItems, setCustomItems] = useState<FoodstuffCustomItem[]>([
    {
      id: "item-1",
      name: "Fresh Jos Round Tomatoes",
      quantity: 1,
      unit: "paint_bucket",
      estimatedPrice: 5500,
      notes: "Firm, deep red",
    },
    {
      id: "item-2",
      name: "Scotch Bonnet Pepper (Rodo) & Tatashe",
      quantity: 1,
      unit: "paint_bucket",
      estimatedPrice: 3800,
      notes: "Fresh, not soft",
    },
    {
      id: "item-3",
      name: "Foreign Parboiled Rice",
      quantity: 4,
      unit: "mudu",
      estimatedPrice: 8800,
      notes: "Stone-free",
    },
  ]);

  // Delivery & Location Settings
  const [districtId, setDistrictId] = useState<string>("wuse-2");
  const [marketId, setMarketId] = useState<string>("wuse-market");
  const [hasHeavyItem, setHasHeavyItem] = useState<boolean>(false);
  const [deliveryWindow, setDeliveryWindow] = useState<string>("2:00 PM - 4:00 PM");

  // Customer Contact Form
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [customerEmail, setCustomerEmail] = useState<string>("");
  const [deliveryAddress, setDeliveryAddress] = useState<string>("");
  const [specialNotes, setSpecialNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Auto-recommend market when district changes
  const handleDistrictChange = (newDistrictId: string) => {
    setDistrictId(newDistrictId);
    const recMarket = findRecommendedMarket(newDistrictId);
    setMarketId(recMarket.id);
  };

  // Compute Goods Cost depending on active mode
  const currentGoodsCost = useMemo(() => {
    if (activeTab === "baskets") {
      return selectedBasket.estimatedGoodsCost;
    }
    return customItems.reduce((sum, item) => sum + (Number(item.estimatedPrice) || 0), 0);
  }, [activeTab, selectedBasket, customItems]);

  // Distance from selected market to selected district
  const distanceKm = useMemo(() => {
    return getEstimatedDistanceKm(districtId, marketId);
  }, [districtId, marketId]);

  // Live Pricing Breakdown
  const pricing = useMemo(() => {
    return calculateFoodstuffPricing({
      goodsCost: currentGoodsCost,
      distanceKm,
      heavyItemsCount: hasHeavyItem || (activeTab === "baskets" && selectedBasket.category === "festive") ? 1 : 0,
      isPeak: false,
      isLateNight: false,
      riderIsShopper: true,
    });
  }, [currentGoodsCost, distanceKm, hasHeavyItem, activeTab, selectedBasket]);

  // Add a new empty custom item
  const handleAddCustomItem = (preset?: { name: string; unit: FoodstuffUnit; estimatedPrice: number }) => {
    const newItem: FoodstuffCustomItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: preset ? preset.name : "",
      quantity: 1,
      unit: preset ? preset.unit : "paint_bucket",
      estimatedPrice: preset ? preset.estimatedPrice : 3000,
      notes: "",
    };
    setCustomItems((prev) => [...prev, newItem]);
  };

  const handleRemoveCustomItem = (id: string) => {
    if (customItems.length <= 1) {
      toast.error("Shopping list must have at least one item");
      return;
    }
    setCustomItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleUpdateCustomItem = (id: string, updates: Partial<FoodstuffCustomItem>) => {
    setCustomItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  // Order Submission Handler
  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!customerName.trim()) {
      toast.error("Please enter your full name.");
      return;
    }
    if (!customerPhone.trim()) {
      toast.error("Please enter your Nigerian phone number.");
      return;
    }
    if (!deliveryAddress.trim()) {
      toast.error("Please enter your street address or estate details.");
      return;
    }

    let finalShoppingList: FoodstuffCustomItem[] = [];

    if (activeTab === "baskets") {
      finalShoppingList = selectedBasket.items.map((item, index) => ({
        id: `basket-item-${index}`,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        estimatedPrice: item.estimatedPrice,
        notes: item.notes,
      }));
    } else {
      finalShoppingList = customItems.filter((i) => i.name.trim().length > 0);
      if (finalShoppingList.length === 0) {
        toast.error("Please add at least one item to your shopping list.");
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        orderType: activeTab === "baskets" ? "basket" : "custom_list",
        basketId: activeTab === "baskets" ? selectedBasket.id : undefined,
        basketName: activeTab === "baskets" ? selectedBasket.name : undefined,
        shoppingList: finalShoppingList,
        districtId,
        marketId,
        deliveryAddress: deliveryAddress.trim(),
        deliveryWindow,
        heavyItemsCount: hasHeavyItem || (activeTab === "baskets" && selectedBasket.category === "festive") ? 1 : 0,
        specialInstructions: specialNotes.trim() || undefined,
      };

      const res = await fetch("/api/foodstuff/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to submit order");
      }

      toast.success("Market order placed successfully!");
      router.push(`/foodstuff/order/${data.order.orderReference}`);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f8f7] dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors">
      {/* Hero Header */}
      <section className="relative overflow-hidden bg-gradient-to-b from-green-900 via-green-800 to-green-900 text-white py-14 px-4 sm:px-6 lg:px-8">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]" />
        <div className="max-w-6xl mx-auto relative z-10 text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-green-700/60 text-green-200 border border-green-500/30 mb-4 backdrop-blur-sm">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            Abuja Market Concierge & Foodstuff Delivery
          </span>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight max-w-4xl mx-auto leading-tight">
            Fresh Foodstuff from Wuse & Utako Markets,{" "}
            <span className="text-green-300">Delivered to Your Doorstep.</span>
          </h1>

          <p className="mt-4 text-base sm:text-lg text-green-100 max-w-2xl mx-auto leading-relaxed">
            Skip the traffic, mud, and heavy bags. We shop fresh items for you at real market prices,
            with an official receipt photo on every single order.
          </p>

          {/* Value Pillars */}
          <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-4xl mx-auto text-left">
            <div className="bg-white/10 backdrop-blur-md p-3 rounded-xl border border-white/10">
              <div className="text-xl">🧾</div>
              <div className="font-bold text-sm text-white mt-1">Receipt Photo</div>
              <div className="text-xs text-green-200">See the paper market slip</div>
            </div>
            <div className="bg-white/10 backdrop-blur-md p-3 rounded-xl border border-white/10">
              <div className="text-xl">⚖️</div>
              <div className="font-bold text-sm text-white mt-1">Zero Food Markup</div>
              <div className="text-xs text-green-200">Pay transparent service fees</div>
            </div>
            <div className="bg-white/10 backdrop-blur-md p-3 rounded-xl border border-white/10">
              <div className="text-xl">🥬</div>
              <div className="font-bold text-sm text-white mt-1">Freshness Guarantee</div>
              <div className="text-xs text-green-200">Picked fresh or we replace it</div>
            </div>
            <div className="bg-white/10 backdrop-blur-md p-3 rounded-xl border border-white/10">
              <div className="text-xl">⚡</div>
              <div className="font-bold text-sm text-white mt-1">Same-Day Delivery</div>
              <div className="text-xs text-green-200">Reliable Abuja estate delivery</div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Order Workflow Area */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Toggle Mode: Curated Baskets vs Custom List */}
        <div className="flex justify-center mb-8">
          <div className="inline-flex p-1 rounded-xl bg-gray-200 dark:bg-gray-800 shadow-inner">
            <button
              type="button"
              onClick={() => setActiveTab("baskets")}
              className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                activeTab === "baskets"
                  ? "bg-green-600 text-white shadow-md"
                  : "text-gray-700 dark:text-gray-300 hover:text-green-600"
              }`}
            >
              🧺 Choose a Ready-Made Basket
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("custom")}
              className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                activeTab === "custom"
                  ? "bg-green-600 text-white shadow-md"
                  : "text-gray-700 dark:text-gray-300 hover:text-green-600"
              }`}
            >
              📝 Create Custom Shopping List
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Item Selection or List Builder (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            {activeTab === "baskets" ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold tracking-tight">Curated Abuja Market Baskets</h2>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    4 options available
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {FOODSTUFF_BASKETS.map((basket) => {
                    const isSelected = selectedBasket.id === basket.id;
                    return (
                      <motion.div
                        key={basket.id}
                        whileHover={{ y: -2 }}
                        onClick={() => setSelectedBasket(basket)}
                        className={`cursor-pointer rounded-2xl border p-4 transition-all relative overflow-hidden bg-white dark:bg-gray-900 ${
                          isSelected
                            ? "border-green-600 ring-2 ring-green-600/30 shadow-md"
                            : "border-gray-200 dark:border-gray-800 hover:border-gray-300"
                        }`}
                      >
                        {basket.badge && (
                          <span className="absolute top-3 right-3 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/60 text-green-800 dark:text-green-300">
                            {basket.badge}
                          </span>
                        )}

                        <div className="h-32 w-full rounded-xl overflow-hidden relative mb-3 bg-gray-100 dark:bg-gray-800">
                          <Image
                            src={basket.imageUrl}
                            alt={basket.name}
                            fill
                            className="object-cover"
                            sizes="(max-width: 768px) 100vw, 350px"
                            unoptimized
                          />
                        </div>

                        <h3 className="font-bold text-base text-gray-900 dark:text-white leading-snug">
                          {basket.name}
                        </h3>
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                          {basket.subtitle}
                        </p>

                        <div className="mt-3 flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
                          <div>
                            <span className="text-xs text-gray-400">Estimated Goods</span>
                            <div className="text-base font-extrabold text-green-700 dark:text-green-400">
                              ₦{basket.estimatedGoodsCost.toLocaleString()}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                              isSelected
                                ? "bg-green-600 text-white"
                                : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                            }`}
                          >
                            {isSelected ? "Selected ✓" : "Select"}
                          </span>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Selected Basket Item Preview */}
                <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 mt-6 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-base flex items-center gap-2">
                      <span>📦</span> Inside {selectedBasket.name}
                    </h3>
                    <span className="text-xs text-gray-500">
                      {selectedBasket.items.length} staples included
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mb-4">
                    {selectedBasket.description}
                  </p>

                  <ul className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                    {selectedBasket.items.map((item, idx) => (
                      <li key={idx} className="py-2.5 flex items-center justify-between">
                        <div className="pr-2">
                          <span className="font-medium text-gray-900 dark:text-gray-200">
                            {item.quantity} {item.unitLabel} — {item.name}
                          </span>
                          {item.notes && (
                            <span className="block text-[11px] text-gray-500 italic">
                              &ldquo;{item.notes}&rdquo;
                            </span>
                          )}
                        </div>
                        <span className="font-semibold text-gray-700 dark:text-gray-300 whitespace-nowrap">
                          ≈ ₦{item.estimatedPrice.toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              /* Custom Shopping List Builder */
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">Your Custom Shopping List</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Specify exact items, quantities, and notes for your personal shopper.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddCustomItem()}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-green-600 text-white hover:bg-green-700 transition"
                  >
                    + Add Item
                  </button>
                </div>

                {/* Quick Add Common Staples */}
                <div className="bg-green-50/60 dark:bg-green-950/20 border border-green-200 dark:border-green-900/40 rounded-xl p-3">
                  <div className="text-[11px] font-bold text-green-900 dark:text-green-300 uppercase tracking-wider mb-2">
                    Quick-add common Abuja market staples:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_STAPLES.map((staple, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAddCustomItem(staple)}
                        className="text-xs px-2.5 py-1 rounded-md bg-white dark:bg-gray-800 border border-green-300 dark:border-green-800 text-gray-800 dark:text-gray-200 hover:bg-green-100 dark:hover:bg-green-900/40 transition"
                      >
                        + {staple.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Item List Rows */}
                <div className="space-y-3">
                  <AnimatePresence>
                    {customItems.map((item, index) => (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-3 shadow-sm space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300 text-xs font-bold flex items-center justify-center shrink-0">
                            {index + 1}
                          </span>
                          <input
                            type="text"
                            placeholder="Item name (e.g. Fresh Tomatoes, Yam Tubers, Cow Leg)"
                            value={item.name}
                            onChange={(e) =>
                              handleUpdateCustomItem(item.id, { name: e.target.value })
                            }
                            className="flex-1 text-sm bg-transparent border-b border-gray-200 dark:border-gray-700 focus:border-green-600 outline-none pb-1"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomItem(item.id)}
                            className="text-gray-400 hover:text-red-500 text-sm px-1.5"
                            title="Remove item"
                          >
                            ✕
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                          <div>
                            <label className="block text-[11px] text-gray-500 mb-0.5">Quantity</label>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateCustomItem(item.id, {
                                  quantity: Math.max(1, parseInt(e.target.value) || 1),
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] text-gray-500 mb-0.5">Unit</label>
                            <select
                              value={item.unit}
                              onChange={(e) =>
                                handleUpdateCustomItem(item.id, {
                                  unit: e.target.value as FoodstuffUnit,
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800"
                            >
                              <option value="paint_bucket">Paint Bucket</option>
                              <option value="mudu">Mudu</option>
                              <option value="kg">kg (Kilos)</option>
                              <option value="tuber">Tuber (Yam)</option>
                              <option value="bag">Bag / Sack</option>
                              <option value="bunch">Bunch (Plantain)</option>
                              <option value="basket">Small Basket</option>
                              <option value="bottle">Bottle / Litre</option>
                              <option value="derica">Derica</option>
                              <option value="pieces">Pieces</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-gray-500 mb-0.5">
                              Est. Price (₦)
                            </label>
                            <input
                              type="number"
                              step="500"
                              min="0"
                              value={item.estimatedPrice || ""}
                              onChange={(e) =>
                                handleUpdateCustomItem(item.id, {
                                  estimatedPrice: Math.max(0, parseInt(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 font-semibold text-green-700 dark:text-green-400"
                            />
                          </div>
                        </div>

                        <div>
                          <input
                            type="text"
                            placeholder="Specific instructions (e.g. 'soft plantains', 'cut meat small')"
                            value={item.notes || ""}
                            onChange={(e) =>
                              handleUpdateCustomItem(item.id, { notes: e.target.value })
                            }
                            className="w-full text-xs px-2 py-1 bg-gray-50/70 dark:bg-gray-800/60 rounded border border-gray-100 dark:border-gray-800 italic"
                          />
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Abuja Location, Live Pricing & Checkout Form (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Delivery District & Market Preferences */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 shadow-sm space-y-4">
              <h3 className="font-bold text-base flex items-center gap-2">
                <span>📍</span> Delivery Location (Abuja)
              </h3>

              <div>
                <label className="block text-xs font-semibold mb-1 text-gray-700 dark:text-gray-300">
                  Select Your Residential or Office Area:
                </label>
                <select
                  value={districtId}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-green-500 outline-none"
                >
                  <optgroup label="Central Districts">
                    {ABUJA_DISTRICTS.filter((d) => d.zone === "Central").map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Residential Estates">
                    {ABUJA_DISTRICTS.filter((d) => d.zone === "Residential").map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Satellite Towns">
                    {ABUJA_DISTRICTS.filter((d) => d.zone === "Satellite").map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-gray-700 dark:text-gray-300">
                  Market to Shop From:
                </label>
                <select
                  value={marketId}
                  onChange={(e) => setMarketId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-green-500 outline-none"
                >
                  {ABUJA_MARKETS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.district})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-500 mt-1">
                  Estimated distance: <strong className="text-gray-700 dark:text-gray-300">{distanceKm} km</strong> to your area.
                </p>
              </div>

              <div className="pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">Includes Heavy Items?</div>
                  <div className="text-[11px] text-gray-500">Bag of rice, 25L oil, tubers of yam</div>
                </div>
                <input
                  type="checkbox"
                  checked={hasHeavyItem}
                  onChange={(e) => setHasHeavyItem(e.target.checked)}
                  className="w-4 h-4 rounded text-green-600 focus:ring-green-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-gray-700 dark:text-gray-300">
                  Preferred Delivery Window:
                </label>
                <select
                  value={deliveryWindow}
                  onChange={(e) => setDeliveryWindow(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800"
                >
                  <option value="11:00 AM - 1:00 PM">Morning: 11:00 AM - 1:00 PM</option>
                  <option value="2:00 PM - 4:00 PM">Afternoon: 2:00 PM - 4:00 PM</option>
                  <option value="5:00 PM - 7:00 PM">Evening: 5:00 PM - 7:00 PM</option>
                </select>
              </div>
            </div>

            {/* Live Pricing Breakdown Card */}
            <div className="bg-white dark:bg-gray-900 border-2 border-green-600/40 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-base text-green-800 dark:text-green-400">
                  Transparent Price Breakdown
                </h3>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-green-100 dark:bg-green-950 text-green-800 dark:text-green-300">
                  Verified Formula
                </span>
              </div>

              <div className="space-y-2 text-xs border-b border-gray-100 dark:border-gray-800 pb-3">
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Estimated Cost of Goods:</span>
                  <span className="font-semibold">₦{pricing.goodsCost.toLocaleString()}</span>
                </div>

                <div className="flex justify-between">
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">Shopping Service Fee:</span>
                    <span className="block text-[10px] text-gray-400">{pricing.shoppingTierLabel}</span>
                  </div>
                  <span className="font-semibold">₦{pricing.shoppingFee.toLocaleString()}</span>
                </div>

                <div className="flex justify-between">
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">Delivery Fee:</span>
                    <span className="block text-[10px] text-gray-400">₦700 base + ₦150/km ({distanceKm} km)</span>
                  </div>
                  <span className="font-semibold">₦{pricing.deliveryFee.toLocaleString()}</span>
                </div>

                <div className="flex justify-between">
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">Packaging & Admin Fee:</span>
                    <span className="block text-[10px] text-gray-400">Sealed bags & handling</span>
                  </div>
                  <span className="font-semibold">₦{pricing.serviceFee.toLocaleString()}</span>
                </div>

                {pricing.heavyItemFee > 0 && (
                  <div className="flex justify-between text-amber-600 dark:text-amber-400">
                    <span>Heavy Item Surcharge:</span>
                    <span className="font-semibold">₦{pricing.heavyItemFee.toLocaleString()}</span>
                  </div>
                )}
              </div>

              <div className="flex items-baseline justify-between pt-1">
                <div>
                  <div className="text-xs font-bold text-gray-900 dark:text-white">
                    Total to Authorize Upfront:
                  </div>
                  <div className="text-[10px] text-gray-500">
                    Difference refunded after receipt verification
                  </div>
                </div>
                <div className="text-xl font-extrabold text-green-700 dark:text-green-400">
                  ₦{pricing.customerTotal.toLocaleString()}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                📸 <strong>Honest pricing promise:</strong> Your shopper will photograph the market
                vendor&apos;s paper receipt. If commodity prices at the market are lower today, the
                difference is credited back to you immediately!
              </div>
            </div>

            {/* Customer Details & Checkout Form */}
            <form
              onSubmit={handlePlaceOrder}
              className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 shadow-sm space-y-3"
            >
              <h3 className="font-bold text-sm">Customer Details & Delivery Address</h3>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Amina Bello"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                  Nigerian Phone Number (for SMS & updates) *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. 0803 123 4567"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                  Email Address (optional)
                </label>
                <input
                  type="email"
                  placeholder="e.g. amina@example.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                  Street Address / Estate & House Number *
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="e.g. House 14, 2nd Avenue, Federal Housing Estate, Gwarinpa"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                  Special Notes for Shopper / Gate Access
                </label>
                <input
                  type="text"
                  placeholder="e.g. 'Call gate security when outside'"
                  value={specialNotes}
                  onChange={(e) => setSpecialNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 px-4 rounded-xl font-bold text-sm bg-green-600 hover:bg-green-700 text-white shadow-lg shadow-green-600/30 transition disabled:opacity-60 flex items-center justify-center gap-2 mt-4"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Connecting with Shopper...
                  </>
                ) : (
                  <>
                    <span>Confirm & Send to Market</span>
                    <span>→</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
