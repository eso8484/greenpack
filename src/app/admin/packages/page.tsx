"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { FoodPackage } from "@/types";
import { formatNaira, startingPrice } from "@/lib/package-utils";
import PackageVisual from "@/components/packages/PackageVisual";

const KIND_LABEL: Record<string, string> = {
  student: "Student",
  family: "Family",
  large_family: "Large Family",
  occasional: "Occasional",
  soup: "Soup",
};

/**
 * /admin/packages — list, add, edit and hide (build prompt §7). Hiding is the
 * only removal there is: a hidden package keeps its data and its past orders,
 * exactly like Soup.
 */
export default function AdminPackagesPage() {
  const [packages, setPackages] = useState<FoodPackage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/packages", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load packages");
      setPackages(json.data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load packages");
      setPackages([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patch = async (pkg: FoodPackage, body: Record<string, unknown>, done: string) => {
    setBusy(pkg.id);
    try {
      const res = await fetch(`/api/admin/packages/${pkg.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Update failed");
      toast.success(done);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(null);
    }
  };

  // Swap sort orders with the neighbour — two quick writes, then reload.
  const move = async (index: number, dir: -1 | 1) => {
    if (!packages) return;
    const a = packages[index];
    const b = packages[index + dir];
    if (!a || !b) return;
    setBusy(a.id);
    try {
      const write = (id: string, sort_order: number) =>
        fetch(`/api/admin/packages/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sort_order }),
        });
      const aOrder = a.sortOrder === b.sortOrder ? b.sortOrder + dir : b.sortOrder;
      await Promise.all([write(a.id, aOrder), write(b.id, a.sortOrder)]);
      await load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-forest dark:text-white">Packages</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            The core row shows Student, Family and Large Family in that order; Occasional packages
            appear as chips under it. Unpriced sizes show &ldquo;Price coming soon&rdquo; and can&apos;t be bought.
          </p>
        </div>
        <Link
          href="/admin/packages/new"
          className="inline-flex min-h-[44px] items-center rounded-full bg-forest px-5 text-sm font-semibold text-ivory hover:bg-forest-700"
        >
          Add package
        </Link>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
          {error}
        </div>
      )}

      <ul className="mt-8 space-y-3">
        {packages === null &&
          [0, 1, 2].map((i) => <li key={i} className="h-24 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />)}
        {packages?.map((pkg, index) => {
          const from = startingPrice(pkg);
          const unpriced = pkg.options.filter((o) => o.isActive && !o.priceNgn).length;
          return (
            <li
              key={pkg.id}
              className={`flex flex-wrap items-center gap-4 rounded-xl border bg-white p-3 dark:bg-gray-800 ${
                pkg.isActive ? "border-gray-200 dark:border-gray-700" : "border-dashed border-gray-300 opacity-70 dark:border-gray-600"
              }`}
            >
              <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-ivory-200">
                <PackageVisual pkg={pkg} sizes="80px" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900 dark:text-white">
                  {pkg.name}
                  {!pkg.isActive && (
                    <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                      Hidden
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                  {KIND_LABEL[pkg.category]}
                  {pkg.occasion ? ` · ${pkg.occasion}` : ""} · {pkg.options.length}{" "}
                  {pkg.options.length === 1 ? "size" : "sizes"} · {pkg.items.length} item lines ·{" "}
                  {from ? `from ${formatNaira(from)}` : "not priced"}
                  {from && unpriced > 0 ? ` (${unpriced} unpriced)` : ""}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Move up"
                  disabled={index === 0 || busy !== null}
                  onClick={() => move(index, -1)}
                  className="grid h-10 w-10 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Move down"
                  disabled={!packages || index === packages.length - 1 || busy !== null}
                  onClick={() => move(index, 1)}
                  className="grid h-10 w-10 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700"
                >
                  ↓
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    patch(
                      pkg,
                      { is_active: !pkg.isActive },
                      pkg.isActive ? `${pkg.name} is hidden` : `${pkg.name} is live`
                    )
                  }
                  className="min-h-[40px] rounded-full border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  {pkg.isActive ? "Hide" : "Show"}
                </button>
                <Link
                  href={`/admin/packages/${pkg.id}`}
                  className="min-h-[40px] rounded-full bg-forest px-4 text-sm font-semibold leading-[40px] text-ivory hover:bg-forest-700"
                >
                  Edit
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
