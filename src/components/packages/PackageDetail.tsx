"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { CartItem, CatalogueItem, FoodPackage, PackageItem } from "@/types";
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
  packagePhotos,
  sizeParam,
  type ItemPhoto,
  type ItemPhotoMap,
} from "@/lib/package-utils";
import {
  CUSTOMISE_MAX_UNITS,
  addableItems,
  baseUnitsByItem,
  priceCustomisation,
} from "@/lib/customisation";
import { formatUnits } from "@/lib/units";
import { SELLER_NAME } from "@/lib/storefront-mode";
import { ASSISTANT_DRAFT_KEY, type AssistantDraft } from "@/lib/assistant-draft";
import PackageVisual from "./PackageVisual";
import SizeToggle from "./SizeToggle";
import ItemPicker from "./ItemPicker";
import { ItemThumb, PhotoViewer } from "./ItemPhotos";
import {
  IconArrowRight,
  IconCalendar,
  IconCheckBadge,
  IconGift,
  IconHeart,
  IconMinus,
  IconPencil,
  IconPlus,
  IconSpinner,
  IconTrash,
  IconTruck,
  IconUndo,
} from "./icons";
import { btnPrimary, btnSecondary, eyebrow, inputBase } from "./styles";

// The gift-note writer only ships when the assistant is on.
const GiftNoteHelper = dynamic(() => import("@/components/assistant/GiftNoteHelper"), { ssr: false });

type Stage = "idle" | "adding" | "added";


export default function PackageDetail({
  pkg,
  initialSize,
  catalogue,
  itemPhotos = {},
  customisationEnabled,
  assistantOn = false,
  editLineId,
  fromAssistant = false,
}: {
  pkg: FoodPackage;
  /** `?size=` from the card's toggle — "single", "student". */
  initialSize?: string;
  /** Priced, active items — what can be added, and what a linked line is worth. */
  catalogue: CatalogueItem[];
  /** Photos of the active items, priced or not (migration 029). */
  itemPhotos?: ItemPhotoMap;
  customisationEnabled: boolean;
  /** The shopping assistant is on (gift-note writer). */
  assistantOn?: boolean;
  /** `?edit=` — the cart line being edited ("Edit this box" in the cart). */
  editLineId?: string;
  /** `?draft=1` — a box suggested by "Help me choose". */
  fromAssistant?: boolean;
}) {
  const router = useRouter();
  const { addItem, replaceItem, items: cartItems, hydrated } = useCart();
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

  // ── Customisation ─────────────────────────────────────────────────────────
  /** Units wanted per item, for every item the shopper has touched. */
  const [wanted, setWanted] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState(false);
  const [editingLine, setEditingLine] = useState<string | null>(null);
  const [aiRequestId, setAiRequestId] = useState<string | undefined>(undefined);
  const [announce, setAnnounce] = useState("");
  const insideRef = useRef<HTMLElement>(null);

  const byId = useMemo(() => new Map(catalogue.map((c) => [c.id, c])), [catalogue]);
  const base = useMemo(() => baseUnitsByItem(pkg, option?.id ?? ""), [pkg, option?.id]);
  const addable = useMemo(() => addableItems(catalogue), [catalogue]);

  const request = useMemo(
    () => Object.entries(wanted).map(([itemId, units]) => ({ itemId, units })),
    [wanted]
  );
  // The same arithmetic the server will run; the server's answer is the one charged.
  const preview = useMemo(() => {
    if (!option || request.length === 0) return null;
    const result = priceCustomisation({ pkg, optionId: option.id, catalogue, request, lenient: true });
    return result.ok ? result.customisation : null;
  }, [pkg, option, catalogue, request]);

  const changeable = (line: PackageItem) =>
    Boolean(customisationEnabled && line.catalogueItemId && line.units && byId.has(line.catalogueItemId));
  const canCustomise =
    customisationEnabled &&
    purchasable &&
    (addable.length > 0 || [...base.keys()].some((id) => byId.has(id)));

  const unitsOf = (itemId: string) => wanted[itemId] ?? base.get(itemId) ?? 0;
  const setUnits = (itemId: string, units: number) => {
    const next = Math.max(0, Math.min(CUSTOMISE_MAX_UNITS, units));
    setStage("idle");
    setWanted((w) => {
      const copy = { ...w };
      if (next === (base.get(itemId) ?? 0)) delete copy[itemId];
      else copy[itemId] = next;
      return copy;
    });
  };
  const resetChanges = () => {
    setWanted({});
    setStage("idle");
    setAnnounce("Your box is back to the package as it comes.");
  };

  const groups = useMemo(() => itemGroupsForOption(pkg, option?.id ?? null), [pkg, option?.id]);
  const lineCount = groups.reduce((sum, g) => sum + g.items.length, 0);
  const addedIds = Object.keys(wanted).filter((id) => !base.has(id) && (wanted[id] ?? 0) > 0);
  const saved = isInWishlist(pkg.id, "package");

  // Item photos (migration 029): the picture follows the size shown, and every
  // line gets a photo slot as soon as one item in the list has a photo.
  const pictured = useMemo(() => packagePhotos(pkg, option?.id ?? null, itemPhotos), [pkg, option?.id, itemPhotos]);
  const showThumbs = pictured.photos.length > 0 || addedIds.some((id) => Boolean(itemPhotos[id]));
  const [viewing, setViewing] = useState<ItemPhoto | null>(null);
  const closeViewer = useCallback(() => setViewing(null), []);
  const thumbFor = (itemId: string | null, name: string) =>
    showThumbs ? <ItemThumb photo={itemId ? itemPhotos[itemId] : undefined} name={name} onOpen={setViewing} /> : null;

  // A box suggested by the assistant, handed over through sessionStorage.
  useEffect(() => {
    if (!fromAssistant) return;
    try {
      const raw = sessionStorage.getItem(ASSISTANT_DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as AssistantDraft;
      if (draft.packageId !== pkg.id) return;
      sessionStorage.removeItem(ASSISTANT_DRAFT_KEY);
      if (options.some((o) => o.id === draft.optionId)) setOptionId(draft.optionId);
      setWanted(Object.fromEntries(draft.changes.map((c) => [c.itemId, c.units])));
      setAiRequestId(draft.aiRequestId);
      if (draft.changes.length > 0) setEditing(true);
    } catch {
      /* storage unavailable — the page still works as a plain package */
    }
    // Run once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "Edit this box" from the cart: load that line once the cart is restored.
  const loadedEdit = useRef(false);
  useEffect(() => {
    if (!editLineId || !hydrated || loadedEdit.current) return;
    loadedEdit.current = true;
    const line = cartItems.find((i) => i.id === editLineId);
    if (!line || line.packageId !== pkg.id) return;
    if (line.optionId && options.some((o) => o.id === line.optionId)) setOptionId(line.optionId);
    setWanted(Object.fromEntries((line.customisation?.changes ?? []).map((c) => [c.itemId, c.to])));
    if (line.giftNote) {
      setGiftOpen(true);
      setGiftNote(line.giftNote);
    }
    setAiRequestId(line.aiRequestId);
    setEditingLine(line.id);
    setEditing(true);
    requestAnimationFrame(() => insideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [editLineId, hydrated, cartItems, pkg.id, options]);

  const changeSize = (id: string) => {
    if (id === optionId) return;
    if (Object.keys(wanted).length > 0) toast.message("Your changes were cleared for the new size.");
    setWanted({});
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
          customisation: request.length
            ? { items: request.map((r) => ({ item_id: r.itemId, units: r.units })) }
            : undefined,
          ai_request_id: aiRequestId,
        }),
      });
      const json = (await res.json().catch(() => null)) as
        | { success?: boolean; error?: string; data?: { item: CartItem } }
        | null;
      if (!res.ok || !json?.success || !json.data?.item) {
        throw new Error(json?.error || "We couldn't add this package. Please try again.");
      }
      if (editingLine) {
        replaceItem(editingLine, json.data.item);
        toast.success("Your box is updated");
        router.push("/cart");
        return;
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

  const total = option?.priceNgn ? option.priceNgn + (preview?.surchargeNgn ?? 0) : null;
  const priceLabel = total ? formatNaira(total) : null;
  const changeCount = preview?.changes.length ?? 0;

  // Every priced line shows its price, so the total has to be visibly their sum.
  // `baseItemsNgn` is the box as sold at today's item prices; the package price
  // may differ from it (gift wrap, packing, or a package saving) and that
  // difference is shown as its own line. With the changes priced exactly as the
  // server prices them (`preview`), items + that line is the box — except when
  // more was taken out than added, where the swap rule holds the box at the
  // package price and the gap is shown as unused credit.
  const baseItemsNgn = useMemo(() => {
    let sum = 0;
    for (const [itemId, units] of base) {
      const price = byId.get(itemId)?.priceNgn;
      if (typeof price === "number") sum += units * price;
    }
    return sum;
  }, [base, byId]);
  const itemsNgn = baseItemsNgn + (preview?.addedNgn ?? 0) - (preview?.removedNgn ?? 0);
  const adjustmentNgn = option?.priceNgn ? option.priceNgn - baseItemsNgn : 0;
  const adjustmentLabel = pkg.category === "occasional" ? "Gift wrap, ribbon and card" : "Packing and box";

  const startEditing = () => {
    setEditing(true);
    requestAnimationFrame(() => insideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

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
            <IconSpinner className="h-4 w-4" /> {editingLine ? "Updating…" : "Adding…"}
          </>
        ) : !purchasable ? (
          "Coming soon"
        ) : editingLine ? (
          "Update box in cart"
        ) : (
          "Add to cart"
        )}
      </button>
    );

  /** One line of "What's inside", with controls while editing. */
  const renderLine = (line: PackageItem, seen: Set<string>) => {
    const itemId = line.catalogueItemId;
    const firstOfItem = itemId !== null && !seen.has(itemId);
    const controllable = changeable(line) && firstOfItem;
    if (itemId) seen.add(itemId);
    const item = itemId ? byId.get(itemId) : undefined;
    const from = itemId ? base.get(itemId) ?? 0 : 0;
    const now = itemId && controllable ? unitsOf(itemId) : from;
    const changed = controllable && now !== from;
    const removed = changed && now === 0;
    const qty = changed && item ? (removed ? "Taken out" : formatUnits(now, item.unitLabel)) : line.quantityText;
    // A line is priced when it is counted in units of a priced item — whether or
    // not customising is switched on. A second line of the same item is folded
    // into the first, as the controls are.
    const unitPrice = item && line.units && firstOfItem ? (item.priceNgn as number) : null;

    // Editing: one compact row — name, then its price per unit and what this line
    // comes to (both live), then the control.
    if (editing) {
      return (
        <li key={line.id} className="flex min-h-[52px] items-center gap-3 text-[15px]">
          {thumbFor(itemId, line.itemName)}
          <div className="min-w-0 flex-1">
            <p className={removed ? "text-ink-muted line-through dark:text-ivory/45" : "text-ink-soft dark:text-ivory/85"}>
              {line.itemName}
            </p>
            {unitPrice !== null && item ? (
              <p className="text-[12px] leading-snug tabular-nums text-ink-muted dark:text-ivory/55">
                {formatNaira(unitPrice)} per {perUnit(item.unitLabel)}
                {!removed && (
                  <>
                    {" · "}
                    <span className={`font-semibold ${changed ? "text-gold-700 dark:text-gold" : "text-forest dark:text-ivory"}`}>
                      {formatNaira(now * unitPrice)}
                    </span>
                  </>
                )}
                {changed && (
                  <span className="text-gold-700 dark:text-gold">
                    {" · "}
                    {removed ? "taken out" : "usually"} {line.quantityText} ({formatNaira(from * unitPrice)})
                  </span>
                )}
              </p>
            ) : (
              line.quantityText && (
                <p className="text-[12px] text-ink-muted dark:text-ivory/50">{line.quantityText} · always included</p>
              )
            )}
          </div>
          {controllable && item ? (
            removed ? (
              <button
                type="button"
                onClick={() => setUnits(item.id, from)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-forest ring-1 ring-forest/15 hover:bg-forest/[0.05] dark:text-gold dark:ring-white/15 dark:hover:bg-ivory/5"
              >
                <IconUndo className="h-3.5 w-3.5" /> Put it back
              </button>
            ) : (
              <div className="flex shrink-0 items-center gap-1">
                <Stepper
                  label={item.name}
                  units={now}
                  unitLabel={item.unitLabel}
                  canAdd={item.isAddable}
                  highlight={changed}
                  onChange={(u) => setUnits(item.id, u)}
                />
                <button
                  type="button"
                  onClick={() => {
                    setUnits(item.id, 0);
                    setAnnounce(`${item.name} taken out.`);
                  }}
                  aria-label={`Take ${item.name} out`}
                  className="grid h-9 w-9 place-items-center rounded-full text-ink-muted hover:bg-red-50 hover:text-red-700 dark:text-ivory/50 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              </div>
            )
          ) : null}
        </li>
      );
    }

    const row = (
      <>
        <span className={`min-w-0 ${removed ? "text-ink-muted line-through dark:text-ivory/45" : "text-ink-soft dark:text-ivory/85"}`}>
          {line.itemName}
        </span>
        {(qty || changed) && (
          <>
            <span
              aria-hidden
              className="min-w-[1.5rem] flex-1 translate-y-[-3px] border-b border-dotted border-forest/25 dark:border-ivory/20"
            />
            <span
              className={`shrink-0 text-right font-medium tabular-nums ${
                changed ? "text-gold-700 dark:text-gold" : "text-forest dark:text-ivory"
              }`}
            >
              {qty}
            </span>
          </>
        )}
        {unitPrice !== null && (
          <span
            title={item ? `${formatNaira(unitPrice)} per ${perUnit(item.unitLabel)}` : undefined}
            className={`w-[5.25rem] shrink-0 text-right tabular-nums ${
              removed ? "text-ink-muted dark:text-ivory/45" : "text-ink-soft dark:text-ivory/80"
            }`}
          >
            {removed ? "—" : formatNaira(now * unitPrice)}
          </span>
        )}
      </>
    );
    // With photos, the photo sits beside the line, and the line keeps its own
    // baseline row so the dotted leader still lines up with the text.
    return showThumbs ? (
      <li key={line.id} className="flex items-center gap-3">
        {thumbFor(itemId, line.itemName)}
        <div className="flex min-w-0 flex-1 items-baseline gap-3 text-[15px]">{row}</div>
      </li>
    ) : (
      <li key={line.id} className="flex items-baseline gap-3 text-[15px]">
        {row}
      </li>
    );
  };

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
              <PackageVisual
                pkg={pkg}
                photos={pictured.photos}
                itemCount={pictured.itemCount}
                priority
                sizes="(min-width: 768px) 50vw, 100vw"
              />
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
                  {changeCount > 0
                    ? `Customised · ${changeCount} ${changeCount === 1 ? "change" : "changes"} · `
                    : option?.serves
                      ? `${option.serves} · `
                      : ""}
                  Delivery calculated at checkout
                </p>
              </div>
            </div>

            {canCustomise && (
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  type="button"
                  onClick={startEditing}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-forest/20 px-5 text-sm font-semibold text-forest transition-colors hover:border-forest/40 hover:bg-forest/[0.04] dark:border-ivory/25 dark:text-ivory dark:hover:bg-ivory/5"
                >
                  <IconPencil className="h-4 w-4" />
                  {changeCount > 0 ? "Keep changing what's inside" : "Change what's inside"}
                </button>
                {changeCount > 0 && (
                  <button
                    type="button"
                    onClick={resetChanges}
                    className="min-h-[44px] text-sm font-medium text-ink-muted underline-offset-4 hover:text-forest hover:underline dark:text-ivory/60 dark:hover:text-ivory"
                  >
                    Undo all changes
                  </button>
                )}
              </div>
            )}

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
                  <div className="mt-1.5 flex items-center justify-between gap-3">
                    {assistantOn ? (
                      <GiftNoteHelper
                        packageId={pkg.id}
                        occasion={pkg.occasion}
                        onUse={(note) => setGiftNote(note.slice(0, GIFT_NOTE_MAX))}
                      />
                    ) : (
                      <span />
                    )}
                    <p className="text-right text-xs tabular-nums text-ink-muted dark:text-ivory/50">
                      {giftNote.length}/{GIFT_NOTE_MAX}
                    </p>
                  </div>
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
        <section ref={insideRef} aria-labelledby="inside-heading" className="mt-14 scroll-mt-24 md:mt-20">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-forest/10 pb-4 dark:border-white/10">
            <div>
              <p className={eyebrow}>
                {changeCount > 0 ? "Your box" : multi && option ? `${option.label} size` : "The contents"}
              </p>
              <h2
                id="inside-heading"
                className="mt-2 font-display text-3xl text-forest dark:text-ivory md:text-4xl"
              >
                What&apos;s inside
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-sm text-ink-muted dark:text-ivory/60">
                {lineCount + addedIds.length} {lineCount + addedIds.length === 1 ? "item" : "items"}
                {option?.serves ? ` · ${option.serves}` : ""}
              </p>
              {canCustomise && (
                <button
                  type="button"
                  onClick={() => setEditing((e) => !e)}
                  aria-pressed={editing}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-forest px-4 text-sm font-semibold text-ivory transition-colors hover:bg-forest-700 dark:bg-ivory dark:text-forest-950"
                >
                  {editing ? (
                    "Done"
                  ) : (
                    <>
                      <IconPencil className="h-4 w-4" /> Change
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <p className="sr-only" aria-live="polite">
            {announce}
          </p>

          {editing && (
            <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 rounded-xl bg-ivory-50 p-4 ring-1 ring-forest/[0.08] dark:bg-forest-900 dark:ring-white/[0.08] md:grid-cols-[minmax(0,1fr)_20rem] md:p-5">
              <ItemPicker
                items={addable}
                unitsInBox={unitsOf}
                onPick={(item) => {
                  const next = Math.min(CUSTOMISE_MAX_UNITS, unitsOf(item.id) + 1);
                  setUnits(item.id, next);
                  setAnnounce(`${item.name}: ${formatUnits(next, item.unitLabel)} in your box.`);
                  toast.success(`${item.name} added`, { description: `${formatUnits(next, item.unitLabel)} in your box` });
                }}
              />
              <BoxTotal
                itemsNgn={itemsNgn}
                adjustmentNgn={adjustmentNgn}
                adjustmentLabel={adjustmentLabel}
                packageNgn={option?.priceNgn ?? null}
                totalNgn={total}
              />
              <p className="text-xs leading-relaxed text-ink-muted dark:text-ivory/55 md:col-span-2">
                Every item shows its price, and your total is what&apos;s in the box. Press + and the total goes up by
                that item&apos;s price. What you take out pays for what you add — a box never costs less than its
                package.
              </p>
            </div>
          )}

          {lineCount === 0 && addedIds.length === 0 ? (
            <p className="py-8 text-ink-muted dark:text-ivory/60">
              The contents of this package are being finalised.
            </p>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-x-14 gap-y-10 md:grid-cols-2">
              {(() => {
                const seen = new Set<string>();
                return groups.map((group) => (
                  <div key={group.label}>
                    <h3 className="font-display text-xl text-forest dark:text-ivory">{group.label}</h3>
                    <div aria-hidden className="mt-2 h-px w-10 bg-gold" />
                    <ul className={`mt-4 ${editing ? "space-y-1" : "space-y-3"}`}>
                      {group.items.map((line) => renderLine(line, seen))}
                    </ul>
                  </div>
                ));
              })()}
              {addedIds.length > 0 && (
                <div>
                  <h3 className="font-display text-xl text-forest dark:text-ivory">You added</h3>
                  <div aria-hidden className="mt-2 h-px w-10 bg-gold" />
                  <ul className={`mt-4 ${editing ? "space-y-1" : "space-y-3"}`}>
                    {addedIds.map((id) => {
                      const item = byId.get(id);
                      if (!item) return null;
                      const units = wanted[id] ?? 0;
                      const unitPrice = item.priceNgn as number;
                      return editing ? (
                        <li key={id} className="flex min-h-[52px] items-center gap-3 text-[15px]">
                          {thumbFor(id, item.name)}
                          <div className="min-w-0 flex-1">
                            <p className="text-ink-soft dark:text-ivory/85">{item.name}</p>
                            <p className="text-[12px] leading-snug tabular-nums text-ink-muted dark:text-ivory/55">
                              {formatNaira(unitPrice)} per {perUnit(item.unitLabel)}
                              {" · "}
                              <span className="font-semibold text-gold-700 dark:text-gold">
                                {formatNaira(units * unitPrice)}
                              </span>
                              <span className="text-gold-700 dark:text-gold"> · added</span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Stepper
                              label={item.name}
                              units={units}
                              unitLabel={item.unitLabel}
                              canAdd
                              highlight
                              onChange={(u) => setUnits(id, u)}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setUnits(id, 0);
                                setAnnounce(`${item.name} removed.`);
                              }}
                              aria-label={`Remove ${item.name}`}
                              className="grid h-9 w-9 place-items-center rounded-full text-ink-muted hover:bg-red-50 hover:text-red-700 dark:text-ivory/50 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                            >
                              <IconTrash className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      ) : (
                        <li key={id} className="flex items-center gap-3">
                          {thumbFor(id, item.name)}
                          <div className="flex min-w-0 flex-1 items-baseline gap-3 text-[15px]">
                            <span className="min-w-0 text-ink-soft dark:text-ivory/85">{item.name}</span>
                            <span
                              aria-hidden
                              className="min-w-[1.5rem] flex-1 translate-y-[-3px] border-b border-dotted border-forest/25 dark:border-ivory/20"
                            />
                            <span className="shrink-0 font-medium tabular-nums text-gold-700 dark:text-gold">
                              {formatUnits(units, item.unitLabel)}
                            </span>
                            <span
                              title={`${formatNaira(unitPrice)} per ${perUnit(item.unitLabel)}`}
                              className="w-[5.25rem] shrink-0 text-right tabular-nums text-ink-soft dark:text-ivory/80"
                            >
                              {formatNaira(units * unitPrice)}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
          {/* The sum, under the lines it adds up — live as the box changes. */}
          {total !== null && (lineCount > 0 || addedIds.length > 0) && (
            <div className="mt-10 flex md:justify-end">
              <div className="w-full rounded-xl bg-ivory-50 p-4 ring-1 ring-forest/[0.08] dark:bg-forest-900 dark:ring-white/[0.08] md:w-[24rem]">
                <BoxTotal
                  itemsNgn={itemsNgn}
                  adjustmentNgn={adjustmentNgn}
                  adjustmentLabel={adjustmentLabel}
                  packageNgn={option?.priceNgn ?? null}
                  totalNgn={total}
                />
              </div>
            </div>
          )}
          <p className="mt-10 text-xs leading-relaxed text-ink-muted dark:text-ivory/50">
            {pkg.category === "occasional"
              ? "Every gift box is wrapped with ribbon and comes with a handwritten card."
              : "Built from what one person eats in a day, for 30 days of everyday Nigerian cooking."}
            {editing ? " Items without + and − are always included." : ""}
          </p>
        </section>
      </div>

      {/* Sticky purchase bar — phones only. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-forest/10 bg-ivory/95 px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur-md dark:border-white/10 dark:bg-forest-950/95 md:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-ink-muted dark:text-ivory/60">
              {multi && option ? `${option.label} · ` : ""}
              {changeCount > 0 ? "Customised · " : ""}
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

      {viewing && <PhotoViewer photo={viewing} onClose={closeViewer} />}
    </>
  );
}

/** − units + for one item; + is off when the item can't be added to. */
function Stepper({
  label,
  units,
  unitLabel,
  canAdd,
  highlight = false,
  onChange,
}: {
  label: string;
  units: number;
  unitLabel: string;
  canAdd: boolean;
  /** Changed from the package — tinted so changes stand out down the list. */
  highlight?: boolean;
  onChange: (units: number) => void;
}) {
  const amount = formatUnits(units, unitLabel);
  return (
    <div
      role="group"
      aria-label={`Amount of ${label}`}
      className={`inline-flex items-center rounded-full ring-1 ${
        highlight ? "bg-gold/[0.12] ring-gold/50" : "ring-forest/15 dark:ring-white/15"
      }`}
    >
      <button
        type="button"
        onClick={() => onChange(units - 1)}
        disabled={units <= 0}
        aria-label={`Less ${label}`}
        className="grid h-9 w-9 place-items-center rounded-full text-forest hover:bg-forest/[0.06] disabled:opacity-35 dark:text-ivory dark:hover:bg-white/[0.06]"
      >
        <IconMinus className="h-3.5 w-3.5" />
      </button>
      <span
        title={amount}
        className="w-[5.5rem] truncate px-1 text-center text-xs font-semibold tabular-nums text-forest dark:text-ivory sm:w-[7rem]"
        aria-live="polite"
      >
        {amount}
      </span>
      <button
        type="button"
        onClick={() => onChange(units + 1)}
        disabled={!canAdd || units >= CUSTOMISE_MAX_UNITS}
        aria-label={`More ${label}`}
        className="grid h-9 w-9 place-items-center rounded-full text-forest hover:bg-forest/[0.06] disabled:opacity-35 dark:text-ivory dark:hover:bg-white/[0.06]"
      >
        <IconPlus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** "1 kg" → "kg", so a price reads "₦1,900 per kg"; "500 g", "tin" unchanged. */
function perUnit(unitLabel: string): string {
  return unitLabel.trim().replace(/^1\s+(?=[a-z])/i, "") || "unit";
}

/**
 * The box total as the sum of its parts: the items (each priced on its line),
 * the package's own difference from them (gift wrap, packing, or a saving), and
 * — only when more was taken out than added — the credit the swap rule keeps,
 * because a box never costs less than its package. The rows always add up to
 * the total shown, which is the server's price for the same box.
 */
function BoxTotal({
  itemsNgn,
  adjustmentNgn,
  adjustmentLabel,
  packageNgn,
  totalNgn,
}: {
  itemsNgn: number;
  adjustmentNgn: number;
  adjustmentLabel: string;
  packageNgn: number | null;
  totalNgn: number | null;
}) {
  if (packageNgn === null || totalNgn === null) return null;
  const credit = totalNgn - (itemsNgn + adjustmentNgn);
  const row = "text-ink-muted dark:text-ivory/60";
  const value = "text-right text-forest dark:text-ivory";
  return (
    <dl className="grid min-w-[14rem] grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm tabular-nums" aria-live="polite">
      <dt className={row}>Items</dt>
      <dd className={value}>{formatNaira(itemsNgn)}</dd>
      {adjustmentNgn > 0 && (
        <>
          <dt className={row}>{adjustmentLabel}</dt>
          <dd className={value}>{formatNaira(adjustmentNgn)}</dd>
        </>
      )}
      {adjustmentNgn < 0 && (
        <>
          <dt className={row}>Package saving</dt>
          <dd className={value}>−{formatNaira(-adjustmentNgn)}</dd>
        </>
      )}
      {credit > 0 && (
        <>
          <dt className="text-gold-700 dark:text-gold">Credit not yet used</dt>
          <dd className="text-right text-gold-700 dark:text-gold">{formatNaira(credit)}</dd>
        </>
      )}
      <dt className="border-t border-forest/10 pt-1 font-semibold text-forest dark:border-white/10 dark:text-ivory">
        Your box
      </dt>
      <dd className="border-t border-forest/10 pt-1 text-right font-semibold text-forest dark:border-white/10 dark:text-ivory">
        {formatNaira(totalNgn)}
      </dd>
      {credit > 0 && (
        <dd className="col-span-2 pt-1 text-xs leading-relaxed text-gold-700 dark:text-gold">
          You took out more than you added. A box never costs less than its package ({formatNaira(packageNgn)}), so
          add items worth up to {formatNaira(credit)} at no extra cost.
        </dd>
      )}
    </dl>
  );
}
