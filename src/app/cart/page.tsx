"use client";

import Link from "next/link";
import CartItemList from "@/components/cart/CartItemList";
import CartSummary from "@/components/cart/CartSummary";
import { eyebrow } from "@/components/packages/styles";

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 md:px-6 md:pt-12">
      <p className={eyebrow}>Your cart</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl text-forest dark:text-ivory md:text-4xl">Ready when you are</h1>
        <Link
          href="/packages"
          className="text-sm font-medium text-forest underline-offset-4 hover:underline dark:text-ivory"
        >
          Continue shopping
        </Link>
      </div>
      <div className="mt-8 flex flex-col gap-8 lg:flex-row">
        <div className="min-w-0 flex-1">
          <CartItemList />
        </div>
        <div className="w-full shrink-0 lg:w-[22rem]">
          <div className="lg:sticky lg:top-28">
            <CartSummary />
          </div>
        </div>
      </div>
    </div>
  );
}
