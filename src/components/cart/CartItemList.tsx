"use client";

import Link from "next/link";
import { useCart } from "@/hooks/useCart";
import CartItem from "./CartItem";
import { btnPrimary } from "@/components/packages/styles";
import { IconBag } from "@/components/packages/icons";

export default function CartItemList() {
  const { items, hydrated } = useCart();

  if (!hydrated) {
    return (
      <div className="space-y-4" aria-busy="true">
        {[0, 1].map((i) => (
          <div key={i} className="h-36 animate-pulse rounded-xl bg-ivory-200/70 dark:bg-forest-900" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-forest/20 px-6 py-16 text-center dark:border-white/15">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-forest/[0.06] text-forest ring-1 ring-gold/40 dark:bg-ivory/[0.06] dark:text-ivory">
          <IconBag className="h-7 w-7" />
        </span>
        <h2 className="mt-5 font-display text-2xl text-forest dark:text-ivory">Your cart is empty</h2>
        <p className="mt-2 max-w-sm text-sm text-ink-muted dark:text-ivory/60">
          Choose a package for the month — or a gift box for someone special.
        </p>
        <Link href="/packages" className={`${btnPrimary} mt-6`}>
          See our packages
        </Link>
      </div>
    );
  }

  // Marketplace lines (only possible with FOODSTUFF_ONLY off) keep their old
  // per-shop grouping; packages are one seller, so they are simply listed.
  const packages = items.filter((i) => i.type === "package");
  const others = items.filter((i) => i.type !== "package");
  const byShop = others.reduce<Record<string, typeof items>>((acc, item) => {
    (acc[item.shopName] ??= []).push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      {packages.length > 0 && (
        <div className="space-y-3">
          {packages.map((item) => (
            <CartItem key={item.id} item={item} />
          ))}
        </div>
      )}
      {Object.entries(byShop).map(([shopName, shopItems]) => (
        <div key={shopName}>
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-700 dark:text-gold">
            {shopName}
          </h3>
          <div className="space-y-3">
            {shopItems.map((item) => (
              <CartItem key={item.id} item={item} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
