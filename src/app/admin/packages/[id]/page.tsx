"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { CatalogueItem, FoodPackage, PackageCategory } from "@/types";
import ImageUpload from "@/components/ui/ImageUpload";
import PackageCard from "@/components/packages/PackageCard";
import { siteUrl } from "@/lib/hosts";
import { unitsFromQuantity } from "@/lib/units";
import { itemPhotoMap, linePhotos } from "@/lib/package-utils";

/**
 * The package editor (build prompt §7): details and photo, the sizes and their
 * naira prices, and "What's inside" as a grid — one row per item, one column
 * per size, a tick and a quantity in each cell. It saves in ONE atomic call
 * (admin_upsert_package), so a failed save can never leave a package half
 * written.
 *
 * Quantities are free text exactly as the owner writes them ("5 kg",
 * "1 crate (30)"). A cell left unticked means that size does not include the
 * item — the brief's "None".
 *
 * A row can also be linked to a priced item from /admin/items, with a unit
 * count per size (25 × "1 kg"). Linked rows are the ones customers can change —
 * more, less, or none — at the item's price. Unlinked rows are always included.
 */

interface EditorOption {
  id: string;
  label: string;
  serves: string;
  price: string;
  isDefault: boolean;
  isActive: boolean;
}

interface Cell {
  included: boolean;
  qty: string;
  /** Units of the linked item this size holds — only used when the row is linked. */
  units: string;
}

interface EditorRow {
  key: string;
  group: string;
  name: string;
  /** The linked catalogue item, or "" for a fixed line. */
  itemId: string;
  cells: Record<string, Cell>;
}

interface Details {
  name: string;
  slug: string;
  category: PackageCategory;
  occasion: string;
  shortPromise: string;
  description: string;
  imageUrl: string;
  deliveryNote: string;
  bestBeforeNote: string;
  sortOrder: string;
  isActive: boolean;
}

const GROUPS = [
  "Grains and staples",
  "Proteins",
  "Cooking essentials",
  "Breakfast and drinks",
  "In the gift box",
  "Presentation",
];

const KINDS: { value: PackageCategory; label: string }[] = [
  { value: "student", label: "Student" },
  { value: "family", label: "Family" },
  { value: "large_family", label: "Large Family" },
  { value: "occasional", label: "Occasional (gift)" },
  { value: "soup", label: "Soup (kept hidden)" },
];

const uid = () => crypto.randomUUID();

const slugify = (v: string) =>
  v
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const input =
  "w-full min-h-[42px] rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/40 dark:border-gray-600 dark:bg-gray-900 dark:text-white";
const label = "mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300";
const section = "rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-800";

function emptyDetails(): Details {
  return {
    name: "",
    slug: "",
    category: "family",
    occasion: "",
    shortPromise: "",
    description: "",
    imageUrl: "",
    deliveryNote: "",
    bestBeforeNote: "",
    sortOrder: "100",
    isActive: true,
  };
}

function fromPackage(pkg: FoodPackage) {
  const options: EditorOption[] = [...pkg.options]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((o) => ({
      id: o.id,
      label: o.label,
      serves: o.serves ?? "",
      price: o.priceNgn ? String(o.priceNgn) : "",
      isDefault: o.isDefault,
      isActive: o.isActive,
    }));
  if (options.length > 0 && !options.some((o) => o.isDefault)) options[0].isDefault = true;

  // One row per (heading, item), in "What's inside" order.
  const rows: EditorRow[] = [];
  const index = new Map<string, EditorRow>();
  for (const item of [...pkg.items].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const key = `${item.groupLabel ?? ""}::${item.itemName}`;
    let row = index.get(key);
    if (!row) {
      row = { key: uid(), group: item.groupLabel ?? "", name: item.itemName, itemId: "", cells: {} };
      index.set(key, row);
      rows.push(row);
    }
    if (!row.itemId && item.catalogueItemId) row.itemId = item.catalogueItemId;
    const targets = item.optionId ? [item.optionId] : options.map((o) => o.id);
    for (const optionId of targets) {
      row.cells[optionId] = { included: true, qty: item.quantityText, units: item.units ? String(item.units) : "" };
    }
  }

  const details: Details = {
    name: pkg.name,
    slug: pkg.slug,
    category: pkg.category,
    occasion: pkg.occasion ?? "",
    shortPromise: pkg.shortPromise,
    description: pkg.description,
    imageUrl: pkg.imageUrl ?? "",
    deliveryNote: pkg.deliveryNote ?? "",
    bestBeforeNote: pkg.bestBeforeNote ?? "",
    sortOrder: String(pkg.sortOrder),
    isActive: pkg.isActive,
  };
  return { details, options, rows };
}

export default function PackageEditorPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = params.id === "new";

  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [details, setDetails] = useState<Details>(emptyDetails);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [options, setOptions] = useState<EditorOption[]>(() =>
    isNew ? [{ id: uid(), label: "Standard", serves: "", price: "", isDefault: true, isActive: true }] : []
  );
  const [rows, setRows] = useState<EditorRow[]>([]);
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (isNew) return;
    let cancelled = false;
    fetch(`/api/admin/packages/${params.id}`, { cache: "no-store" })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (cancelled) return;
        if (!ok || !json.success) throw new Error(json.error || "Failed to load the package");
        const state = fromPackage(json.data as FoodPackage);
        setDetails(state.details);
        setOptions(state.options);
        setRows(state.rows);
      })
      .catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : "Failed to load"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isNew, params.id]);

  // The items a row can be linked to (all of them — hidden ones stay linkable
  // so an existing link never silently disappears from the editor).
  useEffect(() => {
    fetch("/api/admin/items", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => json.success && setCatalogue(json.data as CatalogueItem[]))
      .catch(() => undefined);
  }, []);
  const catalogueById = useMemo(() => new Map(catalogue.map((c) => [c.id, c])), [catalogue]);

  /** Link a row to an item, filling in unit counts that follow from the written quantities. */
  const linkRow = (key: string, itemId: string) => {
    setDirty(true);
    const item = catalogueById.get(itemId);
    setRows((list) =>
      list.map((r) => {
        if (r.key !== key) return r;
        const cells = Object.fromEntries(
          Object.entries(r.cells).map(([optionId, cell]) => {
            if (!item || cell.units) return [optionId, cell];
            const units = unitsFromQuantity(cell.qty, item.unitLabel);
            return [optionId, { ...cell, units: units ? String(units) : "" }];
          })
        );
        return { ...r, itemId, cells };
      })
    );
  };

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const setDetail = <K extends keyof Details>(key: K, value: Details[K]) => {
    setDirty(true);
    setDetails((d) => {
      const next = { ...d, [key]: value };
      if (key === "name" && !slugTouched) next.slug = slugify(String(value));
      return next;
    });
  };

  const updateOption = (id: string, patch: Partial<EditorOption>) => {
    setDirty(true);
    setOptions((list) =>
      list.map((o) =>
        o.id === id ? { ...o, ...patch } : patch.isDefault ? { ...o, isDefault: false } : o
      )
    );
  };

  const addOption = () => {
    setDirty(true);
    const id = uid();
    setOptions((list) => [...list, { id, label: "", serves: "", price: "", isDefault: list.length === 0, isActive: true }]);
  };

  const removeOption = (id: string) => {
    if (options.length <= 1) return toast.error("A package needs at least one size.");
    setDirty(true);
    setOptions((list) => {
      const next = list.filter((o) => o.id !== id);
      if (!next.some((o) => o.isDefault)) next[0] = { ...next[0], isDefault: true };
      return next;
    });
    setRows((list) =>
      list.map((r) => {
        const cells = { ...r.cells };
        delete cells[id];
        return { ...r, cells };
      })
    );
  };

  const addRow = () => {
    setDirty(true);
    setRows((list) => [
      ...list,
      {
        key: uid(),
        group: list[list.length - 1]?.group ?? GROUPS[0],
        name: "",
        itemId: "",
        cells: Object.fromEntries(options.map((o) => [o.id, { included: true, qty: "", units: "" }])),
      },
    ]);
  };

  const updateRow = (key: string, patch: Partial<EditorRow>) => {
    setDirty(true);
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const updateCell = (key: string, optionId: string, patch: Partial<Cell>) => {
    setDirty(true);
    setRows((list) =>
      list.map((r) =>
        r.key === key
          ? { ...r, cells: { ...r.cells, [optionId]: { ...(r.cells[optionId] ?? { included: false, qty: "", units: "" }), ...patch } } }
          : r
      )
    );
  };

  const moveRow = (index: number, dir: -1 | 1) => {
    setDirty(true);
    setRows((list) => {
      const next = [...list];
      const target = index + dir;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  // The card exactly as the storefront will draw it.
  // The card's item photos: the default size's lines, picked as the store picks
  // them (`linePhotos`), from items customers can see.
  const previewPhotos = useMemo(() => {
    const size = options.find((o) => o.isDefault) ?? options[0];
    const lines = rows
      .map((r, ri) => ({ r, sortOrder: (ri + 1) * 10 }))
      .filter(({ r }) => size && r.name.trim() && r.cells[size.id]?.included)
      .map(({ r, sortOrder }) => ({ groupLabel: r.group || null, sortOrder, catalogueItemId: r.itemId || null }));
    const photos = itemPhotoMap(catalogue.filter((c) => c.isActive));
    return { photos: linePhotos(lines, photos), itemCount: lines.length };
  }, [rows, options, catalogue]);

  const preview = useMemo(
    () => ({
      id: params.id ?? "preview",
      slug: details.slug || "preview",
      name: details.name || "Package name",
      category: details.category,
      occasion: details.occasion || null,
      shortPromise: details.shortPromise || "One line of promise.",
      imageUrl: details.imageUrl || null,
      // The items' photos, in the editor's order — what the card shows until the
      // package has a photo of its own (gift boxes keep the illustration).
      photos: previewPhotos.photos,
      itemCount: previewPhotos.itemCount,
      sortOrder: 0,
      isActive: true,
      options: options.map((o, i) => ({
        id: o.id,
        packageId: params.id ?? "preview",
        label: o.label || `Size ${i + 1}`,
        serves: o.serves || null,
        priceNgn: Number(o.price.replace(/[^\d]/g, "")) || null,
        isDefault: o.isDefault,
        isActive: o.isActive,
        sortOrder: i,
      })),
    }),
    [details, options, params.id, previewPhotos]
  );

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        package: {
          slug: details.slug,
          name: details.name,
          category: details.category,
          occasion: details.occasion || null,
          short_promise: details.shortPromise,
          description: details.description,
          image_url: details.imageUrl || null,
          delivery_note: details.deliveryNote || null,
          best_before_note: details.bestBeforeNote || null,
          sort_order: Number(details.sortOrder) || 0,
          is_active: details.isActive,
        },
        options: options.map((o, i) => {
          const digits = o.price.replace(/[^\d]/g, "");
          return {
            id: o.id,
            label: o.label,
            serves: o.serves || null,
            price_ngn: digits ? Number(digits) : null,
            is_default: o.isDefault,
            is_active: o.isActive,
            sort_order: (i + 1) * 10,
          };
        }),
        items: rows
          .filter((r) => r.name.trim())
          .flatMap((r, ri) =>
            options
              .filter((o) => r.cells[o.id]?.included)
              .map((o) => ({
                option_id: o.id,
                group_label: r.group || null,
                item_name: r.name.trim(),
                quantity_text: r.cells[o.id]?.qty.trim() ?? "",
                sort_order: (ri + 1) * 10,
                catalogue_item_id: r.itemId || null,
                units: r.itemId ? Number(r.cells[o.id]?.units) || null : null,
              }))
          ),
      };
      const res = await fetch(isNew ? "/api/admin/packages" : `/api/admin/packages/${params.id}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Save failed");
      setDirty(false);
      toast.success(isNew ? "Package created" : "Package saved");
      if (isNew && json.data?.id) router.replace(`/admin/packages/${json.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-gray-500">Loading the package…</div>;
  }
  if (loadError) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</p>
        <Link href="/admin/packages" className="mt-4 inline-block text-sm text-forest underline">
          ← Back to packages
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-32">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/packages" className="text-sm text-gray-500 hover:text-forest dark:text-gray-400">
            ← Packages
          </Link>
          <h1 className="mt-1 font-display text-3xl text-forest dark:text-white">
            {isNew ? "New package" : details.name || "Edit package"}
          </h1>
        </div>
        {!isNew && details.isActive && details.slug && (
          <a
            href={siteUrl(`/packages/${details.slug}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-forest underline-offset-4 hover:underline dark:text-gold"
          >
            View on the site ↗
          </a>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          {/* Details */}
          <section className={section}>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={label} htmlFor="pkg-name">Name</label>
                <input id="pkg-name" className={input} value={details.name} onChange={(e) => setDetail("name", e.target.value)} placeholder="Family Package" />
              </div>
              <div>
                <label className={label} htmlFor="pkg-slug">Web address</label>
                <div className="flex items-center gap-1 text-sm text-gray-500">
                  <span>/packages/</span>
                  <input
                    id="pkg-slug"
                    className={input}
                    value={details.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setDetail("slug", slugify(e.target.value));
                    }}
                  />
                </div>
              </div>
              <div>
                <label className={label} htmlFor="pkg-kind">Kind</label>
                <select id="pkg-kind" className={input} value={details.category} onChange={(e) => setDetail("category", e.target.value as PackageCategory)}>
                  {KINDS.map((k) => (
                    <option key={k.value} value={k.value}>{k.label}</option>
                  ))}
                </select>
              </div>
              {details.category === "occasional" && (
                <div>
                  <label className={label} htmlFor="pkg-occasion">Occasion chip</label>
                  <input id="pkg-occasion" className={input} value={details.occasion} onChange={(e) => setDetail("occasion", e.target.value)} placeholder="Birthday" />
                </div>
              )}
              <div>
                <label className={label} htmlFor="pkg-sort">Sort order</label>
                <input id="pkg-sort" className={input} inputMode="numeric" value={details.sortOrder} onChange={(e) => setDetail("sortOrder", e.target.value.replace(/[^\d]/g, ""))} />
              </div>
              <div className="sm:col-span-2">
                <label className={label} htmlFor="pkg-promise">One line of promise</label>
                <input id="pkg-promise" className={input} maxLength={200} value={details.shortPromise} onChange={(e) => setDetail("shortPromise", e.target.value)} placeholder="Everything one student needs for the month." />
              </div>
              <div className="sm:col-span-2">
                <label className={label} htmlFor="pkg-desc">Description</label>
                <textarea id="pkg-desc" rows={3} className={`${input} py-2`} maxLength={2000} value={details.description} onChange={(e) => setDetail("description", e.target.value)} />
              </div>
              <div>
                <label className={label} htmlFor="pkg-delivery">Delivery note <span className="font-normal text-gray-400">(blank = default)</span></label>
                <textarea id="pkg-delivery" rows={2} className={`${input} py-2`} maxLength={500} value={details.deliveryNote} onChange={(e) => setDetail("deliveryNote", e.target.value)} />
              </div>
              <div>
                <label className={label} htmlFor="pkg-bb">Best-before note <span className="font-normal text-gray-400">(blank = default)</span></label>
                <textarea id="pkg-bb" rows={2} className={`${input} py-2`} maxLength={500} value={details.bestBeforeNote} onChange={(e) => setDetail("bestBeforeNote", e.target.value)} />
              </div>
              <label className="flex items-center gap-3 text-sm font-medium text-gray-800 dark:text-gray-200 sm:col-span-2">
                <input type="checkbox" className="h-5 w-5 accent-forest" checked={details.isActive} onChange={(e) => setDetail("isActive", e.target.checked)} />
                Live on the site <span className="font-normal text-gray-500">— untick to hide it everywhere, keeping its data</span>
              </label>
            </div>
          </section>

          {/* Photo */}
          <section className={section}>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Photo of the packed box</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              On an ivory or deep green background. Without one, an everyday package is pictured by its items&apos;
              photos (add them in Items &amp; prices), and a gift package shows the illustrated gift box.
            </p>
            <div className="mt-4">
              <ImageUpload value={details.imageUrl} onChange={(url) => setDetail("imageUrl", url)} folder="packages" />
            </div>
          </section>

          {/* Sizes & prices */}
          <section className={section}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Sizes & prices</h2>
              <button type="button" onClick={addOption} className="text-sm font-medium text-forest hover:underline dark:text-gold">
                + Add size
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {options.map((o) => (
                <div key={o.id} className="grid gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700 sm:grid-cols-[1fr_1.3fr_9rem_auto]">
                  <div>
                    <label className={label}>Size name</label>
                    <input className={input} value={o.label} onChange={(e) => updateOption(o.id, { label: e.target.value })} placeholder="Standard" />
                  </div>
                  <div>
                    <label className={label}>Who it serves</label>
                    <input className={input} value={o.serves} onChange={(e) => updateOption(o.id, { serves: e.target.value })} placeholder="4–5 people · 30 days" />
                  </div>
                  <div>
                    <label className={label}>Price (₦)</label>
                    <input
                      className={input}
                      inputMode="numeric"
                      value={o.price ? Number(o.price.replace(/[^\d]/g, "") || 0).toLocaleString("en-NG") : ""}
                      onChange={(e) => updateOption(o.id, { price: e.target.value.replace(/[^\d]/g, "") })}
                      placeholder="Not priced"
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-3 pb-1 text-sm">
                    <label className="flex items-center gap-1.5">
                      <input type="radio" name="default-size" className="h-4 w-4 accent-forest" checked={o.isDefault} onChange={() => updateOption(o.id, { isDefault: true })} />
                      Default
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" className="h-4 w-4 accent-forest" checked={o.isActive} onChange={(e) => updateOption(o.id, { isActive: e.target.checked })} />
                      On sale
                    </label>
                    <button type="button" onClick={() => removeOption(o.id)} className="text-red-700 hover:underline dark:text-red-300">
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-gray-500">A blank price shows &ldquo;Price coming soon&rdquo; and the size can&apos;t be bought until priced.</p>
          </section>

          {/* What's inside */}
          <section className={section}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">What&apos;s inside</h2>
              <button type="button" onClick={addRow} className="text-sm font-medium text-forest hover:underline dark:text-gold">
                + Add item
              </button>
            </div>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Tick the sizes that include an item and write its quantity. An unticked size leaves the item out. Link a row to
              a priced item (from Items &amp; prices) and give each size its unit count to let customers change it.
            </p>
            <datalist id="group-labels">
              {GROUPS.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                    <th className="pb-2 pr-2 font-medium">Heading</th>
                    <th className="pb-2 pr-2 font-medium">Item</th>
                    {options.map((o) => (
                      <th key={o.id} className="pb-2 pr-2 font-medium">{o.label || "Size"}</th>
                    ))}
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, index) => (
                    <tr key={r.key} className="border-t border-gray-100 align-top dark:border-gray-700">
                      <td className="py-2 pr-2">
                        <input list="group-labels" className={`${input} min-w-[9rem]`} value={r.group} onChange={(e) => updateRow(r.key, { group: e.target.value })} />
                      </td>
                      <td className="py-2 pr-2">
                        <input className={`${input} min-w-[10rem]`} value={r.name} onChange={(e) => updateRow(r.key, { name: e.target.value })} placeholder="Rice (parboiled)" />
                        <select
                          aria-label={`Priced item for ${r.name || "this row"}`}
                          value={r.itemId}
                          onChange={(e) => linkRow(r.key, e.target.value)}
                          className={`${input} mt-1.5 min-w-[10rem] text-xs`}
                        >
                          <option value="">Fixed — customers can&apos;t change it</option>
                          {catalogue.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                              {c.unitLabel ? ` · per ${c.unitLabel}` : ""}
                              {c.priceNgn ? "" : " · not priced"}
                              {c.isActive ? "" : " · hidden"}
                            </option>
                          ))}
                        </select>
                      </td>
                      {options.map((o) => {
                        const cell = r.cells[o.id] ?? { included: false, qty: "" };
                        return (
                          <td key={o.id} className="py-2 pr-2">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                aria-label={`${r.name || "Item"} in ${o.label || "size"}`}
                                className="h-4 w-4 shrink-0 accent-forest"
                                checked={cell.included}
                                onChange={(e) => updateCell(r.key, o.id, { included: e.target.checked })}
                              />
                              <input
                                className={`${input} min-w-[6rem] ${cell.included ? "" : "opacity-40"}`}
                                value={cell.qty}
                                disabled={!cell.included}
                                onChange={(e) => updateCell(r.key, o.id, { qty: e.target.value })}
                                placeholder="qty"
                              />
                            </div>
                            {r.itemId && cell.included && (
                              <label className="mt-1.5 flex items-center gap-1.5 whitespace-nowrap text-xs text-gray-500">
                                <input
                                  inputMode="numeric"
                                  aria-label={`Units of ${r.name || "item"} in ${o.label || "size"}`}
                                  className={`${input} min-h-[32px] w-16 text-xs`}
                                  value={cell.units}
                                  onChange={(e) => updateCell(r.key, o.id, { units: e.target.value.replace(/[^\d]/g, "").slice(0, 3) })}
                                  placeholder="?"
                                />
                                × {catalogueById.get(r.itemId)?.unitLabel || "unit"}
                              </label>
                            )}
                          </td>
                        );
                      })}
                      <td className="whitespace-nowrap py-2 text-gray-500">
                        <button type="button" aria-label="Move up" onClick={() => moveRow(index, -1)} className="px-1.5 py-2 hover:text-forest">↑</button>
                        <button type="button" aria-label="Move down" onClick={() => moveRow(index, 1)} className="px-1.5 py-2 hover:text-forest">↓</button>
                        <button
                          type="button"
                          aria-label="Remove item"
                          onClick={() => {
                            setDirty(true);
                            setRows((list) => list.filter((x) => x.key !== r.key));
                          }}
                          className="px-1.5 py-2 text-red-700 hover:underline dark:text-red-300"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && <p className="py-6 text-center text-sm text-gray-500">No items yet.</p>}
            </div>
          </section>
        </div>

        {/* Preview + save */}
        <aside className="lg:sticky lg:top-36 lg:self-start">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Card preview</p>
          <div className="pointer-events-none rounded-xl bg-ivory p-3">
            <PackageCard pkg={preview} />
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-gray-700 dark:bg-gray-900/95 print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <p className="text-sm text-gray-500">{dirty ? "Unsaved changes" : "All changes saved"}</p>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex min-h-[44px] items-center rounded-full bg-forest px-6 text-sm font-semibold text-ivory hover:bg-forest-700 disabled:opacity-50"
          >
            {saving ? "Saving…" : isNew ? "Create package" : "Save package"}
          </button>
        </div>
      </div>
    </div>
  );
}
