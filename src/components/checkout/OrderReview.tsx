"use client";

import Link from "next/link";
import { useCart } from "@/hooks/useCart";
import { formatNaira } from "@/lib/package-utils";
import { IconGift, IconSpinner } from "@/components/packages/icons";
import CustomisationSummary from "@/components/packages/CustomisationSummary";

interface OrderReviewProps {
  deliveryFee?: number;
  deliveryDistanceKm?: number | null;
  /** Whether anything in the cart is delivered (packages and products are). */
  hasProducts?: boolean;
  isCalculatingDelivery?: boolean;
  deliveryBlocked?: boolean;
}

export default function OrderReview({
  deliveryFee = 0,
  deliveryDistanceKm = null,
  hasProducts = false,
  isCalculatingDelivery = false,
  deliveryBlocked = false,
}: OrderReviewProps) {
  const { items, subtotal } = useCart();
  if (items.length === 0) return null;

  const total = subtotal + (hasProducts ? deliveryFee : 0);

  return (
    <div className="rounded-xl bg-ivory-50 p-5 shadow-soft ring-1 ring-forest/[0.06] dark:bg-forest-900 dark:ring-white/[0.06] dark:shadow-none sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl text-forest dark:text-ivory">Your order</h2>
        <Link
          href="/cart"
          className="text-sm font-medium text-forest underline-offset-4 hover:underline dark:text-ivory"
        >
          Edit
        </Link>
      </div>
      <div aria-hidden className="mt-3 h-px w-10 bg-gold" />

      <ul className="mt-5 space-y-4">
        {items.map((item) => (
          <li key={item.id} className="text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="text-forest dark:text-ivory">
                <span className="font-medium">{item.name}</span>
                {item.optionLabel && (
                  <span className="text-ink-muted dark:text-ivory/60"> · {item.optionLabel}</span>
                )}
                <span className="text-ink-muted dark:text-ivory/60"> × {item.quantity}</span>
              </span>
              <span className="shrink-0 tabular-nums text-forest dark:text-ivory">
                {formatNaira(item.price * item.quantity)}
              </span>
            </div>
            <CustomisationSummary customisation={item.customisation} className="mt-1.5" />
            {item.giftNote && (
              <p className="mt-1.5 flex gap-1.5 text-xs italic text-ink-muted dark:text-ivory/60">
                <IconGift className="mt-px h-3.5 w-3.5 shrink-0 not-italic" />
                &ldquo;{item.giftNote}&rdquo;
              </p>
            )}
          </li>
        ))}
      </ul>

      <dl className="mt-5 space-y-2.5 border-t border-forest/10 pt-4 text-sm dark:border-white/10">
        <div className="flex justify-between">
          <dt className="text-ink-muted dark:text-ivory/60">Subtotal</dt>
          <dd className="tabular-nums text-forest dark:text-ivory">{formatNaira(subtotal)}</dd>
        </div>
        {hasProducts && (
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted dark:text-ivory/60">
              Delivery
              {deliveryDistanceKm != null && !deliveryBlocked && deliveryFee > 0 && (
                <span className="text-xs"> · {deliveryDistanceKm.toFixed(1)} km</span>
              )}
            </dt>
            <dd className="text-right tabular-nums text-forest dark:text-ivory">
              {isCalculatingDelivery ? (
                <span className="inline-flex items-center gap-1.5 text-ink-muted dark:text-ivory/60">
                  <IconSpinner className="h-3.5 w-3.5" /> Working it out
                </span>
              ) : deliveryBlocked ? (
                <span className="text-red-700 dark:text-red-300">Outside our area</span>
              ) : deliveryFee > 0 ? (
                formatNaira(deliveryFee)
              ) : (
                <span className="text-ink-muted dark:text-ivory/60">Pick your address</span>
              )}
            </dd>
          </div>
        )}
      </dl>
      <div className="mt-4 flex items-baseline justify-between border-t border-forest/10 pt-4 dark:border-white/10">
        <span className="font-semibold text-forest dark:text-ivory">Total</span>
        <span className="text-2xl font-semibold tabular-nums text-forest dark:text-ivory">{formatNaira(total)}</span>
      </div>
    </div>
  );
}
