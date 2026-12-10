"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import ContactForm from "@/components/checkout/ContactForm";
import OrderReview from "@/components/checkout/OrderReview";
import type { ResolvedAddress } from "@/components/ui/AddressAutocomplete";
import { useCart } from "@/hooks/useCart";
import { useAuth } from "@/hooks/useAuth";
import type { CartItem, CustomerInfo } from "@/types";
import { formatNaira } from "@/lib/package-utils";
import { btnPrimary, btnSecondary, eyebrow } from "@/components/packages/styles";
import { IconCheckBadge, IconSpinner } from "@/components/packages/icons";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string) {
  return UUID_PATTERN.test(value);
}

interface DeliveryQuote {
  /** A shop id, or "gpd" for Green Pack Delight's own hub. */
  origin: string;
  distanceKm: number;
  fee: number;
  blocked: boolean;
  reason?: string;
}

/**
 * One idempotency key per *distinct* checkout attempt (build prompt §9: "a
 * double tap on pay never creates a duplicate order"). The same cart, address
 * and contact details reuse the key — a double tap, a retry after a dropped
 * connection, or coming back from the payment page all return the order
 * already written. Change anything that matters and a new key is minted, so a
 * corrected address never resurrects the old order.
 */
function idempotencyKeyFor(fingerprint: string): string {
  const storeKey = "greenpack:checkout-keys";
  try {
    const map = JSON.parse(sessionStorage.getItem(storeKey) || "{}") as Record<string, string>;
    if (map[fingerprint]) return map[fingerprint];
    const key = crypto.randomUUID();
    const entries = Object.entries({ ...map, [fingerprint]: key }).slice(-10);
    sessionStorage.setItem(storeKey, JSON.stringify(Object.fromEntries(entries)));
    return key;
  } catch {
    return crypto.randomUUID();
  }
}

function orderLines(items: CartItem[]) {
  return items.map((item) =>
    item.type === "package"
      ? {
          item_type: "package" as const,
          package_id: item.packageId,
          package_option_id: item.optionId,
          quantity: item.quantity,
          gift_note: item.giftNote?.trim() || undefined,
          // Only which items changed to how many units: the server re-prices
          // the box from the database and stores its own snapshot.
          customisation: item.customisation?.changes.length
            ? { items: item.customisation.changes.map((c) => ({ item_id: c.itemId, units: c.to })) }
            : undefined,
          ai_request_id: item.aiRequestId,
        }
      : {
          shop_id: item.shopId,
          item_type: item.type,
          item_id: item.id,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          image: item.image,
          notes: item.notes,
        }
  );
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, clearCart, hydrated } = useCart();
  const { user, profile, isLoading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  // Tracks which payment reference has already been verified so the effect
  // can't re-run verification for the same reference.
  const verifiedReferenceRef = useRef<string | null>(null);

  // Customer coordinates come from the address the customer selects in the
  // ContactForm autocomplete (no device GPS). They drive the delivery fee.
  const [customerLat, setCustomerLat] = useState<number | null>(null);
  const [customerLng, setCustomerLng] = useState<number | null>(null);
  const [addressSelected, setAddressSelected] = useState(false);

  const [quotes, setQuotes] = useState<DeliveryQuote[]>([]);
  const [isCalculatingDelivery, setIsCalculatingDelivery] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);

  const paymentReference = searchParams.get("tx_ref");
  const paymentTransactionId = searchParams.get("transaction_id");
  const paymentStatus = searchParams.get("status");

  const isPackageCart = items.length > 0 && items.every((i) => i.type === "package");

  // Packages and products are delivered; services are not.
  const needsDelivery = useMemo(
    () => items.some((i) => i.type === "product" || i.type === "package"),
    [items]
  );

  // Where the goods leave from: Green Pack Delight's hub for packages, each
  // shop for marketplace products.
  const origins = useMemo(() => {
    if (isPackageCart) return ["gpd"];
    const ids = new Set<string>();
    items.forEach((item) => {
      if (item.type === "product") ids.add(item.shopId);
    });
    return Array.from(ids);
  }, [items, isPackageCart]);

  const handleAddressResolved = (r: ResolvedAddress) => {
    setCustomerLat(r.lat);
    setCustomerLng(r.lng);
    setAddressSelected(true);
  };
  const handleAddressCleared = () => {
    setCustomerLat(null);
    setCustomerLng(null);
    setAddressSelected(false);
    setQuotes([]);
  };

  useEffect(() => {
    if (!needsDelivery) {
      setQuotes([]);
      setDeliveryError(null);
      return;
    }
    if (customerLat == null || customerLng == null) return;
    if (origins.length === 0) {
      setQuotes([]);
      return;
    }

    let cancelled = false;
    const run = async () => {
      setIsCalculatingDelivery(true);
      setDeliveryError(null);
      try {
        const results = await Promise.all(
          origins.map(async (origin) => {
            const response = await fetch("/api/delivery-fee", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...(origin === "gpd" ? {} : { shopId: origin }),
                customerLat,
                customerLng,
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.success || !payload?.data) {
              throw new Error(
                (payload && typeof payload.error === "string" ? payload.error : null) ??
                  "Could not calculate delivery fee"
              );
            }
            return {
              origin,
              distanceKm: Number(payload.data.distanceKm ?? 0),
              fee: Number(payload.data.fee ?? 0),
              blocked: Boolean(payload.data.blocked),
              reason: typeof payload.data.reason === "string" ? payload.data.reason : undefined,
            } as DeliveryQuote;
          })
        );
        if (!cancelled) setQuotes(results);
      } catch (err) {
        if (!cancelled) {
          setQuotes([]);
          setDeliveryError(err instanceof Error ? err.message : "Could not calculate delivery fee");
        }
      } finally {
        if (!cancelled) setIsCalculatingDelivery(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [needsDelivery, customerLat, customerLng, origins]);

  const deliveryFee = useMemo(() => quotes.reduce((sum, q) => sum + (q.blocked ? 0 : q.fee), 0), [quotes]);
  const deliveryDistanceKm = useMemo(
    () => (quotes.length === 0 ? null : Math.max(...quotes.map((q) => q.distanceKm))),
    [quotes]
  );
  const blockedQuote = quotes.find((q) => q.blocked);
  const totalAmount = subtotal + (needsDelivery ? deliveryFee : 0);

  const payDisabledReason: string | null = (() => {
    if (!needsDelivery) return null;
    if (!addressSelected) return "Pick your delivery address from the suggestions to see the delivery fee.";
    if (blockedQuote) return blockedQuote.reason ?? "We deliver within Abuja (FCT) only for now.";
    if (deliveryError) return deliveryError;
    if (isCalculatingDelivery) return "Working out your delivery fee…";
    if (quotes.length === 0 && origins.length > 0) return "Delivery fee not yet calculated.";
    return null;
  })();
  const payDisabled = payDisabledReason !== null;

  // Flutterwave sends people back here with ?status=cancelled when they close
  // the payment page. The order is kept; say so and tidy the URL.
  useEffect(() => {
    if (paymentStatus === "cancelled" && !paymentTransactionId) {
      toast.message("Payment cancelled", {
        description: "Nothing was charged. Your cart is still here when you're ready.",
      });
      router.replace("/checkout");
    }
  }, [paymentStatus, paymentTransactionId, router]);

  useEffect(() => {
    if (!paymentReference || !paymentTransactionId) return;
    // Verify each reference exactly once. Without this guard a changing
    // dependency (or a re-render after clearCart) could re-fire verification
    // in a loop.
    if (verifiedReferenceRef.current === paymentReference) return;
    verifiedReferenceRef.current = paymentReference;

    // NOTE: intentionally no `cancelled` cleanup flag here. Verification is
    // idempotent server-side (a re-verify of an already-paid order just returns
    // success), so we ALWAYS want to apply the outcome. Previously a Strict-Mode
    // (dev) unmount/remount set cancelled=true on the in-flight request, the
    // ref guard blocked the remount from re-fetching, and the resolved result
    // was discarded — leaving the spinner stuck on "Verifying payment…" forever.
    const verifyPayment = async () => {
      setIsVerifyingPayment(true);
      setPaymentError(null);
      try {
        const response = await fetch("/api/payments/flutterwave/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference: paymentReference, transactionId: paymentTransactionId }),
        });
        const payload = await response.json();
        if (!response.ok || !payload.success) {
          const errorMessage =
            typeof payload.error === "string" ? payload.error : "Payment verification failed";
          setPaymentError(errorMessage);
          toast.error(errorMessage);
          // Free the guard so a refresh / retry can attempt verification again.
          verifiedReferenceRef.current = null;
          return;
        }
        setConfirmedOrderId(typeof payload.data?.orderId === "string" ? payload.data.orderId : "confirmed");
        clearCart();
      } catch {
        setPaymentError("We couldn't confirm your payment just yet. Please retry in a moment.");
        verifiedReferenceRef.current = null;
      } finally {
        setIsVerifyingPayment(false);
      }
    };

    verifyPayment();
  }, [clearCart, paymentReference, paymentTransactionId]);

  const handleSubmit = async (info: CustomerInfo) => {
    if (items.length === 0 || isSubmitting) return;
    if (payDisabled) {
      if (payDisabledReason) toast.error(payDisabledReason);
      return;
    }

    const invalid = items.find(
      (item) =>
        (item.type === "package" && (!item.packageId || !item.optionId)) ||
        (item.type !== "package" && (!isUuid(item.shopId) || !isUuid(item.id)))
    );
    if (invalid) {
      toast.error("An item in your cart needs refreshing. Please remove it and add it again.");
      return;
    }

    setIsSubmitting(true);
    const customerInfo = {
      ...info,
      ...(customerLat != null && customerLng != null ? { lat: customerLat, lng: customerLng } : {}),
    };
    const lines = orderLines(items);
    const idempotencyKey = idempotencyKeyFor(JSON.stringify({ lines, customerInfo }));

    try {
      const orderResponse = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          total_amount: totalAmount,
          subtotal,
          delivery_fee: needsDelivery ? deliveryFee : 0,
          delivery_distance_km: needsDelivery ? deliveryDistanceKm : null,
          customer_info: customerInfo,
          needs_delivery: needsDelivery,
          idempotency_key: idempotencyKey,
          items: lines,
        }),
      });

      const orderPayload = await orderResponse.json();
      if (!orderResponse.ok || !orderPayload.success || !orderPayload.data?.id) {
        // Surface the real reason. Validation failures return an object of
        // field errors; flatten it to a readable string instead of hiding it.
        const raw = orderPayload.error;
        let message = "We couldn't place your order. Please try again.";
        if (typeof raw === "string") {
          message = raw;
        } else if (raw && typeof raw === "object") {
          const parts = Object.entries(raw as Record<string, unknown>).map(
            ([field, errs]) => `${field}: ${Array.isArray(errs) ? errs.join(", ") : String(errs)}`
          );
          if (parts.length) message = parts.join(" · ");
        }
        throw new Error(message);
      }

      const paymentResponse = await fetch("/api/payments/flutterwave/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: orderPayload.data.id,
          email: info.email,
          customerName: info.fullName,
          phoneNumber: info.phone,
        }),
      });
      const paymentPayload = await paymentResponse.json();
      if (!paymentResponse.ok || !paymentPayload.success || !paymentPayload.data?.authorization_url) {
        throw new Error(
          typeof paymentPayload.error === "string" ? paymentPayload.error : "We couldn't open the payment page."
        );
      }
      window.location.assign(paymentPayload.data.authorization_url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Checkout failed. Please try again.");
      setIsSubmitting(false);
    }
  };

  // ── States ────────────────────────────────────────────────────────────────
  if (isVerifyingPayment) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
        <IconSpinner className="h-8 w-8 text-forest dark:text-ivory" />
        <h1 className="mt-6 font-display text-3xl text-forest dark:text-ivory">Confirming your payment…</h1>
        <p className="mt-2 text-ink-muted dark:text-ivory/60">This takes a moment. Please keep this page open.</p>
      </div>
    );
  }

  if (paymentError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-3xl text-forest dark:text-ivory">Payment not confirmed yet</h1>
        <p className="mt-3 text-ink-muted dark:text-ivory/60">{paymentError}</p>
        <p className="mt-2 text-sm text-ink-muted dark:text-ivory/60">
          If money left your account, it is safe — the confirmation sometimes arrives a little later.
        </p>
        <button type="button" onClick={() => window.location.reload()} className={`${btnPrimary} mt-8`}>
          Check again
        </button>
      </div>
    );
  }

  if (confirmedOrderId) {
    const ref = confirmedOrderId.replace(/-/g, "").slice(0, 8).toUpperCase();
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center md:py-28">
        <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-forest text-ivory ring-4 ring-gold/30 animate-rise dark:bg-ivory dark:text-forest-950">
          <IconCheckBadge className="h-10 w-10" strokeWidth={1.5} />
        </span>
        <p className={`${eyebrow} mt-8`}>Order {ref}</p>
        <h1 className="mt-3 font-display text-4xl text-forest dark:text-ivory">Thank you — it&apos;s on its way to being packed</h1>
        <p className="mx-auto mt-4 max-w-md leading-relaxed text-ink-muted dark:text-ivory/70">
          Your payment is confirmed and your receipt is on its way to your inbox. We check every item, pack
          your box and dispatch it to you.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/profile" className={btnPrimary}>
            View my order
          </Link>
          <Link href="/packages" className={btnSecondary}>
            Back to packages
          </Link>
        </div>
      </div>
    );
  }

  if (!hydrated || authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="h-10 w-48 animate-pulse rounded-full bg-ivory-200 dark:bg-forest-900" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
          <div className="h-96 animate-pulse rounded-xl bg-ivory-200/70 dark:bg-forest-900" />
          <div className="h-64 animate-pulse rounded-xl bg-ivory-200/70 dark:bg-forest-900" />
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-3xl text-forest dark:text-ivory">Your cart is empty</h1>
        <p className="mt-3 text-ink-muted dark:text-ivory/60">Choose a package and come back here to check out.</p>
        <Link href="/packages" className={`${btnPrimary} mt-8`}>
          See our packages
        </Link>
      </div>
    );
  }

  const metaName = typeof user?.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 md:px-6 md:pt-12">
      <p className={eyebrow}>Checkout</p>
      <h1 className="mt-3 font-display text-3xl text-forest dark:text-ivory md:text-4xl">Almost there</h1>
      <div className="mt-8 flex flex-col gap-8 lg:flex-row">
        <div className="min-w-0 flex-1">
          <ContactForm
            key={user?.id ?? "guest"}
            initial={{
              fullName: profile?.full_name || metaName,
              email: user?.email ?? "",
              phone: profile?.phone ?? "",
            }}
            onSubmit={handleSubmit}
            isSubmitting={isSubmitting}
            disabled={payDisabled}
            disabledReason={payDisabledReason}
            addressRequired={needsDelivery}
            onAddressResolved={handleAddressResolved}
            onAddressCleared={handleAddressCleared}
            submitLabel={
              payDisabled ? "Continue to secure payment" : `Pay ${formatNaira(totalAmount)} securely`
            }
          />
        </div>
        <div className="w-full shrink-0 lg:w-[22rem]">
          <div className="lg:sticky lg:top-28">
            <OrderReview
              deliveryFee={deliveryFee}
              deliveryDistanceKm={deliveryDistanceKm}
              hasProducts={needsDelivery}
              isCalculatingDelivery={isCalculatingDelivery}
              deliveryBlocked={Boolean(blockedQuote)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
