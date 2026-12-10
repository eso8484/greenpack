// === CATEGORY ===
// The taxonomy is two levels: a handful of `CategoryGroup`s, each owning a set
// of `Category` leaves. Only the leaf carries a `shopCount`, and only the leaf
// id is ever stored on a shop — the grouping is a view concern.
export interface CategoryGroup {
  id: string;
  name: string;
  /** Must stay disjoint from every `Category.slug` — see `categories.ts`. */
  slug: string;
  icon: string;
  description: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
  description: string;
  shopCount: number;
  groupId: string;
}

// === SHOP / VENDOR ===
export interface Shop {
  id: string;
  name: string;
  slug: string;
  description: string;
  shortDescription: string;
  categoryId: string;
  categoryName: string;
  owner: string;
  rating: number;
  reviewCount: number;
  location: {
    address: string;
    city: string;
    state: string;
    lat?: number;
    lng?: number;
  };
  flutterwave_subaccount_id?: string | null;
  settlement_bank_code?: string | null;
  settlement_account_number?: string | null;
  settlement_account_name?: string | null;
  contact: {
    phone: string;
    email: string;
    whatsapp?: string;
  };
  hours: {
    open: string;
    close: string;
    days: string;
  };
  images: {
    thumbnail: string;
    banner: string;
    gallery: string[];
  };
  video: {
    url: string;
    thumbnail: string;
  };
  tags: string[];
  isVerified: boolean;
  isFeatured: boolean;
  /**
   * The elite tier — leads the homepage's promoted list and wears the "Elite
   * Partner" pill. Set only by admin approval of an elite application; a vendor
   * cannot write it (see the guard trigger in 018_elite_vendors.sql). It is
   * placement, not a judgement: an elite shop keeps every section and search
   * result a non-elite one has, it just also leads the promoted list.
   */
  isElite: boolean;
  createdAt: string;
}

// === SERVICE ===
export type ServiceType = "in_home" | "pickup_return" | "in_store";

export interface Service {
  id: string;
  shopId: string;
  name: string;
  description: string;
  price: number;
  priceType: "fixed" | "starting_from" | "per_hour" | "negotiable";
  duration?: string;
  categoryId: string;
  image?: string;
  gallery?: string[];
  isAvailable: boolean;
  service_type?: ServiceType;
}

// === PRODUCT ===
export interface Product {
  id: string;
  shopId: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  image: string;
  gallery?: string[];
  categoryId: string;
  inStock: boolean;
  quantity?: number;
}

// === REVIEW ===
export interface Review {
  id: string;
  shopId: string;
  customerName: string;
  customerAvatar?: string;
  rating: number;
  comment: string;
  date: string;
}

// === CART ===
export type CartItemType = "product" | "service" | "package";

export interface CartItem {
  /**
   * Line id. For products and services it is the row's uuid; for a package it
   * is `pkg:<packageId>:<optionId>`, so adding the same size twice merges into
   * one line rather than duplicating it — plus `:<signature>` for a customised
   * box, so only identical boxes merge.
   */
  id: string;
  type: CartItemType;
  /** Empty for a package — Green Pack Delight is the seller, not a shop. */
  shopId: string;
  shopName: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  notes?: string;
  // ── Package lines only ──────────────────────────────────────────────────
  packageId?: string;
  optionId?: string;
  /** "Single", "Student", "Standard" — printed on the order and packing slip. */
  optionLabel?: string;
  packageSlug?: string;
  packageCategory?: import("./packages").PackageCategory;
  /** Printed on the card that goes in the box. */
  giftNote?: string;
  /**
   * A customised box (migration 027): the server-priced snapshot of what the
   * customer changed. `price` already includes its surcharge; the line id
   * carries a signature of it, so two different boxes never merge.
   */
  customisation?: import("./packages").PackageCustomisation;
  /** The package size's own price, before any changes — for "₦X + changes". */
  basePriceNgn?: number;
  /** Set when the shopping assistant recommended this line (conversion tracking). */
  aiRequestId?: string;
}

// === CHECKOUT ===
export interface CustomerInfo {
  fullName: string;
  email: string;
  phone: string;
  address?: string;
  message?: string;
  lat?: number;
  lng?: number;
}

// === SEARCH & FILTER ===
export interface SearchFilters {
  query: string;
  /**
   * The member ids of the active category scope — one id for a leaf, all of a
   * group's leaves for a group. Null when browsing unfiltered.
   */
  categoryIds: string[] | null;
  sortBy: "relevance" | "rating" | "price_low" | "price_high" | "newest";
  verifiedOnly: boolean;
}

// === SELLER ===
export interface SellerUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  shopId?: string;
  avatar?: string;
}

export interface DashboardStats {
  totalViews: number;
  totalOrders: number;
  revenue: number;
  averageRating: number;
}

// === AUTH / PROFILE ===
export type UserRole = "customer" | "vendor" | "courier" | "admin";

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  date_of_birth: string | null;
  email_verified: boolean;
  phone_verified: boolean;
  terms_accepted: boolean;
  terms_accepted_at: string | null;
  created_at: string;
  updated_at: string;
}

// === ORDER ===
export type OrderStatus = "pending" | "confirmed" | "processing" | "ready" | "completed" | "cancelled";
export type PaymentStatus = "unpaid" | "paid" | "refunded";
// Keep `paystack` only so historical order records remain readable. New orders
// and all active payment routes use Flutterwave.
export type PaymentProvider = "paystack" | "flutterwave";

export interface Order {
  id: string;
  customer_id: string | null;
  status: OrderStatus;
  total_amount: number;
  subtotal?: number;
  delivery_fee?: number;
  platform_fee?: number;
  vendor_payout?: number;
  courier_payout?: number;
  courier_paid_at?: string | null;
  delivery_distance_km?: number | null;
  customer_info: CustomerInfo;
  needs_delivery: boolean;
  payment_status: PaymentStatus;
  payment_provider?: PaymentProvider | null;
  payment_reference?: string | null;
  payment_currency?: string;
  payment_verified_at?: string | null;
  payment_metadata?: Record<string, unknown>;
  notes?: string;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
}

export interface OrderItem {
  id: string;
  order_id: string;
  /** Null on a package line — packages are sold by Green Pack Delight itself. */
  shop_id: string | null;
  item_type: "product" | "service" | "package";
  item_id?: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  notes?: string;
  // Package lines (migration 025). Kept as text on the line, not only as ids,
  // so an order still reads correctly after a package is hidden or renamed.
  package_id?: string | null;
  package_option_id?: string | null;
  option_label?: string | null;
  gift_note?: string | null;
  /** What the customer changed in the box (migration 027), priced by the server. */
  customisation?: import("./packages").PackageCustomisation | null;
  ai_request_id?: string | null;
}

// === COURIER & DELIVERY ===
export type VehicleType = "bike" | "car" | "bicycle";
export type DeliveryStatus = "pending" | "assigned" | "picking_up" | "at_shop" | "returning" | "delivered" | "cancelled";

export interface Courier {
  id: string;
  vehicle_type: VehicleType;
  application_status?: "pending" | "approved" | "rejected";
  is_verified: boolean;
  is_available: boolean;
  rating: number;
  total_deliveries: number;
  current_lat?: number;
  current_lng?: number;
  nin?: string;
  guarantor_name?: string;
  guarantor_phone?: string;
  area_of_operation?: string;
  availability_hours?: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  review_note?: string | null;
}

export interface Delivery {
  id: string;
  order_id: string;
  courier_id?: string;
  status: DeliveryStatus;
  pickup_address: {
    address: string;
    city?: string;
    instructions?: string;
    lat?: number;
    lng?: number;
    name?: string;
    phone?: string;
  };
  shop_address?: {
    address: string;
    city?: string;
    lat?: number;
    lng?: number;
    name?: string;
    phone?: string;
  };
  delivery_address: {
    address: string;
    city?: string;
    instructions?: string;
    lat?: number;
    lng?: number;
    name?: string;
    phone?: string;
  };
  courier_fee: number;
  items_description?: string;
  special_instructions?: string;
  pickup_time?: string;
  estimated_return_time?: string;
  completed_at?: string;
  created_at: string;
}

// === NOTIFICATION ===
export type NotificationType = "info" | "order" | "delivery" | "review" | "system";

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  is_read: boolean;
  metadata?: Record<string, unknown>;
  created_at: string;
}

// === FOODSTUFF & MARKET SHOPPER (GREENPACK FRESH) ===
export * from "./foodstuff";


// === FAQ / HELP CENTER ===
export interface FAQCategory {
  id: string;
  name: string;
  description: string;
  icon: string;
  slug: string;
}

export interface FAQItem {
  id: string;
  categoryId: string;
  question: string;
  answer: string;
  keywords: string[];
}

// === SUPPORT ===
export type SupportTicketStatus = "open" | "queued" | "assigned" | "resolved" | "closed";
export type SupportChannel = "web_chat" | "whatsapp" | "email" | "phone";
export type SupportPriority = "low" | "normal" | "high" | "urgent";
export type SupportMessageSender = "customer" | "assistant" | "agent" | "system";

export interface SupportTicket {
  id: string;
  customer_id: string;
  order_id?: string | null;
  status: SupportTicketStatus;
  channel: SupportChannel;
  priority: SupportPriority;
  issue_summary: string;
  assigned_agent_name?: string | null;
  metadata?: Record<string, unknown>;
  assigned_at?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupportMessage {
  id: string;
  ticket_id: string;
  sender_type: SupportMessageSender;
  sender_id?: string | null;
  message: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

// === FOOD PACKAGES (single-seller store) ===
export * from "./packages";
