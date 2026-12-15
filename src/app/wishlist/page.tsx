"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useWishlist } from "@/hooks/useWishlist";
import { useStorefrontMode } from "@/components/providers/StorefrontModeProvider";
import type { FoodPackage } from "@/types";
import PackageCard from "@/components/packages/PackageCard";
import { toCardPackage, type CardPackage, type ItemPhotoMap } from "@/lib/package-utils";
import dynamic from "next/dynamic";
import { btnPrimary, eyebrow } from "@/components/packages/styles";
import { IconHeart } from "@/components/packages/icons";

// Lazy: saved shops and products only exist with the marketplace on.
const MarketplaceWishlist = dynamic(() => import("@/components/wishlist/MarketplaceWishlist"));

/**
 * Saved packages (build prompt §13.3: "Wishlist — keep for packages. Hide any
 * saved items from hidden categories").
 *
 * The browser only remembers what was saved; what is shown is re-read from the
 * live catalogue, so a package that has since been hidden simply drops out
 * rather than linking to a page that 404s. In Foodstuff-only mode saved shops
 * and products — all in hidden categories — are not shown at all.
 */
export default function WishlistPage() {
  const { foodstuffOnly } = useStorefrontMode();
  const { items, removeFromWishlist } = useWishlist();
  const savedIds = items.filter((i) => i.type === "package").map((i) => i.id);
  const [live, setLive] = useState<CardPackage[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/packages")
      .then((r) => r.json())
      .then((json: { data?: FoodPackage[]; photos?: ItemPhotoMap }) => {
        if (cancelled) return;
        const photos = json.photos ?? {};
        setLive(Array.isArray(json.data) ? json.data.map((pkg) => toCardPackage(pkg, photos)) : []);
      })
      .catch(() => {
        if (!cancelled) setLive([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saved = live ? live.filter((p) => savedIds.includes(p.id)) : [];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 md:px-6 md:pt-12">
      <p className={eyebrow}>Saved</p>
      <h1 className="mt-3 font-display text-3xl text-forest dark:text-ivory md:text-4xl">Saved packages</h1>

      {live === null ? (
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-xl bg-ivory-200/70 dark:bg-forest-900" />
          ))}
        </div>
      ) : saved.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-xl border border-dashed border-forest/20 px-6 py-16 text-center dark:border-white/15">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-forest/[0.06] text-forest ring-1 ring-gold/40 dark:bg-ivory/[0.06] dark:text-ivory">
            <IconHeart className="h-7 w-7" />
          </span>
          <h2 className="mt-5 font-display text-2xl text-forest dark:text-ivory">Nothing saved yet</h2>
          <p className="mt-2 max-w-sm text-sm text-ink-muted dark:text-ivory/60">
            Tap Save on any package to keep it here for later.
          </p>
          <Link href="/packages" className={`${btnPrimary} mt-6`}>
            See our packages
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          {saved.map((pkg) => (
            <div key={pkg.id} className="flex flex-col gap-2">
              <PackageCard pkg={pkg} />
              <button
                type="button"
                onClick={() => removeFromWishlist(pkg.id, "package")}
                className="self-start px-1 text-sm text-ink-muted underline-offset-4 hover:text-forest hover:underline dark:text-ivory/60 dark:hover:text-ivory"
              >
                Remove from saved
              </button>
            </div>
          ))}
        </div>
      )}

      {!foodstuffOnly && (
        <div className="mt-16">
          <MarketplaceWishlist />
        </div>
      )}
    </div>
  );
}
