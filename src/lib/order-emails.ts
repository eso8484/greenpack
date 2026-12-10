/**
 * Order emails — server-only.
 *
 * Sent once, when an order's payment is confirmed (`fulfillFlutterwavePayment`,
 * only by the request that flipped it from unpaid to paid — so a repeated
 * webhook never sends a second copy):
 *
 *   1. the customer's confirmation, to the address they typed at checkout;
 *   2. the staff packing notice, to ORDERS_NOTIFY_EMAIL (default: support) —
 *      Green Pack Delight is the only seller, so orders go to its own team.
 *
 * Both name the package, its size and the gift note (build prompt §9: "the
 * order, email and packing slip show the package name, option and gift note").
 *
 * Never throws. An email that fails to send must not fail a payment that
 * succeeded; it is logged instead.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail } from "@/lib/email";
import { EMAIL_LOGO_URL, SUPPORT_EMAIL, WHATSAPP_DISPLAY, whatsappUrl } from "@/lib/constants";
import { adminUrl, siteUrl } from "@/lib/hosts";
import { formatNaira } from "@/lib/package-utils";
import { describeChange } from "@/lib/customisation";
import type { PackageCustomisation } from "@/types";

interface EmailLine {
  item_type: string;
  name: string;
  option_label: string | null;
  quantity: number;
  price: number;
  gift_note: string | null;
  customisation?: PackageCustomisation | null;
}

/** "Added 2 kg Rice (parboiled)" … — one line per change, or none. */
function changeLines(line: EmailLine): string[] {
  return (line.customisation?.changes ?? []).map(describeChange);
}

interface EmailOrder {
  id: string;
  created_at: string;
  subtotal: number | null;
  delivery_fee: number | null;
  total_amount: number;
  customer_info: {
    fullName?: string;
    email?: string;
    phone?: string;
    address?: string;
    message?: string;
  } | null;
  order_items: EmailLine[];
}

/** The short reference customers and staff both quote: first 8 of the uuid. */
export function orderRef(orderId: string): string {
  return orderId.replace(/-/g, "").slice(0, 8).toUpperCase();
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const FOREST = "#0F3D2E";
const GOLD = "#C9A24B";
const IVORY = "#FAF6EC";
const MUTED = "#56645C";

function linesHtml(lines: EmailLine[]): string {
  return lines
    .map((line) => {
      const label = line.option_label ? `${esc(line.name)} <span style="color:${MUTED};">· ${esc(line.option_label)}</span>` : esc(line.name);
      const note = line.gift_note
        ? `<div style="margin-top:6px;padding:8px 10px;background:${IVORY};border-left:2px solid ${GOLD};font-style:italic;color:${FOREST};font-size:13px;">Gift note: “${esc(line.gift_note)}”</div>`
        : "";
      const changes = changeLines(line);
      const changesHtml = changes.length
        ? `<div style="margin-top:6px;font-size:13px;color:${MUTED};"><strong style="color:${FOREST};">Your changes</strong><br/>${changes.map(esc).join("<br/>")}</div>`
        : "";
      return `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #ece4d2;vertical-align:top;font-size:14px;color:${FOREST};">
            ${label} <span style="color:${MUTED};">× ${esc(line.quantity)}</span>${changesHtml}${note}
          </td>
          <td style="padding:12px 0;border-bottom:1px solid #ece4d2;vertical-align:top;text-align:right;white-space:nowrap;font-size:14px;color:${FOREST};">
            ${esc(formatNaira(Number(line.price) * Number(line.quantity)))}
          </td>
        </tr>`;
    })
    .join("");
}

function totalsHtml(order: EmailOrder): string {
  const subtotal = Number(order.subtotal ?? 0);
  const delivery = Number(order.delivery_fee ?? 0);
  return `
    <table role="presentation" width="100%" style="border-collapse:collapse;margin-top:8px;font-size:14px;color:${FOREST};">
      <tr><td style="padding:4px 0;color:${MUTED};">Subtotal</td><td style="text-align:right;">${esc(formatNaira(subtotal))}</td></tr>
      <tr><td style="padding:4px 0;color:${MUTED};">Delivery</td><td style="text-align:right;">${delivery > 0 ? esc(formatNaira(delivery)) : "—"}</td></tr>
      <tr><td style="padding:10px 0 0;font-weight:bold;border-top:1px solid #ece4d2;">Total paid</td><td style="padding:10px 0 0;text-align:right;font-weight:bold;border-top:1px solid #ece4d2;">${esc(formatNaira(Number(order.total_amount)))}</td></tr>
    </table>`;
}

function shell(title: string, body: string): string {
  return `
  <div style="background:${IVORY};padding:24px 12px;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #ece4d2;">
      <div style="background:${FOREST};padding:22px 24px;">
        <img src="${EMAIL_LOGO_URL}" width="44" height="44" alt="Green Pack Delight" style="border-radius:50%;vertical-align:middle;" />
        <span style="color:${IVORY};font-family:Georgia,serif;font-size:19px;vertical-align:middle;margin-left:10px;">Green Pack Delight</span>
      </div>
      <div style="height:1px;background:${GOLD};"></div>
      <div style="padding:26px 24px;">
        <h1 style="font-family:Georgia,serif;font-weight:normal;color:${FOREST};font-size:24px;margin:0 0 6px;">${title}</h1>
        ${body}
      </div>
    </div>
  </div>`;
}

function textLines(order: EmailOrder): string[] {
  return order.order_items.map((line) => {
    const size = line.option_label ? ` (${line.option_label})` : "";
    const note = line.gift_note ? `\n    Gift note: "${line.gift_note}"` : "";
    const changes = changeLines(line)
      .map((c) => `\n    ${c}`)
      .join("");
    return `- ${line.name}${size} x${line.quantity} — ${formatNaira(Number(line.price) * Number(line.quantity))}${changes}${note}`;
  });
}

function customerEmail(order: EmailOrder) {
  const info = order.customer_info ?? {};
  const first = (info.fullName ?? "").trim().split(/\s+/)[0] || "there";
  const ref = orderRef(order.id);
  const html = shell(
    `Thank you, ${esc(first)} — your order is confirmed`,
    `
      <p style="color:${MUTED};font-size:14px;margin:0 0 18px;">Order <strong style="color:${FOREST};">${ref}</strong> · paid</p>
      <table role="presentation" width="100%" style="border-collapse:collapse;">${linesHtml(order.order_items)}</table>
      ${totalsHtml(order)}
      ${info.address ? `<p style="margin:20px 0 0;font-size:13px;color:${MUTED};"><strong style="color:${FOREST};">Delivering to:</strong> ${esc(info.address)}</p>` : ""}
      <div style="margin-top:22px;padding:14px 16px;background:${IVORY};border-radius:10px;font-size:13px;color:${FOREST};line-height:1.6;">
        <strong>What happens next</strong><br />
        We check every item, pack your box and dispatch it to you in Abuja.
      </div>
      <p style="margin:22px 0 0;font-size:13px;color:${MUTED};line-height:1.6;">
        Questions? Reply to <a href="mailto:${SUPPORT_EMAIL}" style="color:${FOREST};">${SUPPORT_EMAIL}</a>
        or <a href="${whatsappUrl(`Hi Green Pack Delight, about order ${ref}…`)}" style="color:${FOREST};">WhatsApp ${WHATSAPP_DISPLAY}</a>.
        You can also see this order in <a href="${siteUrl("/profile")}" style="color:${FOREST};">your account</a>.
      </p>`
  );
  const text = [
    `Thank you, ${first} — your Green Pack Delight order ${ref} is confirmed and paid.`,
    "",
    ...textLines(order),
    "",
    `Subtotal: ${formatNaira(Number(order.subtotal ?? 0))}`,
    `Delivery: ${formatNaira(Number(order.delivery_fee ?? 0))}`,
    `Total paid: ${formatNaira(Number(order.total_amount))}`,
    info.address ? `Delivering to: ${info.address}` : "",
    "",
    "We check every item, pack your box and dispatch it to you in Abuja.",
    `Questions? ${SUPPORT_EMAIL} · WhatsApp ${WHATSAPP_DISPLAY}`,
  ]
    .filter((l) => l !== undefined)
    .join("\n");
  return { subject: `Your Green Pack Delight order ${ref} is confirmed`, html, text };
}

function staffEmail(order: EmailOrder) {
  const info = order.customer_info ?? {};
  const ref = orderRef(order.id);
  const slip = adminUrl(`/admin/orders/${order.id}`);
  const html = shell(
    `New paid order ${ref}`,
    `
      <p style="color:${MUTED};font-size:14px;margin:0 0 18px;">Pack and dispatch. The gift notes go on the cards in the box.</p>
      <table role="presentation" width="100%" style="border-collapse:collapse;">${linesHtml(order.order_items)}</table>
      ${totalsHtml(order)}
      <div style="margin-top:20px;font-size:13px;color:${FOREST};line-height:1.7;">
        <strong>Customer:</strong> ${esc(info.fullName)}<br />
        <strong>Phone:</strong> ${esc(info.phone)}<br />
        <strong>Email:</strong> ${esc(info.email)}<br />
        <strong>Address:</strong> ${esc(info.address)}<br />
        ${info.message ? `<strong>Delivery note:</strong> ${esc(info.message)}<br />` : ""}
      </div>
      <p style="margin:22px 0 0;"><a href="${slip}" style="display:inline-block;background:${FOREST};color:${IVORY};padding:12px 18px;border-radius:999px;text-decoration:none;font-size:14px;">Open the packing slip</a></p>`
  );
  const text = [
    `New paid order ${ref}`,
    "",
    ...textLines(order),
    "",
    `Total paid: ${formatNaira(Number(order.total_amount))}`,
    `Customer: ${info.fullName ?? ""} · ${info.phone ?? ""} · ${info.email ?? ""}`,
    `Address: ${info.address ?? ""}`,
    info.message ? `Delivery note: ${info.message}` : "",
    `Packing slip: ${slip}`,
  ].join("\n");
  return { subject: `New order ${ref} — ${order.order_items.map((l) => l.name).join(", ")}`, html, text };
}

/** Send both emails for a just-paid order. Logs and swallows every failure. */
export async function sendOrderPaidEmails(orderId: string): Promise<void> {
  try {
    const read = (lineColumns: string) =>
      createAdminClient()
        .from("orders")
        .select(`id, created_at, subtotal, delivery_fee, total_amount, customer_info, order_items(${lineColumns})`)
        .eq("id", orderId)
        .single();
    const base = "item_type, name, option_label, quantity, price, gift_note";
    let { data, error } = await read(`${base}, customisation`);
    // Before migration 027 the column doesn't exist; the email still goes out.
    if (error?.code === "42703" || error?.code === "PGRST204") ({ data, error } = await read(base));
    if (error || !data) throw error ?? new Error("order not found");
    const order = data as unknown as EmailOrder;

    const sends: Promise<boolean>[] = [];
    const to = order.customer_info?.email?.trim();
    if (to) sends.push(sendTransactionalEmail({ to, ...customerEmail(order) }));

    const staff = process.env.ORDERS_NOTIFY_EMAIL?.trim() || SUPPORT_EMAIL;
    sends.push(sendTransactionalEmail({ to: staff, ...staffEmail(order) }));

    const results = await Promise.allSettled(sends);
    results.forEach((r) => {
      if (r.status === "rejected" || r.value === false) {
        console.error("[order-emails] an order email was not delivered", { orderId, result: r });
      }
    });
  } catch (err) {
    console.error("[order-emails] could not prepare order emails", { orderId, err });
  }
}
