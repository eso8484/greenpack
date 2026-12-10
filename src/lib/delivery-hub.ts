/**
 * Where package orders ship from — server-only.
 *
 * Marketplace orders priced delivery from the *shop's* coordinates. Packages
 * have no shop: Green Pack Delight packs and dispatches them, so delivery is
 * priced from its packing hub with the same formula (`calculateDeliveryFee` —
 * ₦2,000 base + ₦500/km, capped at ₦5,000) and the same Abuja-only rule. The
 * brief keeps "delivery areas … as they are"; only the origin changed.
 *
 * Set the real hub with GPD_HUB_LAT / GPD_HUB_LNG / GPD_HUB_ADDRESS. The default
 * is central Abuja (Central Business District) so fees are sensible before the
 * owner configures it — it is a placeholder, not the business address.
 */
import { calculateDeliveryFee, haversineKm } from "@/lib/utils";
import { SELLER_NAME } from "@/lib/storefront-mode";
import { WHATSAPP_TEL } from "@/lib/constants";

function envNumber(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value !== 0 ? value : fallback;
}

export function deliveryHub() {
  return {
    name: SELLER_NAME,
    address: process.env.GPD_HUB_ADDRESS?.trim() || "Green Pack Delight packing hub, Abuja",
    lat: envNumber("GPD_HUB_LAT", 9.0579),
    lng: envNumber("GPD_HUB_LNG", 7.4951),
    phone: process.env.GPD_HUB_PHONE?.trim() || WHATSAPP_TEL,
  };
}

/**
 * Beyond this many kilometres from the hub an address is outside the FCT, and
 * delivery is refused. The whole territory fits comfortably inside it; Lagos,
 * Kaduna or Lokoja do not. Checked on the server, so a hand-built request
 * cannot buy a ₦5,000-capped delivery to another state.
 */
export const DELIVERY_RADIUS_KM = 60;

export const OUTSIDE_AREA_MESSAGE = "We deliver within Abuja (FCT) only for now.";

export type PackageDeliveryQuote =
  | { ok: true; distanceKm: number; fee: number }
  | { ok: false; distanceKm: number; reason: string };

export function quotePackageDelivery(customerLat: number, customerLng: number): PackageDeliveryQuote {
  const hub = deliveryHub();
  const distanceKm = Math.round(haversineKm(hub.lat, hub.lng, customerLat, customerLng) * 100) / 100;
  if (!Number.isFinite(distanceKm)) {
    return { ok: false, distanceKm: 0, reason: "We couldn't read that address. Please pick it again." };
  }
  if (distanceKm > DELIVERY_RADIUS_KM) {
    return { ok: false, distanceKm, reason: OUTSIDE_AREA_MESSAGE };
  }
  return { ok: true, distanceKm, fee: calculateDeliveryFee(distanceKm) };
}
