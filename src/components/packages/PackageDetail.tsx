"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { CartItem, FoodPackage } from "@/types";
import { useCart } from "@/hooks/useCart";
import { useWishlist } from "@/hooks/useWishlist";
import {
  DEFAULT_BEST_BEFORE_NOTE,
  DEFAULT_DELIVERY_NOTE,
  GIFT_NOTE_MAX,
  formatNaira,
  giftNoteAlwaysShown,
  isPurchasable,
  itemGroupsForOption,
  sizeParam,
} from "@/lib/package-utils";
import { SELLER_NAME } from "@/lib/storefront-mode";
import PackageVisual from "./PackageVisual";
import SizeToggle from "./SizeToggle";
import {
  IconArrowRight,
  IconCalendar,
  IconCheckBadge,
  IconGift,
  IconHeart,
  IconSpinner,
  IconTruck,
} from "./icons";
import { btnPrimary, btnSecondary, eyebrow, inputBase } from "./styles";

type Stage = "idle" | "adding" | "added";

export default function PackageDetail({
  pkg,
  initialSize,
}: {
  pkg: FoodPackage;
  /** `?size=` from the card's toggle — "single", "student". */
  initialSize?: string;
}) {
  const { addItem } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();

  const options = pkg.options;
  const initial =
    options.find((o) => initialSize && sizeParam(o.label) === initialSize) ??
    options.find((o) => o.isDefault) ??
    options[0];

  const [optionId, setOptionId] = useState(initial?.id ?? "");
  const option = options.find((o) => o.id === optionId) ?? initial ?? null;
  const multi = options.length > 1;
  const purchasable = isPurchasable(option);

  const alwaysGift = giftNoteAlwaysShown(pkg);
  const [giftOpen, setGiftOpen] = useState(alwaysGift);
  const [giftNote, setGiftNote] = useState("");
  const [stage, setStage] = useState<Stage>("idle");

  const groups = useMemo(() => itemGroupsForOption(pkg, option?.id ?? null), [pkg, option?.id]);
  const lineCount = groups.reduce((sum, g) => sum + g.items.length, 0);
  const saved = isInWishlist(pkg.id, "package");

  const changeSize = (id: string) => {
    setOptionId(id);
    setStage("idle");
    const next = options.find((o) => o.id === id);
    if (next) {
      // Keep the URL shareable without adding a history entry per tap.
      const url = new URL(window.location.href);
      url.searchParams.set("size", sizeParam(next.label));
      window.history.replaceState(null, "", url);
    }
  };

  const addToCart = async () => {
    if (!option || !purchasable || stage === "adding") return;
    setStage("adding");
    try {
      const res = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          package_id: pkg.id,
          option_id: option.id,
          quantity: 1,
          gift_note: giftOpen && giftNote.trim() ? giftNote.trim() : undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as
        | { success?: boolean; error?: string; data?: { item: CartItem } }
        | null;
      if (!res.ok || !json?.success || !json.data?.item) {
        throw new Error(json?.error || "We couldn't add this package. Please try again.");
      }
      addItem(json.data.item);
      setStage("added");
    } catch (err) {
      setStage("idle");
      toast.error(err instanceof Error ? err.message : "We couldn't add this package.");
    }
  };

  const toggleSave = () => {
    toggleWishlist(pkg.id, "package", {
      id: pkg.id,
      slug: pkg.slug,
      name: pkg.name,
      category: pkg.category,
      occasion: pkg.occasion,
      shortPromise: pkg.shortPromise,
      imageUrl: pkg.imageUrl,
    });
    toast.success(saved ? "Removed from your saved packages" : "Saved for later", {
      description: pkg.name,
    });
  };

  const priceLabel = option?.priceNgn ? formatNaira(option.priceNgn) : null;

  const addButton = (extra = "") =>
    stage === "added" ? (
      <Link href="/checkout" className={`${btnPrimary} ${extra}`}>
        Checkout now
        <IconArrowRight className="h-4 w-4" />
      </Link>
    ) : (
      <button
        type="button"
        onClick={addToCart}
        disabled={!purchasable || stage === "adding"}
        className={`${btnPrimary} ${extra}`}
      >
        {stage === "adding" ? (
          <>
            <IconSpinner className="h-4 w-4" /> Adding…
          </>
        ) : purchasable ? (
          "Add to cart"
        ) : (
          "Coming soon"
        )}
      </button>
    );

  return (
    <>
      <div className="mx-auto max-w-6xl px-4 pb-32 pt-5 md:px-6 md:pb-20 md:pt-10">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-muted dark:text-ivory/60">
          <ol className="flex items-center gap-2">
            <li>
              <Link href="/" className="hover:text-forest dark:hover:text-ivory">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href="/packages" className="hover:text-forest dark:hover:text-ivory">
                Packages
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="truncate text-forest dark:text-ivory">
              {pkg.name}
            </li>
          </ol>
        </nav>

        <div className="mt-5 grid grid-cols-1 gap-8 md:mt-8 md:grid-cols-[1.05fr_1fr] md:gap-12 lg:gap-16">
          {/* Picture */}
          <div className="md:sticky md:top-24 md:self-start">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-ivory-200 ring-1 ring-forest/[0.06] dark:bg-forest-800 dark:bg-[radial-gradient(60%_70%_at_50%_45%,rgba(250,246,236,0.13),transparent_72%)] dark:ring-white/[0.06] md:aspect-[5/4]">
              <PackageVisual pkg={pkg} priority sizes="(min-width: 768px) 50vw, 100vw" />
            </div>
            <div className="mt-4 hidden items-center gap-6 text-sm text-ink-muted dark:text-ivory/60 md:flex">
              <span className="inline-flex items-center gap-2">
                <IconCheckBadge className="h-4 w-4 text-forest dark:text-gold" />
                Checked before packing
              </span>
              <span className="inline-flex items-center gap-2">
                <IconTruck className="h-4 w-4 text-forest dark:text-gold" />
                Delivered across Abuja
              </span>
            </div>
          </div>

          {/* Purchase panel */}
          <div>
            <p className={eyebrow}>Sold by {SELLER_NAME}</p>
            <h1 className="mt-3 font-display text-4xl leading-[1.08] tracking-tight text-forest dark:text-ivory md:text-5xl">
              {pkg.name}
            </h1>
            <p className="mt-3 text-lg leading-relaxed text-ink-soft text-pretty dark:text-ivory/85">
              {pkg.shortPromise}
            </p>
            {pkg.description && (
              <p className="mt-3 leading-relaxed text-ink-muted text-pretty dark:text-ivory/65">
                {pkg.description}
              </p>
            )}

            <div className="my-7 h-px bg-forest/10 dark:bg-white/10" />

            {multi && (
              <div className="mb-6">
                <p className="mb-2.5 text-sm font-semibold text-forest dark:text-ivory">Size</p>
                <SizeToggle
                  options={options}
                  value={option?.id ?? ""}
                  onChange={changeSize}
                  showServes
                  label={`${pkg.name} size`}
                />
              </div>
            )}

            <div className="flex items-end justify-between gap-4">
              <div aria-live="polite">
                {priceLabel ? (
                  <p className="text-3xl font-semibold tabular-nums tracking-tight text-forest dark:text-ivory">
                    {priceLabel}
                  </p>
                ) : (
                  <p className="text-xl italic text-ink-muted dark:text-ivory/60">Price coming soon</p>
                )}
                <p className="mt-1 text-sm text-ink-muted dark:text-ivory/60">
                  {option?.serves ? `${option.serves} · ` : ""}Delivery calculated at checkout
                </p>
              </div>
            </div>

            {/* Gift note: always open on Occasional, a choice elsewhere (§3). */}
            <div className="mt-6 rounded-xl border border-forest/10 bg-ivory-50 p-4 dark:border-white/10 dark:bg-forest-900">
              {alwaysGift ? (
                <p className="flex items-center gap-2 text-sm font-semibold text-forest dark:text-ivory">
                  <IconGift className="h-4 w-4" /> Gift note
                  <span className="font-normal text-ink-muted dark:text-ivory/60">
                    — handwritten on the card in the box
                  </span>
                </p>
              ) : (
                <label className="flex min-h-[28px] cursor-pointer items-center gap-3 text-sm font-semibold text-forest dark:text-ivory">
                  <input
                    type="checkbox"
                    checked={giftOpen}
                    onChange={(e) => setGiftOpen(e.target.checked)}
                    className="h-5 w-5 rounded border-forest/30 text-forest accent-forest focus:ring-gold/40"
                  />
                  <span className="flex items-center gap-2">
                    <IconGift className="h-4 w-4" /> Add a gift note
                    <span className="font-normal text-ink-muted dark:text-ivory/60">(optional)</span>
                  </span>
                </label>
              )}
              {giftOpen && (
                <div className="mt-3">
                  <label htmlFor="gift-note" className="sr-only">
                    Gift note
                  </label>
                  <textarea
                    id="gift-note"
                    value={giftNote}
                    onChange={(e) => setGiftNote(e.target.value.slice(0, GIFT_NOTE_MAX))}
                    rows={3}
                    maxLength={GIFT_NOTE_MAX}
                    placeholder={
                      alwaysGift
                        ? `Write your message — e.g. "Happy birthday, Tolu! With love, Ada."`
                        : "Write a short message for the card"
                    }
                    className={`${inputBase} min-h-[88px] resize-none py-3 leading-relaxed`}
                  />
                  <p className="mt-1.5 text-right text-xs tabular-nums text-ink-muted dark:text-ivory/50">
                    {giftNote.length}/{GIFT_NOTE_MAX}
                  </p>
                </div>
              )}
            </div>

            {/* Actions (desktop; phones use the sticky bar) */}
            <div className="mt-6 hidden gap-3 md:flex">
              {addButton("flex-1 min-h-[52px] text-base")}
              <button
                type="button"
                onClick={toggleSave}
                aria-pressed={saved}
                className={`${btnSecondary} min-h-[52px] px-5`}
              >
                <IconHeart filled={saved} className={`h-5 w-5 ${saved ? "text-gold-600" : ""}`} />
                {saved ? "Saved" : "Save"}
              </button>
            </div>

            {stage === "added" && (
              <div
                role="status"
                className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-forest/[0.06] px-4 py-3 text-sm text-forest animate-fade dark:bg-ivory/[0.06] dark:text-ivory"
              >
                <span className="flex items-center gap-2 font-medium">
                  <IconCheckBadge className="h-5 w-5" /> Added to your cart
                </span>
                <Link href="/cart" className="font-semibold underline-offset-4 hover:underline">
                  View cart
                </Link>
              </div>
            )}

            <ul className="mt-7 space-y-4 text-sm leading-relaxed text-ink-muted dark:text-ivory/70">
              <li className="flex gap-3">
                <IconTruck className="mt-0.5 h-5 w-5 shrink-0 text-forest dark:text-gold" />
                <span>
                  <span className="font-semibold text-forest dark:text-ivory">Delivery. </span>
                  {pkg.deliveryNote || DEFAULT_DELIVERY_NOTE}
                </span>
              </li>
              <li className="flex gap-3">
                <IconCalendar className="mt-0.5 h-5 w-5 shrink-0 text-forest dark:text-gold" />
                <span>
                  <span className="font-semibold text-forest dark:text-ivory">Best before. </span>
                  {pkg.bestBeforeNote || DEFAULT_BEST_BEFORE_NOTE}
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* What's inside (§3) — a plain list, item and quantity, under headings. */}
        <section aria-labelledby="inside-heading" className="mt-14 md:mt-20">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-forest/10 pb-4 dark:border-white/10">
            <div>
              <p className={eyebrow}>{multi && option ? `${option.label} size` : "The contents"}</p>
              <h2
                id="inside-heading"
                className="mt-2 font-display text-3xl text-forest dark:text-ivory md:text-4xl"
              >
                What&apos;s inside
              </h2>
            </div>
            <p className="text-sm text-ink-muted dark:text-ivory/60">
              {lineCount} {lineCount === 1 ? "item" : "items"}
              {option?.serves ? ` · ${option.serves}` : ""}
            </p>
          </div>

          {lineCount === 0 ? (
            <p className="py-8 text-ink-muted dark:text-ivory/60">
              The contents of this package are being finalised.
            </p>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-x-14 gap-y-10 md:grid-cols-2">
              {groups.map((group) => (
                <div key={group.label}>
                  <h3 className="font-display text-xl text-forest dark:text-ivory">{group.label}</h3>
                  <div aria-hidden className="mt-2 h-px w-10 bg-gold" />
                  <ul className="mt-4 space-y-3">
                    {group.items.map((item) => (
                      <li key={item.id} className="flex items-baseline gap-3 text-[15px]">
                        <span className="text-ink-soft dark:text-ivory/85">{item.itemName}</span>
                        {item.quantityText && (
                          <>
                            <span
                              aria-hidden
                              className="min-w-[1.5rem] flex-1 translate-y-[-3px] border-b border-dotted border-forest/25 dark:border-ivory/20"
                            />
                            <span className="shrink-0 font-medium tabular-nums text-forest dark:text-ivory">
                              {item.quantityText}
                            </span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          <p className="mt-10 text-xs leading-relaxed text-ink-muted dark:text-ivory/50">
            {pkg.category === "occasional"
              ? "Every gift box is wrapped with ribbon and comes with a handwritten card."
              : "Built from what one person eats in a day, for 30 days of everyday Nigerian cooking."}
          </p>
        </section>
      </div>

      {/* Sticky purchase bar — phones only. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-forest/10 bg-ivory/95 px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur-md dark:border-white/10 dark:bg-forest-950/95 md:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-ink-muted dark:text-ivory/60">
              {multi && option ? `${option.label} · ` : ""}
              {pkg.name}
            </p>
            {priceLabel ? (
              <p className="text-lg font-semibold tabular-nums text-forest dark:text-ivory">{priceLabel}</p>
            ) : (
              <p className="truncate text-sm italic text-ink-muted dark:text-ivory/60">Pricing soon</p>
            )}
          </div>
          <button
            type="button"
            onClick={toggleSave}
            aria-pressed={saved}
            aria-label={saved ? "Remove from saved" : "Save for later"}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-forest/15 text-forest dark:border-ivory/20 dark:text-ivory"
          >
            <IconHeart filled={saved} className={`h-5 w-5 ${saved ? "text-gold-600" : ""}`} />
          </button>
          {addButton("shrink-0 px-5")}
        </div>
      </div>
    </>
  );
}
