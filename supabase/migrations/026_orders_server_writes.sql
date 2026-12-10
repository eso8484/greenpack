-- ============================================================================
-- 026_orders_server_writes.sql
--
-- Orders and their lines are written by the server, and only by the server.
--
-- Before this migration a signed-in customer could go around the API entirely.
-- With the public anon key and their own session token they could, straight
-- through PostgREST:
--
--   * INSERT an order with any total_amount and any payment_status
--     (policy orders_insert_customer checked only customer_id = auth.uid());
--   * UPDATE every column of their own order — total_amount before paying it,
--     or payment_status = 'paid' without paying at all
--     (policy orders_update_vendor, no WITH CHECK, no column limits);
--   * INSERT order lines at any price into their own order
--     (policy order_items_insert).
--
-- The API already priced everything server-side; nothing stopped a client from
-- skipping the API. A paid-looking order lands in the admin packing queue.
--
-- After: anon and authenticated keep SELECT (RLS still scopes the rows: a
-- customer sees their own orders, a vendor the orders for their shop, an admin
-- everything). Every write goes through a route handler using the service role,
-- after that route's own checks:
--   POST /api/orders                       — creates orders and lines
--   PUT  /api/orders/[orderId]             — status changes (customer/vendor/admin)
--   POST /api/payments/flutterwave/*       — payment reference, verification
--   /api/admin/orders/*                    — staff status moves
--
-- Deploy order: ship the code that writes with the service role FIRST, then
-- apply this. The reverse leaves the live code unable to create orders.
-- Re-runnable.
-- ============================================================================

drop policy if exists "orders_insert_customer" on public.orders;
drop policy if exists "orders_update_vendor" on public.orders;
drop policy if exists "order_items_insert" on public.order_items;

-- Belt and braces: even a policy added later by mistake cannot open these,
-- because the roles no longer hold the privilege at all.
revoke insert, update, delete, truncate on public.orders from anon, authenticated;
revoke insert, update, delete, truncate on public.order_items from anon, authenticated;
