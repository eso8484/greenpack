/**
 * Termii SMS utility — Nigerian SMS API for courier notifications.
 * Docs: https://developers.termii.com
 */

import { courierUrl } from "@/lib/hosts";

const TERMII_BASE_URL = "https://api.ng.termii.com/api";
const TERMII_SENDER_ID = "GreenPack";

export async function sendSMS(to: string, message: string): Promise<void> {
  const apiKey = process.env.TERMII_API_KEY;

  if (!apiKey || apiKey === "your_termii_api_key") {
    console.log(`[SMS Mock] To: ${to} | Message: ${message}`);
    return;
  }

  // Normalize Nigerian phone number to international format
  const normalized = normalizePhone(to);

  const payload = {
    to: normalized,
    from: TERMII_SENDER_ID,
    sms: message,
    type: "plain",
    api_key: apiKey,
    channel: "generic",
  };

  const res = await fetch(`${TERMII_BASE_URL}/sms/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error(`Termii SMS failed: ${err}`);
  }
}

export async function notifyCouriersOfJob(
  jobId: string,
  courierPhones: string[]
): Promise<void> {
  // The couriers' own hub, not the storefront path. Building it from
  // courierUrl() keeps the link correct locally and in production, and points
  // at the clean `/dashboard` rather than the /courier/* route the hub hides.
  const message = `GreenPack: New delivery job available! Job #${jobId.slice(0, 8).toUpperCase()}. Log in to accept: ${courierUrl("/dashboard")}`;
  await Promise.all(courierPhones.map((phone) => sendSMS(phone, message)));
}

export async function notifyCustomerCourierAssigned(
  customerPhone: string,
  courierName: string,
  courierPhone: string
): Promise<void> {
  const message = `GreenPack: Your courier ${courierName} (${courierPhone}) is on the way to pick up your item. Track your delivery at greenpackdelight.com`;
  await sendSMS(customerPhone, message);
}

export async function notifyVendorItemArrived(
  vendorPhone: string,
  orderRef: string
): Promise<void> {
  const message = `GreenPack: A courier has arrived with order #${orderRef}. Please hand over the item. Thank you!`;
  await sendSMS(vendorPhone, message);
}

export async function notifyCustomerDeliveryComplete(
  customerPhone: string,
  orderRef: string
): Promise<void> {
  const message = `GreenPack: Your order #${orderRef} has been delivered successfully. We hope you're satisfied! Rate your experience at greenpackdelight.com`;
  await sendSMS(customerPhone, message);
}

// === FOODSTUFF & MARKET SHOPPER NOTIFICATIONS ===

export async function notifyFoodstuffOrderConfirmed(
  customerPhone: string,
  orderRef: string
): Promise<void> {
  const message = `GreenPack: Market order #${orderRef} confirmed! We are assigning your personal shopper in Abuja. Track progress: greenpackdelight.com/foodstuff/order/${orderRef}`;
  await sendSMS(customerPhone, message);
}

export async function notifyFoodstuffShopperAssigned(
  customerPhone: string,
  shopperName: string,
  marketName: string,
  orderRef: string
): Promise<void> {
  const message = `GreenPack: Your personal shopper ${shopperName} is assigned and heading to ${marketName} for order #${orderRef}.`;
  await sendSMS(customerPhone, message);
}

export async function notifyFoodstuffShoppingStarted(
  customerPhone: string,
  shopperName: string,
  marketName: string
): Promise<void> {
  const message = `GreenPack: ${shopperName} has arrived at ${marketName} and is selecting your fresh items now.`;
  await sendSMS(customerPhone, message);
}

export async function notifyFoodstuffReceiptUploaded(
  customerPhone: string,
  orderRef: string,
  actualAmount: number,
  refundAmount?: number
): Promise<void> {
  const refundNote = refundAmount && refundAmount > 0 ? ` ₦${refundAmount.toLocaleString()} will be refunded to you.` : "";
  const message = `GreenPack: Shopping done for #${orderRef}! Official receipt (₦${actualAmount.toLocaleString()}) and produce photos uploaded.${refundNote} Rider is en route. View: greenpackdelight.com/foodstuff/order/${orderRef}`;
  await sendSMS(customerPhone, message);
}

export async function notifyFoodstuffRiderApproaching(
  customerPhone: string,
  riderName: string,
  riderPhone: string
): Promise<void> {
  const message = `GreenPack: Rider ${riderName} is arriving at your address in approx. 15 minutes. Phone: ${riderPhone}`;
  await sendSMS(customerPhone, message);
}

export async function notifyFoodstuffDelivered(
  customerPhone: string,
  orderRef: string,
  refundAmount?: number
): Promise<void> {
  const refundNote = refundAmount && refundAmount > 0 ? ` Price adjustment refund of ₦${refundAmount.toLocaleString()} credited.` : "";
  const message = `GreenPack: Order #${orderRef} delivered!${refundNote} Thank you for shopping with GreenPack Fresh.`;
  await sendSMS(customerPhone, message);
}

function normalizePhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("0") && cleaned.length === 11) {
    return "234" + cleaned.slice(1);
  }
  if (cleaned.startsWith("234")) return cleaned;
  return cleaned;
}
