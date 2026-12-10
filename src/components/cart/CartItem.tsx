"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/hooks/useCart";
import { formatNaira, GIFT_NOTE_MAX, sizeParam } from "@/lib/package-utils";
import type { CartItem as CartItemType } from "@/types";
import PackageArt from "@/components/packages/PackageArt";
import CustomisationSummary from "@/components/packages/CustomisationSummary";
import { IconGift, IconMinus, IconPlus, IconTrash } from "@/components/packages/icons";
import { inputBase } from "@/components/packages/styles";

const ART_WORD: Record<string, string> = {
  student: "Student",
  family: "Family",
  large_family: "Large Family",
};

/**
 * One cart line. A package line shows its size, its quantity stepper and its
 * gift note — the note is printed on the card in the box and on the packing
 * slip, so it stays editable right up to checkout.
 */
export default function CartItem({ item }: { item: CartItemType }) {
  const { removeItem, updateQuantity, updateNotes, updateGiftNote } = useCart();
  const isPackage = item.type === "package";
  const [noteOpen, setNoteOpen] = useState(Boolean(item.giftNote) || item.packageCategory === "occasional");
  const max = isPackage ? 10 : 99;
  const customised = isPackage && (item.customisation?.changes.length ?? 0) > 0;
  const editHref =
    item.packageSlug && item.optionLabel
      ? `/packages/${item.packageSlug}?size=${sizeParam(item.optionLabel)}&edit=${encodeURIComponent(item.id)}`
      : `/packages/${item.packageSlug ?? ""}`;

  return (
    <div className="flex gap-4 rounded-xl bg-ivory-50 p-4 shadow-soft ring-1 ring-forest/[0.06] dark:bg-forest-900 dark:ring-white/[0.06] dark:shadow-none sm:p-5">
      {/* Picture */}
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-ivory-200 dark:bg-forest-800 sm:h-28 sm:w-28">
        {item.image ? (
          <Image src={item.image} alt="" fill className="object-cover" unoptimized sizes="112px" />
        ) : isPackage && item.packageCategory ? (
          <PackageArt
            kind={item.packageCategory}
            word={ART_WORD[item.packageCategory]}
            className="absolute inset-0 h-full w-full"
            title=""
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-xs text-ink-muted">No image</div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {isPackage && item.packageSlug ? (
              <Link
                href={`/packages/${item.packageSlug}`}
                className="font-display text-lg leading-tight text-forest hover:underline dark:text-ivory"
              >
                {item.name}
              </Link>
            ) : (
              <p className="font-display text-lg leading-tight text-forest dark:text-ivory">{item.name}</p>
            )}
            <p className="mt-1 text-sm text-ink-muted dark:text-ivory/60">
              {isPackage && item.optionLabel ? `${item.optionLabel} · ` : ""}
              {customised ? "Customised · " : ""}
              Sold by {item.shopName}
            </p>
            {customised && (
              <>
                <CustomisationSummary customisation={item.customisation} showPrice className="mt-2" />
                <Link
                  href={editHref}
                  className="mt-1.5 inline-flex min-h-[32px] items-center text-sm font-semibold text-forest underline-offset-4 hover:underline dark:text-gold"
                >
                  Edit this box
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => removeItem(item.id)}
            aria-label={`Remove ${item.name}${item.optionLabel ? ` (${item.optionLabel})` : ""}`}
            className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-red-50 hover:text-red-700 dark:text-ivory/50 dark:hover:bg-red-950/40 dark:hover:text-red-300"
          >
            <IconTrash className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {item.type === "service" ? (
            <input
              type="text"
              placeholder="Add notes…"
              value={item.notes || ""}
              onChange={(e) => updateNotes(item.id, e.target.value)}
              className={`${inputBase} max-w-[14rem]`}
              aria-label={`Notes for ${item.name}`}
            />
          ) : (
            <div
              className="inline-flex items-center rounded-full ring-1 ring-forest/15 dark:ring-white/15"
              role="group"
              aria-label={`Quantity of ${item.name}`}
            >
              <button
                type="button"
                onClick={() => updateQuantity(item.id, item.quantity - 1)}
                disabled={item.quantity <= 1}
                aria-label="One fewer"
                className="grid h-11 w-11 place-items-center rounded-full text-forest transition-colors hover:bg-forest/[0.06] disabled:opacity-35 dark:text-ivory dark:hover:bg-white/[0.06]"
              >
                <IconMinus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center text-sm font-semibold tabular-nums text-forest dark:text-ivory" aria-live="polite">
                {item.quantity}
              </span>
              <button
                type="button"
                onClick={() => updateQuantity(item.id, item.quantity + 1)}
                disabled={item.quantity >= max}
                aria-label="One more"
                className="grid h-11 w-11 place-items-center rounded-full text-forest transition-colors hover:bg-forest/[0.06] disabled:opacity-35 dark:text-ivory dark:hover:bg-white/[0.06]"
              >
                <IconPlus className="h-4 w-4" />
              </button>
            </div>
          )}
          <p className="text-base font-semibold tabular-nums text-forest dark:text-ivory">
            {formatNaira(item.price * item.quantity)}
          </p>
        </div>

        {isPackage && (
          <div className="mt-3">
            {noteOpen ? (
              <div>
                <label
                  htmlFor={`gift-${item.id}`}
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-forest dark:text-ivory"
                >
                  <IconGift className="h-3.5 w-3.5" /> Gift note
                  <span className="font-normal text-ink-muted dark:text-ivory/50">— printed on the card</span>
                </label>
                <textarea
                  id={`gift-${item.id}`}
                  rows={2}
                  maxLength={GIFT_NOTE_MAX}
                  value={item.giftNote ?? ""}
                  onChange={(e) => updateGiftNote(item.id, e.target.value)}
                  placeholder="Write a short message"
                  className={`${inputBase} resize-none py-2.5 leading-relaxed`}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setNoteOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-forest underline-offset-4 hover:underline dark:text-ivory"
              >
                <IconGift className="h-4 w-4" /> Add a gift note
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
