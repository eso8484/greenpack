"use client";

import Link from "next/link";
import { useCart } from "@/hooks/useCart";
import { formatNaira } from "@/lib/package-utils";
import { btnPrimary } from "@/components/packages/styles";
import { IconArrowRight, IconLock } from "@/components/packages/icons";

export default function CartSummary() {
  const { items, itemCount, subtotal, hydrated } = useCart();
  if (!hydrated || items.length === 0) return null;

  const hasServices = items.some((item) => item.type === "service");

  return (
    <div className="rounded-xl bg-ivory-50 p-5 shadow-soft ring-1 ring-forest/[0.06] dark:bg-forest-900 dark:ring-white/[0.06] dark:shadow-none sm:p-6">
      <h2 className="font-display text-xl text-forest dark:text-ivory">Order summary</h2>
      <div aria-hidden className="mt-3 h-px w-10 bg-gold" />
      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-ink-muted dark:text-ivory/60">
            Items ({itemCount})
          </dt>
          <dd className="font-medium tabular-nums text-forest dark:text-ivory">{formatNaira(subtotal)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-ink-muted dark:text-ivory/60">Delivery</dt>
          <dd className="text-ink-muted dark:text-ivory/60">At checkout</dd>
        </div>
      </dl>
      <div className="mt-4 flex items-baseline justify-between border-t border-forest/10 pt-4 dark:border-white/10">
        <span className="font-semibold text-forest dark:text-ivory">Subtotal</span>
        <span className="text-xl font-semibold tabular-nums text-forest dark:text-ivory">{formatNaira(subtotal)}</span>
      </div>
      {hasServices && (
        <p className="mt-3 text-xs text-ink-muted dark:text-ivory/50">
          * Service prices may vary. Final price confirmed by provider.
        </p>
      )}
      <Link href="/checkout" className={`${btnPrimary} mt-6 w-full min-h-[52px] text-base`}>
        Checkout
        <IconArrowRight className="h-4 w-4" />
      </Link>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-muted dark:text-ivory/50">
        <IconLock className="h-3.5 w-3.5" />
        Secure payment by card, transfer or USSD
      </p>
    </div>
  );
}
