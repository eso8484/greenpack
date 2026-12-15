"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import type { CartItem } from "@/types";
import type { AssistantPick } from "@/lib/ai/types";
import { useCart } from "@/hooks/useCart";
import { formatNaira, sizeParam } from "@/lib/package-utils";
import PackageVisual from "@/components/packages/PackageVisual";
import CustomisationSummary from "@/components/packages/CustomisationSummary";
import { ASSISTANT_DRAFT_KEY, type AssistantDraft } from "@/lib/assistant-draft";
import { IconArrowRight, IconCheckBadge, IconSpinner } from "@/components/packages/icons";
import { btnPrimary, btnSecondary } from "@/components/packages/styles";

/**
 * One recommended box: picture, name and size, the server's price, why it fits,
 * any changes, and two ways forward — straight into the cart, or open the box
 * on its page to look it over (the changes travel with it).
 */
export default function PickCard({
  pick,
  requestId,
  onDone,
}: {
  pick: AssistantPick;
  requestId: string | null;
  /** Called after the shopper leaves for the package page. */
  onDone?: () => void;
}) {
  const router = useRouter();
  const { addItem } = useCart();
  const [stage, setStage] = useState<"idle" | "adding" | "added">("idle");
  const changes = pick.customisation?.changes ?? [];
  const href = `/packages/${pick.slug}${pick.multiSize ? `?size=${sizeParam(pick.optionLabel)}` : ""}`;

  const addToCart = async () => {
    if (!pick.purchasable || stage === "adding") return;
    setStage("adding");
    try {
      const res = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          package_id: pick.packageId,
          option_id: pick.optionId,
          quantity: pick.boxes,
          customisation: changes.length
            ? { items: changes.map((c) => ({ item_id: c.itemId, units: c.to })) }
            : undefined,
          ai_request_id: requestId ?? undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as { success?: boolean; error?: string; data?: { item: CartItem } } | null;
      if (!res.ok || !json?.success || !json.data?.item) throw new Error(json?.error || "We couldn't add this box.");
      addItem(json.data.item);
      setStage("added");
    } catch (err) {
      setStage("idle");
      toast.error(err instanceof Error ? err.message : "We couldn't add this box.");
    }
  };

  const openBox = () => {
    const draft: AssistantDraft = {
      packageId: pick.packageId,
      optionId: pick.optionId,
      changes: changes.map((c) => ({ itemId: c.itemId, units: c.to })),
      aiRequestId: requestId ?? undefined,
    };
    try {
      sessionStorage.setItem(ASSISTANT_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* the page still opens, without the changes */
    }
    onDone?.();
    router.push(`${href}${href.includes("?") ? "&" : "?"}draft=1`);
  };

  return (
    <article className="overflow-hidden rounded-xl bg-white ring-1 ring-forest/10 dark:bg-forest-900 dark:ring-white/10">
      <div className="flex gap-4 p-4">
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-ivory-200 dark:bg-forest-800">
          <PackageVisual
            pkg={{ name: pick.name, category: pick.category, occasion: null, imageUrl: pick.imageUrl }}
            photos={pick.photos}
            itemCount={pick.itemCount}
            sizes="96px"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-700 dark:text-gold">Our suggestion</p>
          <h3 className="mt-1 font-display text-xl leading-tight text-forest dark:text-ivory">
            {pick.boxes > 1 ? `${pick.boxes} × ` : ""}
            {pick.name}
          </h3>
          <p className="mt-0.5 text-sm text-ink-muted dark:text-ivory/60">
            {pick.multiSize ? `${pick.optionLabel} size` : pick.serves ?? ""}
            {pick.multiSize && pick.serves ? ` · ${pick.serves}` : ""}
          </p>
          <p className="mt-2 text-lg font-semibold tabular-nums text-forest dark:text-ivory">
            {pick.totalNgn ? formatNaira(pick.totalNgn) : <span className="text-sm font-normal italic text-ink-muted">Price coming soon</span>}
          </p>
          {pick.budgetNote && <p className="text-xs text-ink-muted dark:text-ivory/60">{pick.budgetNote}</p>}
        </div>
      </div>

      {(pick.reasons.length > 0 || changes.length > 0 || pick.notApplied.length > 0) && (
        <div className="space-y-3 border-t border-forest/[0.08] px-4 py-3 dark:border-white/[0.08]">
          {pick.reasons.length > 0 && (
            <ul className="space-y-1 text-sm text-ink-soft dark:text-ivory/80">
              {pick.reasons.map((r) => (
                <li key={r} className="flex gap-2">
                  <IconCheckBadge className="mt-0.5 h-4 w-4 shrink-0 text-forest dark:text-gold" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          )}
          {changes.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted dark:text-ivory/55">Changes to the box</p>
              <CustomisationSummary customisation={pick.customisation} showPrice={pick.purchasable} className="mt-1" />
            </div>
          )}
          {pick.notApplied.length > 0 && (
            <p className="text-xs text-ink-muted dark:text-ivory/55">Couldn&apos;t change: {pick.notApplied.join("; ")}.</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-forest/[0.08] p-4 dark:border-white/[0.08]">
        {stage === "added" ? (
          <>
            <Link href="/checkout" className={`${btnPrimary} flex-1`}>
              Checkout <IconArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/cart" className={`${btnSecondary} flex-1`}>
              View cart
            </Link>
          </>
        ) : (
          <>
            {pick.purchasable && (
              <button type="button" onClick={addToCart} disabled={stage === "adding"} className={`${btnPrimary} flex-1`}>
                {stage === "adding" ? (
                  <>
                    <IconSpinner className="h-4 w-4" /> Adding…
                  </>
                ) : (
                  "Add to cart"
                )}
              </button>
            )}
            <button type="button" onClick={openBox} className={`${btnSecondary} flex-1`}>
              {changes.length ? "Look over this box" : "See the package"}
            </button>
          </>
        )}
      </div>
    </article>
  );
}
