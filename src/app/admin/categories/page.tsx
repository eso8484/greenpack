"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { categoryGroups } from "@/lib/data/categories";

interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  group_id: string | null;
  is_visible: boolean;
  sort_order: number;
  updated_at: string;
}

/**
 * /admin/categories — "one simple screen: Categories, with a visible on/off
 * toggle beside each category" (build prompt §13.6). Every flip is written to
 * the audit log, and reaches every server within the visibility cache's 30s.
 */
export default function AdminCategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[] | null>(null);
  const [foodstuffOnly, setFoodstuffOnly] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/categories", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load categories");
      setRows(json.data);
      setFoodstuffOnly(Boolean(json.foodstuffOnly));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load categories");
      setRows([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (row: CategoryRow) => {
    setBusy(row.id);
    const next = !row.is_visible;
    // Optimistic, rolled back on failure.
    setRows((list) => list?.map((r) => (r.id === row.id ? { ...r, is_visible: next } : r)) ?? null);
    try {
      const res = await fetch(`/api/admin/categories/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_visible: next }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Update failed");
      toast.success(`${row.name} is now ${next ? "visible" : "hidden"}`);
    } catch (err) {
      setRows((list) => list?.map((r) => (r.id === row.id ? { ...r, is_visible: row.is_visible } : r)) ?? null);
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(null);
    }
  };

  const grouped = useMemo(() => {
    if (!rows) return [];
    const foodstuff = rows.filter((r) => r.id === "foodstuff");
    const groups = categoryGroups.map((g) => ({
      title: g.name,
      rows: rows.filter((r) => r.group_id === g.id),
    }));
    const known = new Set(["foodstuff", ...groups.flatMap((g) => g.rows.map((r) => r.id))]);
    const other = rows.filter((r) => !known.has(r.id));
    return [
      { title: "Green Pack Delight packages", rows: foodstuff },
      ...groups.filter((g) => g.rows.length > 0),
      ...(other.length ? [{ title: "Other", rows: other }] : []),
    ];
  }, [rows]);

  const visibleCount = rows?.filter((r) => r.is_visible).length ?? 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 pb-20">
      <h1 className="font-display text-3xl text-forest dark:text-white">Categories</h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {rows ? `${visibleCount} of ${rows.length} visible.` : ""} Switching a category off hides its shops,
        products and services from every public page, search result and API — nothing is deleted.
      </p>

      <div
        className={`mt-5 rounded-xl px-4 py-3 text-sm ${
          foodstuffOnly
            ? "bg-forest/[0.06] text-forest ring-1 ring-forest/15 dark:bg-gold/10 dark:text-gold-100 dark:ring-gold/30"
            : "bg-amber-50 text-amber-900 ring-1 ring-amber-300 dark:bg-amber-950/40 dark:text-amber-100"
        }`}
      >
        {foodstuffOnly ? (
          <>
            <strong>Foodstuff-only mode is on</strong> (FOODSTUFF_ONLY). These switches are in force. Turning
            Foodstuff off hides every package.
          </>
        ) : (
          <>
            <strong>Marketplace mode</strong> — FOODSTUFF_ONLY is off, so every category is public regardless of
            these switches. They take effect again when it is turned back on.
          </>
        )}
      </div>

      {error && (
        <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
          {error}
        </div>
      )}

      <div className="mt-6 space-y-6">
        {grouped.map((group) => (
          <section key={group.title}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">{group.title}</h2>
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800">
              {group.rows.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white">{row.name}</p>
                    <p className="text-xs text-gray-500">
                      {row.slug} · changed {new Date(row.updated_at).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={row.is_visible}
                    aria-label={`${row.name} visible`}
                    disabled={busy === row.id}
                    onClick={() => toggle(row)}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                      row.is_visible ? "bg-forest dark:bg-gold" : "bg-gray-300 dark:bg-gray-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        row.is_visible ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
