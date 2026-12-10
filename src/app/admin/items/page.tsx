"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { CatalogueItem } from "@/types";
import { formatNaira } from "@/lib/package-utils";
import Switch from "@/components/admin/Switch";

type Row = CatalogueItem & { usedBy: number };
type Filter = "all" | "unpriced" | "hidden";

const input =
  "w-full min-h-[40px] rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/40 dark:border-gray-600 dark:bg-gray-900 dark:text-white";

const GROUPS = ["Grains and staples", "Proteins", "Cooking essentials", "Breakfast and drinks", "Treats and drinks"];

/** Naira text → whole number, or null when blank. */
function parsePrice(text: string): number | null {
  const digits = text.replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
}

/**
 * /admin/items — "Items & prices". Every item the store stocks, sold by a unit
 * ("1 kg", "tin"), priced once here. Customers use these prices to change what
 * is in a package: what they take out pays for what they add, and a box never
 * costs less than its package. An item with no price can't be added or changed.
 */
export default function AdminItemsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [customise, setCustomise] = useState<boolean | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const [itemsRes, settingsRes] = await Promise.all([
        fetch("/api/admin/items", { cache: "no-store" }),
        fetch("/api/admin/settings", { cache: "no-store" }),
      ]);
      const items = await itemsRes.json();
      const settings = await settingsRes.json();
      if (!itemsRes.ok || !items.success) throw new Error(items.error || "Failed to load items");
      setRows(items.data);
      setCustomise(settings.success ? Boolean(settings.data.customisationEnabled) : null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load items");
      setRows([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const flipCustomise = async (next: boolean) => {
    setCustomise(next);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customisation_enabled: next }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      setCustomise(!next);
      return toast.error(json?.error || "Couldn't change that");
    }
    toast.success(next ? "Customers can change what's inside" : "Packages are sold as they come");
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      if (filter === "unpriced" && r.priceNgn) return false;
      if (filter === "hidden" && r.isActive) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.aliases.some((a) => a.includes(q));
    });
  }, [rows, filter, query]);

  const priced = rows?.filter((r) => r.isActive && r.priceNgn).length ?? 0;
  const active = rows?.filter((r) => r.isActive).length ?? 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Items &amp; prices</h1>
      <p className="mt-1 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
        Price each item once, per unit. Customers use these prices to change what&apos;s in a package — more, less, none,
        or something added. What they take out pays for what they add, and a box never costs less than its package. An
        item without a price can&apos;t be added or changed.
      </p>

      <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
        <div>
          <p className="font-semibold text-gray-900 dark:text-white">Let customers change what&apos;s inside</p>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {customise === null
              ? "…"
              : customise
                ? `On. ${priced} of ${active} items are priced and can be changed.`
                : "Off. Every package is sold exactly as it comes."}
          </p>
        </div>
        {customise !== null && <Switch checked={customise} onChange={flipCustomise} label="Let customers change what's inside" />}
      </section>

      {error && (
        <p className="mt-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search items or other names"
          aria-label="Search items"
          className={`${input} max-w-xs`}
        />
        <div role="radiogroup" aria-label="Show" className="flex gap-1.5">
          {(
            [
              ["all", "All"],
              ["unpriced", "Not priced"],
              ["hidden", "Hidden"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={filter === key}
              onClick={() => setFilter(key)}
              className={`min-h-[36px] rounded-full px-3.5 text-sm font-medium ${
                filter === key ? "bg-forest text-white" : "border border-gray-300 text-gray-700 dark:border-gray-600 dark:text-gray-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAdding((a) => !a)}
          className="ml-auto min-h-[40px] rounded-full bg-forest px-4 text-sm font-semibold text-white hover:bg-forest-700"
        >
          {adding ? "Close" : "+ Add item"}
        </button>
      </div>

      {adding && (
        <ItemEditor
          onSaved={(row) => {
            setRows((list) => [...(list ?? []), row]);
            setAdding(false);
          }}
        />
      )}

      {rows === null ? (
        <p className="mt-8 text-sm text-gray-500">Loading items…</p>
      ) : (
        <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800">
          {shown.map((row) => (
            <ItemRow key={row.id} row={row} onSaved={(next) => setRows((list) => list?.map((r) => (r.id === next.id ? { ...next, usedBy: r.usedBy } : r)) ?? null)} />
          ))}
          {shown.length === 0 && <li className="p-6 text-center text-sm text-gray-500">No items match.</li>}
        </ul>
      )}
    </div>
  );
}

async function patchItem(id: string, body: Record<string, unknown>): Promise<CatalogueItem> {
  const res = await fetch(`/api/admin/items/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.error || "Save failed");
  return json.data;
}

function ItemRow({ row, onSaved }: { row: Row; onSaved: (row: Row) => void }) {
  const [price, setPrice] = useState(row.priceNgn ? String(row.priceNgn) : "");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = (parsePrice(price) ?? null) !== (row.priceNgn ?? null);

  const save = async (body: Record<string, unknown>, message: string) => {
    setBusy(true);
    try {
      const data = await patchItem(row.id, body);
      onSaved({ ...data, usedBy: row.usedBy });
      toast.success(message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`p-4 ${row.isActive ? "" : "opacity-60"}`}>
      <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="min-w-0">
          <p className="font-medium text-gray-900 dark:text-white">
            {row.name}
            {!row.priceNgn && row.isActive && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Not priced</span>
            )}
          </p>
          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
            {row.unitLabel ? `per ${row.unitLabel}` : "No unit yet"} · {row.groupLabel ?? "No heading"} ·{" "}
            {row.usedBy ? `in ${row.usedBy} package ${row.usedBy === 1 ? "line" : "lines"}` : "not in a package"}
            {row.aliases.length ? ` · also ${row.aliases.join(", ")}` : ""}
          </p>
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!row.unitLabel && parsePrice(price)) return toast.error("Set the unit first (Edit) — what does one price buy?");
            void save({ price_ngn: parsePrice(price) }, parsePrice(price) ? `${row.name}: ${formatNaira(parsePrice(price)!)} per ${row.unitLabel}` : `${row.name} is unpriced`);
          }}
        >
          <label className="sr-only" htmlFor={`price-${row.id}`}>
            Price of {row.name}
          </label>
          <span className="text-sm text-gray-500">₦</span>
          <input
            id={`price-${row.id}`}
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^\d,]/g, ""))}
            placeholder="Price"
            className={`${input} w-28`}
          />
          {dirty && (
            <button type="submit" disabled={busy} className="min-h-[40px] rounded-full bg-forest px-3 text-sm font-semibold text-white disabled:opacity-50">
              Save
            </button>
          )}
        </form>
        <div className="flex items-center gap-3">
          <Switch
            checked={row.isActive}
            label={`${row.name} shown`}
            disabled={busy}
            onChange={(next) => save({ is_active: next }, next ? `${row.name} is back` : `${row.name} is hidden`)}
          />
          <button type="button" onClick={() => setOpen((o) => !o)} className="text-sm font-medium text-forest hover:underline dark:text-gold">
            {open ? "Close" : "Edit"}
          </button>
        </div>
      </div>
      {open && (
        <ItemEditor
          row={row}
          onSaved={(next) => {
            onSaved({ ...next, usedBy: row.usedBy });
            setPrice(next.priceNgn ? String(next.priceNgn) : "");
            setOpen(false);
          }}
        />
      )}
    </li>
  );
}

function ItemEditor({ row, onSaved }: { row?: Row; onSaved: (row: Row) => void }) {
  const [name, setName] = useState(row?.name ?? "");
  const [unit, setUnit] = useState(row?.unitLabel ?? "");
  const [price, setPrice] = useState(row?.priceNgn ? String(row.priceNgn) : "");
  const [group, setGroup] = useState(row?.groupLabel ?? GROUPS[0]);
  const [aliases, setAliases] = useState(row?.aliases.join(", ") ?? "");
  const [addable, setAddable] = useState(row?.isAddable ?? true);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const body = {
        name,
        unit_label: unit,
        price_ngn: parsePrice(price),
        group_label: group || null,
        aliases: aliases.split(",").map((a) => a.trim()).filter(Boolean),
        is_addable: addable,
        ...(row ? {} : { is_active: true, sort_order: 1000 }),
      };
      const res = await fetch(row ? `/api/admin/items/${row.id}` : "/api/admin/items", {
        method: row ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || "Save failed");
      onSaved({ ...json.data, usedBy: row?.usedBy ?? 0 });
      toast.success(row ? "Item saved" : "Item added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-900/50 sm:grid-cols-2">
      <label className="text-sm">
        <span className="mb-1 block font-medium text-gray-700 dark:text-gray-300">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className={input} placeholder="Rice (parboiled)" />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium text-gray-700 dark:text-gray-300">Unit — what one price buys</span>
        <input value={unit} onChange={(e) => setUnit(e.target.value)} className={input} placeholder="1 kg, 500 ml, tin, pack of 25" />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium text-gray-700 dark:text-gray-300">Price per unit (₦)</span>
        <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d,]/g, ""))} className={input} placeholder="Leave blank until priced" />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium text-gray-700 dark:text-gray-300">Heading when added</span>
        <input list="item-groups" value={group} onChange={(e) => setGroup(e.target.value)} className={input} />
        <datalist id="item-groups">
          {GROUPS.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </label>
      <label className="text-sm sm:col-span-2">
        <span className="mb-1 block font-medium text-gray-700 dark:text-gray-300">Other names shoppers use (comma-separated)</span>
        <input value={aliases} onChange={(e) => setAliases(e.target.value)} className={input} placeholder="ororo, veg oil" />
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <input type="checkbox" checked={addable} onChange={(e) => setAddable(e.target.checked)} className="h-4 w-4 accent-forest" />
        Customers can add it, or add more of it
      </label>
      <div className="flex justify-end">
        <button type="button" onClick={save} disabled={busy || !name.trim()} className="min-h-[40px] rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Saving…" : row ? "Save item" : "Add item"}
        </button>
      </div>
      {row && row.usedBy > 0 && (
        <p className="text-xs text-gray-500 sm:col-span-2">
          Changing the unit changes what the unit counts in {row.usedBy} package {row.usedBy === 1 ? "line" : "lines"} mean — check those
          packages&apos; quantities in the package editor afterwards.
        </p>
      )}
    </div>
  );
}
