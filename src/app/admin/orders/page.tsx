"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { formatNaira } from "@/lib/package-utils";

interface AdminOrderLine {
  id: string;
  item_type: string;
  name: string;
  option_label: string | null;
  quantity: number;
  price: number;
  gift_note: string | null;
  customisation?: { changes: unknown[] } | null;
}

interface AdminOrder {
  id: string;
  created_at: string;
  status: string;
  payment_status: string;
  total_amount: number;
  delivery_fee: number | null;
  customer_info: { fullName?: string; phone?: string; email?: string; address?: string; message?: string } | null;
  order_items: AdminOrderLine[];
}

const VIEWS = [
  { id: "to_pack", label: "To pack" },
  { id: "all", label: "All orders" },
  { id: "unpaid", label: "Unpaid" },
] as const;

// The next step for a paid order, in fulfilment order.
const NEXT: Record<string, { status: string; label: string } | undefined> = {
  pending: { status: "confirmed", label: "Confirm" },
  confirmed: { status: "processing", label: "Start packing" },
  processing: { status: "ready", label: "Packed — ready" },
  ready: { status: "completed", label: "Delivered" },
};

const ref = (id: string) => id.replace(/-/g, "").slice(0, 8).toUpperCase();

/**
 * /admin/orders — Green Pack Delight's own order queue (build prompt §7: the
 * orders screen shows the package name, option and gift note). Every paid
 * order lands here; there are no vendor order screens in this release.
 */
export default function AdminOrdersPage() {
  const [view, setView] = useState<(typeof VIEWS)[number]["id"]>("to_pack");
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setOrders(null);
    try {
      const res = await fetch(`/api/admin/orders?view=${view}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load orders");
      setOrders(json.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load orders");
      setOrders([]);
    }
  }, [view]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (order: AdminOrder, status: string) => {
    setBusy(order.id);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Update failed");
      toast.success(`Order ${ref(order.id)} → ${status}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-20">
      <h1 className="font-display text-3xl text-forest dark:text-white">Orders</h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Paid orders to pack and dispatch. Gift notes go on the cards in the box.
      </p>

      <div className="mt-6 inline-flex rounded-full bg-gray-100 p-1 dark:bg-gray-800" role="group" aria-label="Which orders">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={view === v.id}
            onClick={() => setView(v.id)}
            className={`min-h-[40px] rounded-full px-4 text-sm font-medium ${
              view === v.id ? "bg-white text-forest shadow-sm dark:bg-gray-700 dark:text-white" : "text-gray-600 dark:text-gray-300"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {orders === null &&
          [0, 1].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />)}
        {orders?.length === 0 && (
          <p className="rounded-xl border border-dashed border-gray-300 px-4 py-10 text-center text-sm text-gray-500 dark:border-gray-600">
            {view === "to_pack" ? "Nothing to pack right now." : "No orders here."}
          </p>
        )}
        {orders?.map((order) => {
          const info = order.customer_info ?? {};
          const next = order.payment_status === "paid" ? NEXT[order.status] : undefined;
          return (
            <article key={order.id} className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white">
                    {ref(order.id)}
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${
                        order.payment_status === "paid"
                          ? "bg-forest/10 text-forest dark:bg-gold/15 dark:text-gold"
                          : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {order.payment_status}
                    </span>
                    <span className="ml-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium capitalize text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                      {order.status}
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    {new Date(order.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                    {info.fullName} · {info.phone}
                  </p>
                  {info.address && <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{info.address}</p>}
                </div>
                <p className="text-lg font-semibold tabular-nums text-gray-900 dark:text-white">
                  {formatNaira(Number(order.total_amount))}
                </p>
              </div>

              <ul className="mt-4 space-y-2 border-t border-gray-100 pt-3 dark:border-gray-700">
                {order.order_items.map((line) => (
                  <li key={line.id} className="text-sm">
                    <span className="font-medium text-gray-900 dark:text-white">{line.name}</span>
                    {line.option_label && <span className="text-gray-500"> · {line.option_label}</span>}
                    <span className="text-gray-500"> × {line.quantity}</span>
                    {(line.customisation?.changes.length ?? 0) > 0 && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                        Customised · {line.customisation!.changes.length}{" "}
                        {line.customisation!.changes.length === 1 ? "change" : "changes"}
                      </span>
                    )}
                    {line.gift_note && (
                      <p className="mt-1 rounded-md border-l-2 border-gold bg-ivory px-3 py-1.5 text-sm italic text-forest dark:bg-gray-900 dark:text-gold-100">
                        Card: &ldquo;{line.gift_note}&rdquo;
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              {info.message && (
                <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
                  <span className="font-medium">Delivery note:</span> {info.message}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Link
                  href={`/admin/orders/${order.id}`}
                  className="inline-flex min-h-[40px] items-center rounded-full border border-gray-300 px-4 text-sm font-medium text-gray-800 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700"
                >
                  Packing slip
                </Link>
                {next && (
                  <button
                    type="button"
                    disabled={busy === order.id}
                    onClick={() => setStatus(order, next.status)}
                    className="inline-flex min-h-[40px] items-center rounded-full bg-forest px-4 text-sm font-semibold text-ivory hover:bg-forest-700 disabled:opacity-50"
                  >
                    {next.label}
                  </button>
                )}
                {order.status !== "cancelled" && order.status !== "completed" && (
                  <button
                    type="button"
                    disabled={busy === order.id}
                    onClick={() => setStatus(order, "cancelled")}
                    className="inline-flex min-h-[40px] items-center rounded-full px-3 text-sm text-red-700 hover:underline disabled:opacity-50 dark:text-red-300"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
