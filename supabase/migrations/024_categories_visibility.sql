-- ============================================================================
-- 024_categories_visibility.sql
--
-- Foodstuff-only mode (build prompt §13): one switch per category, and an audit
-- trail for flipping it.
--
--   categories        — the marketplace taxonomy as rows, so visibility can be
--                       changed from /admin/categories without a code change.
--                       Names, icons and groups still render from
--                       src/lib/data/categories.ts; this table owns only what the
--                       admin can change: `is_visible`.
--   admin_audit_log   — who changed what, when, from what to what. Written by the
--                       server after an admin action; nobody else can write it.
--
-- `is_visible` is honoured while the app runs with FOODSTUFF_ONLY on (the
-- default — see src/lib/storefront-mode.ts). Foodstuff starts visible, the other
-- 45 hidden. Turning FOODSTUFF_ONLY off restores the whole marketplace without
-- touching a row: nothing here is deleted, ever.
--
-- Re-runnable: every statement is IF NOT EXISTS / ON CONFLICT DO NOTHING, so a
-- second run never resets a toggle an admin has already changed.
-- ============================================================================

create table if not exists public.categories (
  id          text primary key,
  slug        text not null unique,
  name        text not null,
  group_id    text,
  is_visible  boolean not null default false,
  sort_order  int not null default 0,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles(id) on delete set null
);

comment on table public.categories is
  'Marketplace categories as rows. is_visible is the public switch honoured in Foodstuff-only mode; names and icons render from code.';
comment on column public.categories.is_visible is
  'While FOODSTUFF_ONLY is on, a hidden category''s shops, products and services are excluded from every public read. Default false; Foodstuff seeds true.';

alter table public.categories enable row level security;

-- The public may read exactly the visible rows — which is also the one query the
-- storefront needs (src/lib/catalog-visibility.ts). Hidden rows, and every
-- write, go through the service role behind requireAdmin().
drop policy if exists "categories_public_read_visible" on public.categories;
create policy "categories_public_read_visible"
  on public.categories for select
  using (is_visible = true);

create table if not exists public.admin_audit_log (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references public.profiles(id) on delete set null,
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  before       jsonb,
  after        jsonb,
  created_at   timestamptz not null default now()
);

comment on table public.admin_audit_log is
  'Append-only trail of admin changes (category visibility, package catalogue, order status). Server-written only.';

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_log_entity_idx
  on public.admin_audit_log (entity_type, entity_id, created_at desc);

-- RLS on with NO policies: nothing client-side reads or writes the trail. An
-- INSERT policy would be a standing channel to forge history; every write goes
-- through createAdminClient() after the admin check.
alter table public.admin_audit_log enable row level security;

-- ── Seed: Foodstuff visible, the 45 marketplace categories hidden ────────────
-- Generated from src/lib/data/categories.ts — keep the two in step.
insert into public.categories (id, slug, name, group_id, is_visible, sort_order) values
  ('foodstuff', 'foodstuff', 'Foodstuff', null, true, 0),
  ('cat-1', 'laundry', 'Laundry & Dry Cleaning', 'grp-home-trades', false, 10),
  ('cat-2', 'barbershop-salon', 'Barbershop & Salon', 'grp-fashion-beauty', false, 20),
  ('cat-3', 'phone-repair', 'Phone & Tech Repair', 'grp-tech-electronics', false, 30),
  ('cat-4', 'fashion', 'Fashion & Clothing', 'grp-fashion-beauty', false, 40),
  ('cat-5', 'food', 'Food & Restaurant', 'grp-food-groceries', false, 50),
  ('cat-6', 'home-services', 'Home Services', 'grp-home-trades', false, 60),
  ('cat-7', 'electronics', 'Electronics & Gadgets', 'grp-tech-electronics', false, 70),
  ('cat-8', 'health-beauty', 'Health & Beauty', 'grp-fashion-beauty', false, 80),
  ('cat-9', 'auto-repair', 'Mechanics & Auto Repair', 'grp-auto-transport', false, 90),
  ('cat-10', 'cleaning-fumigation', 'Cleaning & Fumigation', 'grp-home-trades', false, 100),
  ('cat-11', 'catering-baking', 'Catering & Baking', 'grp-food-groceries', false, 110),
  ('cat-12', 'groceries', 'Groceries & Provisions', 'grp-food-groceries', false, 120),
  ('cat-13', 'events-rentals', 'Event Planning & Rentals', 'grp-events-creative', false, 130),
  ('cat-14', 'construction', 'Building & Construction', 'grp-building-property', false, 140),
  ('cat-15', 'power-solutions', 'Generator & Solar Power', 'grp-home-trades', false, 150),
  ('cat-16', 'real-estate', 'Real Estate & Property', 'grp-building-property', false, 160),
  ('cat-43', 'plumbers', 'Plumbers & Plumbing Services', 'grp-home-trades', false, 170),
  ('cat-44', 'electricians', 'Electricians & Electrical Services', 'grp-home-trades', false, 180),
  ('cat-45', 'technicians', 'Technicians & Appliance Repair', 'grp-home-trades', false, 190),
  ('cat-17', 'building-materials', 'Building Materials', 'grp-building-property', false, 200),
  ('cat-18', 'welding-metal', 'Welding & Metal Works', 'grp-building-property', false, 210),
  ('cat-19', 'furniture-decor', 'Furniture & Home Decor', 'grp-building-property', false, 220),
  ('cat-20', 'water-supply', 'Water Supply & Borehole', 'grp-home-trades', false, 230),
  ('cat-21', 'gas-fuel', 'Gas & Cooking Fuel', 'grp-home-trades', false, 240),
  ('cat-22', 'security', 'Security & Safety Services', 'grp-home-trades', false, 250),
  ('cat-23', 'car-wash', 'Car Wash & Detailing', 'grp-auto-transport', false, 260),
  ('cat-24', 'drinks', 'Drinks & Beverages', 'grp-food-groceries', false, 270),
  ('cat-25', 'agriculture', 'Agriculture & Farm Produce', 'grp-food-groceries', false, 280),
  ('cat-26', 'pharmacy', 'Pharmacy & Medical Supplies', 'grp-health-lifestyle', false, 290),
  ('cat-27', 'fitness', 'Fitness & Wellness', 'grp-health-lifestyle', false, 300),
  ('cat-28', 'fabrics', 'Fabrics & Textiles', 'grp-fashion-beauty', false, 310),
  ('cat-29', 'jewelry', 'Jewelry & Accessories', 'grp-fashion-beauty', false, 320),
  ('cat-30', 'cosmetics', 'Cosmetics & Beauty Supplies', 'grp-fashion-beauty', false, 330),
  ('cat-31', 'shoe-repair', 'Shoe Repair & Leather Works', 'grp-fashion-beauty', false, 340),
  ('cat-32', 'professional-services', 'Professional & Legal Services', 'grp-professional-business', false, 350),
  ('cat-33', 'education', 'Education & Training', 'grp-professional-business', false, 360),
  ('cat-34', 'printing-branding', 'Printing & Branding', 'grp-events-creative', false, 370),
  ('cat-35', 'cyber-cafe', 'Cyber Café & Business Centre', 'grp-tech-electronics', false, 380),
  ('cat-36', 'photography', 'Photography & Videography', 'grp-events-creative', false, 390),
  ('cat-37', 'travel-tours', 'Travel & Tours', 'grp-auto-transport', false, 400),
  ('cat-38', 'logistics', 'Logistics & Haulage', 'grp-auto-transport', false, 410),
  ('cat-39', 'kids-baby', 'Kids & Baby Care', 'grp-health-lifestyle', false, 420),
  ('cat-40', 'pets-vet', 'Pets & Veterinary', 'grp-health-lifestyle', false, 430),
  ('cat-41', 'books-stationery', 'Books & Stationery', 'grp-professional-business', false, 440),
  ('cat-42', 'entertainment', 'Music & Entertainment', 'grp-events-creative', false, 450)
on conflict (id) do nothing;
