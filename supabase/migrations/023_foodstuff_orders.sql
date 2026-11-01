-- ============================================================================
-- 023_foodstuff_orders.sql
-- GreenPack Fresh (Foodstuff Shop-and-Deliver in Abuja)
--
-- Tables:
-- 1. foodstuff_baskets: Curated ready-made baskets (Family, Soup, Student, Festive)
-- 2. foodstuff_orders: Concierge market orders, shopping lists, receipts & payouts
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Curated Baskets Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.foodstuff_baskets (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  badge text,
  subtitle text NOT NULL,
  description text NOT NULL,
  category text NOT NULL CHECK (category IN ('family', 'soup', 'student', 'festive')),
  servings text NOT NULL,
  estimated_goods_cost integer NOT NULL,
  default_market_id text NOT NULL DEFAULT 'wuse-market',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  image_url text NOT NULL,
  is_popular boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.foodstuff_baskets IS
  'Curated market shopping bundles with standardized items and baseline price estimates.';

-- ---------------------------------------------------------------------------
-- 2. Foodstuff Orders Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.foodstuff_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_reference text UNIQUE NOT NULL,
  customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text,
  order_type text NOT NULL CHECK (order_type IN ('basket', 'custom_list', 'standing_order')),
  basket_id text REFERENCES public.foodstuff_baskets(id) ON DELETE SET NULL,
  basket_name text,
  shopping_list jsonb NOT NULL DEFAULT '[]'::jsonb,
  market_id text NOT NULL,
  market_name text NOT NULL,
  delivery_district_id text NOT NULL,
  delivery_district_name text NOT NULL,
  delivery_address text NOT NULL,
  delivery_window text NOT NULL,
  distance_km numeric NOT NULL DEFAULT 5.0,
  heavy_items_count integer NOT NULL DEFAULT 0,
  special_instructions text,

  -- Financial breakdown: goodsCost, shoppingFee, deliveryFee, serviceFee,
  -- extrasTotal, totalFees, customerTotal, actualGoodsCost, priceVariance, refundAmount
  pricing jsonb NOT NULL,

  -- Shopper / Courier
  shopper_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  shopper_name text,
  shopper_phone text,

  -- Rider Payout: deliveryPay, shoppingCut, heavyShare, totalRiderPay
  rider_payout jsonb NOT NULL,

  -- Verification Proof Assets
  receipt_photo_url text,
  goods_photos jsonb NOT NULL DEFAULT '[]'::jsonb,

  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'assigned', 'shopping', 'goods_verified', 'in_transit', 'delivered', 'cancelled')),

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  shopping_started_at timestamptz,
  shopping_completed_at timestamptz,
  delivered_at timestamptz
);

COMMENT ON TABLE public.foodstuff_orders IS
  'Market shopping and delivery order ledger including paper receipt verification and price variance reconciliation.';

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_foodstuff_orders_status
  ON public.foodstuff_orders (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_foodstuff_orders_customer
  ON public.foodstuff_orders (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_foodstuff_orders_shopper
  ON public.foodstuff_orders (shopper_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_foodstuff_orders_market
  ON public.foodstuff_orders (market_id, status);

CREATE INDEX IF NOT EXISTS idx_foodstuff_orders_ref
  ON public.foodstuff_orders (order_reference);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

ALTER TABLE public.foodstuff_baskets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.foodstuff_orders ENABLE ROW LEVEL SECURITY;

-- Baskets: publicly readable
DROP POLICY IF EXISTS "Public can view active foodstuff baskets" ON public.foodstuff_baskets;
CREATE POLICY "Public can view active foodstuff baskets"
  ON public.foodstuff_baskets
  FOR SELECT
  USING (is_active = true);

-- Orders: Customer can read their own orders
DROP POLICY IF EXISTS "Customers can view their own foodstuff orders" ON public.foodstuff_orders;
CREATE POLICY "Customers can view their own foodstuff orders"
  ON public.foodstuff_orders
  FOR SELECT
  USING (
    customer_id = auth.uid()
    OR auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- Orders: Couriers can read available (pending) and their assigned jobs
DROP POLICY IF EXISTS "Couriers can view pending and assigned foodstuff jobs" ON public.foodstuff_orders;
CREATE POLICY "Couriers can view pending and assigned foodstuff jobs"
  ON public.foodstuff_orders
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('courier', 'admin')
    )
  );

-- Orders: Couriers can update orders assigned to them
DROP POLICY IF EXISTS "Couriers can update their assigned foodstuff jobs" ON public.foodstuff_orders;
CREATE POLICY "Couriers can update their assigned foodstuff jobs"
  ON public.foodstuff_orders
  FOR UPDATE
  USING (
    shopper_id = auth.uid()
    OR (status = 'pending' AND EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'courier'
    ))
    OR EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );
