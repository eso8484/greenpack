"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { formatNaira } from "@/lib/package-utils";

interface SlipLine {
  id: string;
  item_type: string;
  name: string;
  option_label: string | null;
  quantity: number;
  price: number;
  gift_note: string | null;
  customisation?: { changes: unknown[] } | null;
}

interface SlipOrder {
  id: string;
  created_at: string;
  status: string;
  payment_status: string;
  subtotal: number | null;
  delivery_fee: number | null;
  total_amount: number;
  customer_info: { fullName?: string; phone?: string; email?: string; address?: string; message?: string } | null;
  order_items: SlipLine[];
  contents: Record<
    string,
    Array<{
      group_label: string | null;
      item_name: string;
      quantity_text: string;
      change?: "added" | "removed" | "more" | "less";
      was?: string;
    }>
  >;
}

const CHANGE_TAG: Record<"added" | "removed" | "more" | "less", string> = {
  added: "Added",
  removed: "Leave out",
  more: "More",
  less: "Less",
};

const ref = (id: string) => id.replace(/-/g, "").slice(0, 8).toUpperCase();

/**
 * The packing slip (build prompt §7, §9): package name, size and gift note for
 * every line, the customer and address, and — for each package still in the
 * catalogue — the contents of the size ordered as a tick-list for the packer.
 * Print it from the browser; the admin bar hides itself in print.
 */
export default function PackingSlipPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<SlipOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/orders/${id}`, { cache: "no-store" })
      .then((r) => r.json().then((json) => ({ ok: r.ok, json })))
      .then(({ ok, json }) => {
        if (cancelled) return;
        if (!ok || !json.success) throw new Error(json.error || "Failed to load the order");
        setOrder(json.data);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : "Failed to load"));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-red-700">{error}</p>
        <Link href="/admin/orders" className="mt-4 inline-block text-sm text-forest underline">
          ← Orders
        </Link>
      </div>
    );
  }
  if (!order) return <div className="mx-auto max-w-3xl px-4 py-10 text-sm text-gray-500">Loading…</div>;

  const info = order.customer_info ?? {};

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 print:max-w-none print:px-0 print:py-0">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <Link href="/admin/orders" className="text-sm text-gray-500 hover:text-forest">
          ← Orders
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center rounded-full bg-forest px-5 text-sm font-semibold text-ivory hover:bg-forest-700"
        >
          Print packing slip
        </button>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-8 text-gray-900 print:rounded-none print:border-0 print:p-0">
        <div className="flex items-start justify-between gap-6 border-b-2 border-forest pb-4">
          <div>
            <p className="font-display text-2xl text-forest">Green Pack Delight</p>
            <p className="text-xs uppercase tracking-[0.2em] text-gold-700">Packing slip</p>
          </div>
          <div className="text-right text-sm">
            <p className="text-xl font-bold tracking-wide">{ref(order.id)}</p>
            <p className="text-gray-600">
              {new Date(order.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
            </p>
            <p className="capitalize text-gray-600">
              {order.payment_status} · {order.status}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Deliver to</p>
            <p className="mt-1 font-semibold">{info.fullName}</p>
            <p>{info.phone}</p>
            <p className="text-gray-700">{info.address}</p>
          </div>
          {info.message && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Delivery note</p>
              <p className="mt-1">{info.message}</p>
            </div>
          )}
        </div>

        {order.order_items.map((line) => {
          const contents = order.contents?.[line.id] ?? [];
          return (
            <section key={line.id} className="mt-6 break-inside-avoid rounded-lg border border-gray-300 p-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-lg font-semibold">
                  {line.name}
                  {line.option_label && <span className="font-normal text-gray-600"> · {line.option_label}</span>}
                  {(line.customisation?.changes.length ?? 0) > 0 && (
                    <span className="ml-2 rounded-full border-2 border-gray-900 px-2 py-0.5 align-middle text-xs font-bold uppercase tracking-wider">
                      Customised
                    </span>
                  )}
                </h2>
                <p className="shrink-0 text-lg font-bold">× {line.quantity}</p>
              </div>
              {line.gift_note && (
                <div className="mt-3 rounded-md border-2 border-dashed border-gold-600 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold-800">Write on the card</p>
                  <p className="mt-1 font-display text-lg italic">&ldquo;{line.gift_note}&rdquo;</p>
                </div>
              )}
              {contents.length > 0 && (
                <table className="mt-4 w-full text-sm">
                  <tbody>
                    {contents.map((c, i) => (
                      <tr
                        key={`${c.item_name}-${i}`}
                        className={`border-t border-gray-100 ${c.change ? "bg-amber-50 print:bg-transparent" : ""}`}
                      >
                        <td className="w-8 py-1.5 align-top">
                          <span className="inline-block h-4 w-4 rounded-sm border border-gray-400" aria-hidden />
                        </td>
                        <td className="py-1.5 text-gray-500">{c.group_label}</td>
                        <td className="py-1.5">
                          <span className={c.change === "removed" ? "line-through" : ""}>{c.item_name}</span>
                          {c.change && (
                            <span className="ml-2 rounded border border-gray-900 px-1.5 text-[10px] font-bold uppercase tracking-wider">
                              {CHANGE_TAG[c.change]}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 text-right font-medium">
                          {c.quantity_text}
                          {line.quantity > 1 && c.change !== "removed" ? ` × ${line.quantity}` : ""}
                          {c.was && c.change !== "added" && (
                            <span className="block text-xs font-normal text-gray-500">usually {c.was}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          );
        })}

        <div className="mt-6 flex justify-end text-sm">
          <dl className="w-64 space-y-1">
            <div className="flex justify-between">
              <dt className="text-gray-600">Subtotal</dt>
              <dd>{formatNaira(Number(order.subtotal ?? 0))}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-600">Delivery</dt>
              <dd>{formatNaira(Number(order.delivery_fee ?? 0))}</dd>
            </div>
            <div className="flex justify-between border-t border-gray-300 pt-1 font-bold">
              <dt>Total</dt>
              <dd>{formatNaira(Number(order.total_amount))}</dd>
            </div>
          </dl>
        </div>
        <p className="mt-8 text-xs text-gray-500">
          Packed by: ____________________ &nbsp;&nbsp; Checked by: ____________________
        </p>
      </div>
    </div>
  );
}
