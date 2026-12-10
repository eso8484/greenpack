-- ============================================================================
-- 025_packages.sql
--
-- Simple Luxury Packages (build prompt §5): the store sells packages, not
-- shops' products. Three tables, the order-line columns that record them, and
-- the Soup package hidden — not deleted.
--
--   packages         — Student, Family, Large Family, and one per occasion.
--   package_options  — the size a customer picks (Student: Single / Student),
--                      and its naira price. A NULL price means "not priced yet":
--                      the package shows, but cannot be bought. The seed prices
--                      nothing — the owner sets every figure in /admin/packages.
--   package_items    — "What's inside", one row per line per option, grouped by
--                      `group_label` (Grains and staples, Proteins, …).
--
-- Order lines gain package_id, package_option_id, option_label and gift_note, so
-- the order, the confirmation email and the packing slip can all name the
-- package, its size and the card message. `shop_id` becomes nullable for package
-- lines only — Green Pack Delight sells them, not a shop — and a CHECK keeps it
-- required on every product and service line.
--
-- orders.idempotency_key makes "a double tap on pay never creates a duplicate
-- order" a database guarantee rather than a front-end hope.
--
-- Re-runnable: IF NOT EXISTS / ON CONFLICT DO NOTHING throughout, so a re-run
-- never overwrites prices or contents the owner has edited.
-- ============================================================================

-- ── packages ────────────────────────────────────────────────────────────────
create table if not exists public.packages (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique
                      check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name              text not null check (length(btrim(name)) between 1 and 120),
  category          text not null
                      check (category in ('student', 'family', 'large_family', 'occasional', 'soup')),
  occasion          text,
  short_promise     text not null default '',
  description       text not null default '',
  image_url         text,
  delivery_note     text,
  best_before_note  text,
  sort_order        int not null default 0,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.packages is
  'Food packages sold by Green Pack Delight. is_active=false hides a package everywhere public (pages, search, sitemap, cart) while keeping its data.';
comment on column public.packages.category is
  'The package kind (student, family, large_family, occasional, soup) — not the marketplace category, which is Foodstuff for every package.';

create index if not exists packages_active_sort_idx
  on public.packages (is_active, sort_order);

-- ── package_options ─────────────────────────────────────────────────────────
create table if not exists public.package_options (
  id          uuid primary key default gen_random_uuid(),
  package_id  uuid not null references public.packages(id) on delete cascade,
  label       text not null check (length(btrim(label)) between 1 and 60),
  serves      text,
  price_ngn   integer check (price_ngn is null or price_ngn > 0),
  is_default  boolean not null default false,
  is_active   boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Target of the composite FK below: an item may only point at an option of
  -- its own package.
  unique (id, package_id)
);

comment on column public.package_options.price_ngn is
  'Whole naira. NULL = not priced yet: shown as "Price coming soon", refused by the cart and by POST /api/orders.';

create index if not exists package_options_package_idx
  on public.package_options (package_id, sort_order);

-- One default size per package.
create unique index if not exists package_options_one_default
  on public.package_options (package_id) where is_default;

-- ── package_items ───────────────────────────────────────────────────────────
create table if not exists public.package_items (
  id             uuid primary key default gen_random_uuid(),
  package_id     uuid not null references public.packages(id) on delete cascade,
  option_id      uuid,
  group_label    text,
  item_name      text not null check (length(btrim(item_name)) between 1 and 120),
  quantity_text  text not null default '',
  sort_order     int not null default 0,
  created_at     timestamptz not null default now(),
  -- MATCH SIMPLE: a NULL option_id (a line shared by every size) skips the
  -- check; a non-NULL one must name an option of this same package.
  constraint package_items_option_same_package
    foreign key (option_id, package_id)
    references public.package_options (id, package_id)
    on delete cascade
);

comment on column public.package_items.option_id is
  'NULL = the line applies to every option. Otherwise the line belongs to that size only; a size with no line for an item simply does not include it.';

create index if not exists package_items_package_idx
  on public.package_items (package_id, option_id, sort_order);

-- ── Row Level Security ──────────────────────────────────────────────────────
-- The public reads active packages and their active options and lines. There
-- are no write policies at all: every write goes through the service role,
-- behind requireAdmin(), via admin_upsert_package() below.
alter table public.packages enable row level security;
alter table public.package_options enable row level security;
alter table public.package_items enable row level security;

drop policy if exists "packages_public_read_active" on public.packages;
create policy "packages_public_read_active"
  on public.packages for select
  using (is_active = true);

drop policy if exists "package_options_public_read_active" on public.package_options;
create policy "package_options_public_read_active"
  on public.package_options for select
  using (
    is_active = true
    and exists (select 1 from public.packages p where p.id = package_id and p.is_active = true)
  );

drop policy if exists "package_items_public_read_active" on public.package_items;
create policy "package_items_public_read_active"
  on public.package_items for select
  using (exists (select 1 from public.packages p where p.id = package_id and p.is_active = true));

-- ── Atomic admin save ───────────────────────────────────────────────────────
-- One call writes a package, its options and its full item list, or nothing.
-- Without it the editor's save is a delete followed by an insert over the
-- network, and a failure between the two leaves a package with no contents.
--
-- Called only by the service role (POST/PUT /api/admin/packages). EXECUTE is
-- revoked from everyone else: Supabase grants functions in `public` to anon and
-- authenticated by default, which would otherwise let any visitor rewrite the
-- catalogue through PostgREST.
create or replace function public.admin_upsert_package(
  p_package jsonb,
  p_options jsonb,
  p_items   jsonb
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id   uuid := coalesce(nullif(p_package->>'id', '')::uuid, gen_random_uuid());
  v_keep uuid[];
begin
  insert into public.packages as p (
    id, slug, name, category, occasion, short_promise, description, image_url,
    delivery_note, best_before_note, sort_order, is_active, updated_at
  ) values (
    v_id,
    p_package->>'slug',
    p_package->>'name',
    p_package->>'category',
    nullif(btrim(coalesce(p_package->>'occasion', '')), ''),
    coalesce(p_package->>'short_promise', ''),
    coalesce(p_package->>'description', ''),
    nullif(btrim(coalesce(p_package->>'image_url', '')), ''),
    nullif(btrim(coalesce(p_package->>'delivery_note', '')), ''),
    nullif(btrim(coalesce(p_package->>'best_before_note', '')), ''),
    coalesce((p_package->>'sort_order')::int, 0),
    coalesce((p_package->>'is_active')::boolean, true),
    now()
  )
  on conflict (id) do update set
    slug             = excluded.slug,
    name             = excluded.name,
    category         = excluded.category,
    occasion         = excluded.occasion,
    short_promise    = excluded.short_promise,
    description      = excluded.description,
    image_url        = excluded.image_url,
    delivery_note    = excluded.delivery_note,
    best_before_note = excluded.best_before_note,
    sort_order       = excluded.sort_order,
    is_active        = excluded.is_active,
    updated_at       = now();

  -- Options: clear the default first so moving it from one size to another
  -- never trips the one-default index mid-statement; drop the sizes that are
  -- no longer listed (past order lines keep their option_label text); then
  -- upsert. An id that already belongs to ANOTHER package is not hijacked —
  -- the conflict WHERE skips it, and the item FK below then fails loudly.
  update public.package_options set is_default = false where package_id = v_id;

  select coalesce(array_agg((o->>'id')::uuid), '{}')
    into v_keep
    from jsonb_array_elements(coalesce(p_options, '[]'::jsonb)) o
   where nullif(o->>'id', '') is not null;

  delete from public.package_options
   where package_id = v_id
     and not (id = any (v_keep));

  insert into public.package_options as po (
    id, package_id, label, serves, price_ngn, is_default, is_active, sort_order, updated_at
  )
  select
    coalesce(nullif(o->>'id', '')::uuid, gen_random_uuid()),
    v_id,
    btrim(o->>'label'),
    nullif(btrim(coalesce(o->>'serves', '')), ''),
    nullif(o->>'price_ngn', '')::int,
    coalesce((o->>'is_default')::boolean, false),
    coalesce((o->>'is_active')::boolean, true),
    coalesce((o->>'sort_order')::int, 0),
    now()
  from jsonb_array_elements(coalesce(p_options, '[]'::jsonb)) o
  on conflict (id) do update set
    label      = excluded.label,
    serves     = excluded.serves,
    price_ngn  = excluded.price_ngn,
    is_default = excluded.is_default,
    is_active  = excluded.is_active,
    sort_order = excluded.sort_order,
    updated_at = now()
  where po.package_id = v_id;

  -- Items: the editor always sends the whole list, so replace it.
  delete from public.package_items where package_id = v_id;

  insert into public.package_items (
    package_id, option_id, group_label, item_name, quantity_text, sort_order
  )
  select
    v_id,
    nullif(x->>'option_id', '')::uuid,
    nullif(btrim(coalesce(x->>'group_label', '')), ''),
    btrim(x->>'item_name'),
    btrim(coalesce(x->>'quantity_text', '')),
    coalesce((x->>'sort_order')::int, 0)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x
  where length(btrim(coalesce(x->>'item_name', ''))) > 0;

  return v_id;
end;
$$;

revoke all on function public.admin_upsert_package(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.admin_upsert_package(jsonb, jsonb, jsonb) to service_role;

-- ── Orders: package lines, gift notes, and an idempotency key ───────────────
alter table public.order_items alter column shop_id drop not null;

alter table public.order_items drop constraint if exists order_items_item_type_check;
alter table public.order_items
  add constraint order_items_item_type_check
  check (item_type in ('product', 'service', 'package'));

alter table public.order_items
  add column if not exists package_id uuid references public.packages(id) on delete set null,
  add column if not exists package_option_id uuid references public.package_options(id) on delete set null,
  add column if not exists option_label text,
  add column if not exists gift_note text;

alter table public.order_items drop constraint if exists order_items_gift_note_length;
alter table public.order_items
  add constraint order_items_gift_note_length
  check (gift_note is null or length(gift_note) <= 300);

-- Only a package line may omit its shop. Every existing row has a shop_id, so
-- this validates immediately.
alter table public.order_items drop constraint if exists order_items_shop_required;
alter table public.order_items
  add constraint order_items_shop_required
  check (item_type = 'package' or shop_id is not null);

comment on column public.order_items.option_label is
  'The size as the customer saw it ("Single", "Student", "Standard"). Text on purpose: it survives the option being renamed or deleted.';
comment on column public.order_items.gift_note is
  'Printed on the card in the box and on the packing slip. Max 300 characters.';

create index if not exists order_items_package_idx
  on public.order_items (package_id) where package_id is not null;

alter table public.orders add column if not exists idempotency_key uuid;

comment on column public.orders.idempotency_key is
  'Client-generated per checkout attempt. A repeat POST /api/orders with the same key returns the existing order instead of writing a second one.';

create unique index if not exists orders_customer_idempotency_key
  on public.orders (customer_id, idempotency_key)
  where idempotency_key is not null;

-- ── Soup: hidden everywhere, deleted nowhere (brief §1, §5) ─────────────────
-- The market-run baskets table only exists where migration 023 was applied.
do $$
begin
  if to_regclass('public.foodstuff_baskets') is not null then
    update public.foodstuff_baskets set is_active = false where category = 'soup';
  end if;
end;
$$;

-- ── Seed: the launch catalogue ──────────────────────────────────────────────
-- Generated from src/lib/data/packages.ts (the mock path) — keep the two in
-- step. Every price is NULL by design. The Soup package seeds is_active=false.
-- packages
insert into public.packages (id, slug, name, category, occasion, short_promise, description, image_url, delivery_note, best_before_note, sort_order, is_active) values
  ('5eed0000-0000-4000-8000-000000000001', 'student', 'Student Package', 'student', null, 'Everything one student needs for the month.', 'A month of everyday staples, breakfast and protein for one student — or shared by a room or flat. Packed in a neat box with a printed label, with an optional note card.', null, null, null, 10, true),
  ('5eed0000-0000-4000-8000-000000000002', 'family', 'Family Package', 'family', null, 'A full month of good food for the whole household.', 'The month''s staples, proteins, cooking essentials and breakfast for a household of four to five. Sealed items in a premium box, with a note card included.', null, null, null, 20, true),
  ('5eed0000-0000-4000-8000-000000000003', 'large-family', 'Large Family Package', 'large_family', null, 'Plenty for big households and extended families.', 'A generous month of food for eight to ten people. Sealed items in a premium double box, with a note card included.', null, null, null, 30, true),
  ('5eed0000-0000-4000-8000-000000000011', 'birthday', 'Birthday Package', 'occasional', 'Birthday', 'A box of treats to make the day.', 'Sweet treats, drinks and snacks for a birthday, gift-wrapped with ribbon and a handwritten card.', null, null, null, 110, true),
  ('5eed0000-0000-4000-8000-000000000012', 'festive-season', 'Festive Season Package', 'occasional', 'Festive Season', 'Stock the kitchen for the season''s feasts.', 'The festive staples, oil, seasonings, drinks and biscuits — gift-wrapped with ribbon and a handwritten card.', null, null, null, 120, true),
  ('5eed0000-0000-4000-8000-000000000013', 'wedding-and-naming', 'Wedding and Naming Package', 'occasional', 'Wedding and Naming', 'A generous gift for a new beginning.', 'Rice, sugar, milk, drinks, dates and treats to celebrate a wedding or a naming — gift-wrapped with ribbon and a handwritten card.', null, null, null, 130, true),
  ('5eed0000-0000-4000-8000-000000000014', 'thank-you', 'Thank You Package', 'occasional', 'Thank You', 'A thoughtful way to say thank you.', 'Tea, chocolate drink, honey, dates and something sweet — gift-wrapped with ribbon and a handwritten card.', null, null, null, 140, true),
  ('5eed0000-0000-4000-8000-000000000021', 'soup', 'Soup Package', 'soup', null, 'Everything for a rich pot of Nigerian soup.', 'Egusi, proteins, palm oil, leaves and seasonings for egusi, ogbono, afang or efo.', null, null, null, 900, false)
on conflict (id) do nothing;

-- options (every price NULL — set in /admin/packages)
insert into public.package_options (id, package_id, label, serves, price_ngn, is_default, is_active, sort_order) values
  ('5eed0001-0000-4000-8000-000000000001', '5eed0000-0000-4000-8000-000000000001', 'Single', '1 student · 30 days', null, true, true, 10),
  ('5eed0001-0000-4000-8000-000000000002', '5eed0000-0000-4000-8000-000000000001', 'Student', 'Shared by 2–3 students · 30 days', null, false, true, 20),
  ('5eed0001-0000-4000-8000-000000000003', '5eed0000-0000-4000-8000-000000000002', 'Standard', '4–5 people · 30 days', null, true, true, 10),
  ('5eed0001-0000-4000-8000-000000000004', '5eed0000-0000-4000-8000-000000000003', 'Standard', '8–10 people · 30 days', null, true, true, 10),
  ('5eed0001-0000-4000-8000-000000000011', '5eed0000-0000-4000-8000-000000000011', 'Standard', 'One gift box', null, true, true, 10),
  ('5eed0001-0000-4000-8000-000000000012', '5eed0000-0000-4000-8000-000000000012', 'Standard', 'One gift box', null, true, true, 10),
  ('5eed0001-0000-4000-8000-000000000013', '5eed0000-0000-4000-8000-000000000013', 'Standard', 'One gift box', null, true, true, 10),
  ('5eed0001-0000-4000-8000-000000000014', '5eed0000-0000-4000-8000-000000000014', 'Standard', 'One gift box', null, true, true, 10),
  ('5eed0001-0000-4000-8000-000000000021', '5eed0000-0000-4000-8000-000000000021', 'Standard', null, null, true, true, 10)
on conflict (id) do nothing;

-- items (§12 starter content; "None" cells have no row)
insert into public.package_items (id, package_id, option_id, group_label, item_name, quantity_text, sort_order) values
  ('5eed0002-0000-4000-8000-000000000001', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Rice (parboiled)', '5 kg', 10),
  ('5eed0002-0000-4000-8000-000000000002', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Beans (brown or white)', '2 kg', 20),
  ('5eed0002-0000-4000-8000-000000000003', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Garri', '3 kg', 30),
  ('5eed0002-0000-4000-8000-000000000004', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Spaghetti or macaroni', '1 kg', 40),
  ('5eed0002-0000-4000-8000-000000000005', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Semovita or wheat meal', '1 kg', 50),
  ('5eed0002-0000-4000-8000-000000000006', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Yam flour (elubo)', '1 kg', 60),
  ('5eed0002-0000-4000-8000-000000000007', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Instant noodles', '10 packs', 70),
  ('5eed0002-0000-4000-8000-000000000008', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Oats', '500 g', 80),
  ('5eed0002-0000-4000-8000-000000000009', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Grains and staples', 'Custard or pap (ogi)', '500 g', 90),
  ('5eed0002-0000-4000-8000-000000000010', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Proteins', 'Eggs', '15', 100),
  ('5eed0002-0000-4000-8000-000000000011', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Proteins', 'Dried fish', '200 g', 110),
  ('5eed0002-0000-4000-8000-000000000012', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Proteins', 'Crayfish (ground)', '100 g', 130),
  ('5eed0002-0000-4000-8000-000000000013', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Proteins', 'Sardines (tin)', '3', 140),
  ('5eed0002-0000-4000-8000-000000000014', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Proteins', 'Groundnuts (roasted or raw)', '500 g', 150),
  ('5eed0002-0000-4000-8000-000000000015', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Cooking essentials', 'Vegetable oil', '1 litre', 160),
  ('5eed0002-0000-4000-8000-000000000016', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Cooking essentials', 'Palm oil', '500 ml', 170),
  ('5eed0002-0000-4000-8000-000000000017', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Cooking essentials', 'Tomato paste (tin)', '2', 180),
  ('5eed0002-0000-4000-8000-000000000018', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Cooking essentials', 'Tomatoes and pepper mix', '1 kg', 190),
  ('5eed0002-0000-4000-8000-000000000019', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Cooking essentials', 'Onions', '1 kg', 200),
  ('5eed0002-0000-4000-8000-000000000020', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Cooking essentials', 'Seasoning cubes', '1 pack', 210),
  ('5eed0002-0000-4000-8000-000000000021', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Cooking essentials', 'Salt', '500 g', 220),
  ('5eed0002-0000-4000-8000-000000000022', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Cooking essentials', 'Curry and thyme', '1 each', 230),
  ('5eed0002-0000-4000-8000-000000000023', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Breakfast and drinks', 'Powdered milk', '400 g', 240),
  ('5eed0002-0000-4000-8000-000000000024', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Breakfast and drinks', 'Chocolate or malt drink', '400 g', 250),
  ('5eed0002-0000-4000-8000-000000000025', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Breakfast and drinks', 'Tea bags', '25', 260),
  ('5eed0002-0000-4000-8000-000000000026', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Breakfast and drinks', 'Sugar', '500 g', 270),
  ('5eed0002-0000-4000-8000-000000000027', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000001', 'Breakfast and drinks', 'Margarine or spread', '250 g', 280),
  ('5eed0002-0000-4000-8000-000000000028', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Rice (parboiled)', '12 kg', 10),
  ('5eed0002-0000-4000-8000-000000000029', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Beans (brown or white)', '5 kg', 20),
  ('5eed0002-0000-4000-8000-000000000030', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Garri', '7 kg', 30),
  ('5eed0002-0000-4000-8000-000000000031', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Spaghetti or macaroni', '2.5 kg', 40),
  ('5eed0002-0000-4000-8000-000000000032', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Semovita or wheat meal', '2 kg', 50),
  ('5eed0002-0000-4000-8000-000000000033', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Yam flour (elubo)', '2 kg', 60),
  ('5eed0002-0000-4000-8000-000000000034', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Instant noodles', '25 packs', 70),
  ('5eed0002-0000-4000-8000-000000000035', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Oats', '1 kg', 80),
  ('5eed0002-0000-4000-8000-000000000036', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Grains and staples', 'Custard or pap (ogi)', '1 kg', 90),
  ('5eed0002-0000-4000-8000-000000000037', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Proteins', 'Eggs', '1 crate (30)', 100),
  ('5eed0002-0000-4000-8000-000000000038', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Proteins', 'Dried fish', '500 g', 110),
  ('5eed0002-0000-4000-8000-000000000039', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Proteins', 'Stockfish', '300 g', 120),
  ('5eed0002-0000-4000-8000-000000000040', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Proteins', 'Crayfish (ground)', '200 g', 130),
  ('5eed0002-0000-4000-8000-000000000041', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Proteins', 'Sardines (tin)', '6', 140),
  ('5eed0002-0000-4000-8000-000000000042', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Proteins', 'Groundnuts (roasted or raw)', '1 kg', 150),
  ('5eed0002-0000-4000-8000-000000000043', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Cooking essentials', 'Vegetable oil', '3 litres', 160),
  ('5eed0002-0000-4000-8000-000000000044', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Cooking essentials', 'Palm oil', '1 litre', 170),
  ('5eed0002-0000-4000-8000-000000000045', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Cooking essentials', 'Tomato paste (tin)', '4', 180),
  ('5eed0002-0000-4000-8000-000000000046', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Cooking essentials', 'Tomatoes and pepper mix', '3 kg', 190),
  ('5eed0002-0000-4000-8000-000000000047', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Cooking essentials', 'Onions', '2 kg', 200),
  ('5eed0002-0000-4000-8000-000000000048', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Cooking essentials', 'Seasoning cubes', '2 packs', 210),
  ('5eed0002-0000-4000-8000-000000000049', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Cooking essentials', 'Salt', '1 kg', 220),
  ('5eed0002-0000-4000-8000-000000000050', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Cooking essentials', 'Curry and thyme', '2 each', 230),
  ('5eed0002-0000-4000-8000-000000000051', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Breakfast and drinks', 'Powdered milk', '900 g', 240),
  ('5eed0002-0000-4000-8000-000000000052', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Breakfast and drinks', 'Chocolate or malt drink', '900 g', 250),
  ('5eed0002-0000-4000-8000-000000000053', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Breakfast and drinks', 'Tea bags', '50', 260),
  ('5eed0002-0000-4000-8000-000000000054', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Breakfast and drinks', 'Sugar', '1 kg', 270),
  ('5eed0002-0000-4000-8000-000000000055', '5eed0000-0000-4000-8000-000000000001', '5eed0001-0000-4000-8000-000000000002', 'Breakfast and drinks', 'Margarine or spread', '500 g', 280),
  ('5eed0002-0000-4000-8000-000000000056', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Rice (parboiled)', '25 kg', 10),
  ('5eed0002-0000-4000-8000-000000000057', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Beans (brown or white)', '10 kg', 20),
  ('5eed0002-0000-4000-8000-000000000058', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Garri', '12 kg', 30),
  ('5eed0002-0000-4000-8000-000000000059', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Spaghetti or macaroni', '4 kg', 40),
  ('5eed0002-0000-4000-8000-000000000060', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Semovita or wheat meal', '4 kg', 50),
  ('5eed0002-0000-4000-8000-000000000061', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Yam flour (elubo)', '3 kg', 60),
  ('5eed0002-0000-4000-8000-000000000062', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Instant noodles', '40 packs', 70),
  ('5eed0002-0000-4000-8000-000000000063', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Oats', '2 kg', 80),
  ('5eed0002-0000-4000-8000-000000000064', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Grains and staples', 'Custard or pap (ogi)', '2 kg', 90),
  ('5eed0002-0000-4000-8000-000000000065', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Proteins', 'Eggs', '1 crate (30)', 100),
  ('5eed0002-0000-4000-8000-000000000066', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Proteins', 'Dried fish', '1 kg', 110),
  ('5eed0002-0000-4000-8000-000000000067', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Proteins', 'Stockfish', '500 g', 120),
  ('5eed0002-0000-4000-8000-000000000068', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Proteins', 'Crayfish (ground)', '400 g', 130),
  ('5eed0002-0000-4000-8000-000000000069', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Proteins', 'Sardines (tin)', '8', 140),
  ('5eed0002-0000-4000-8000-000000000070', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Proteins', 'Groundnuts (roasted or raw)', '2 kg', 150),
  ('5eed0002-0000-4000-8000-000000000071', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Cooking essentials', 'Vegetable oil', '5 litres', 160),
  ('5eed0002-0000-4000-8000-000000000072', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Cooking essentials', 'Palm oil', '2 litres', 170),
  ('5eed0002-0000-4000-8000-000000000073', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Cooking essentials', 'Tomato paste (tin)', '8', 180),
  ('5eed0002-0000-4000-8000-000000000074', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Cooking essentials', 'Tomatoes and pepper mix', '5 kg', 190),
  ('5eed0002-0000-4000-8000-000000000075', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Cooking essentials', 'Onions', '3 kg', 200),
  ('5eed0002-0000-4000-8000-000000000076', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Cooking essentials', 'Seasoning cubes', '3 packs', 210),
  ('5eed0002-0000-4000-8000-000000000077', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Cooking essentials', 'Salt', '1 kg', 220),
  ('5eed0002-0000-4000-8000-000000000078', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Cooking essentials', 'Curry and thyme', '3 each', 230),
  ('5eed0002-0000-4000-8000-000000000079', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Breakfast and drinks', 'Powdered milk', '1.8 kg', 240),
  ('5eed0002-0000-4000-8000-000000000080', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Breakfast and drinks', 'Chocolate or malt drink', '1.8 kg', 250),
  ('5eed0002-0000-4000-8000-000000000081', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Breakfast and drinks', 'Tea bags', '100', 260),
  ('5eed0002-0000-4000-8000-000000000082', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Breakfast and drinks', 'Sugar', '2 kg', 270),
  ('5eed0002-0000-4000-8000-000000000083', '5eed0000-0000-4000-8000-000000000002', '5eed0001-0000-4000-8000-000000000003', 'Breakfast and drinks', 'Margarine or spread', '1 kg', 280),
  ('5eed0002-0000-4000-8000-000000000084', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Rice (parboiled)', '50 kg', 10),
  ('5eed0002-0000-4000-8000-000000000085', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Beans (brown or white)', '20 kg', 20),
  ('5eed0002-0000-4000-8000-000000000086', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Garri', '25 kg', 30),
  ('5eed0002-0000-4000-8000-000000000087', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Spaghetti or macaroni', '8 kg', 40),
  ('5eed0002-0000-4000-8000-000000000088', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Semovita or wheat meal', '8 kg', 50),
  ('5eed0002-0000-4000-8000-000000000089', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Yam flour (elubo)', '6 kg', 60),
  ('5eed0002-0000-4000-8000-000000000090', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Instant noodles', '80 packs', 70),
  ('5eed0002-0000-4000-8000-000000000091', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Oats', '4 kg', 80),
  ('5eed0002-0000-4000-8000-000000000092', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Grains and staples', 'Custard or pap (ogi)', '4 kg', 90),
  ('5eed0002-0000-4000-8000-000000000093', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Proteins', 'Eggs', '2 crates (60)', 100),
  ('5eed0002-0000-4000-8000-000000000094', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Proteins', 'Dried fish', '2 kg', 110),
  ('5eed0002-0000-4000-8000-000000000095', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Proteins', 'Stockfish', '1 kg', 120),
  ('5eed0002-0000-4000-8000-000000000096', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Proteins', 'Crayfish (ground)', '800 g', 130),
  ('5eed0002-0000-4000-8000-000000000097', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Proteins', 'Sardines (tin)', '16', 140),
  ('5eed0002-0000-4000-8000-000000000098', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Proteins', 'Groundnuts (roasted or raw)', '4 kg', 150),
  ('5eed0002-0000-4000-8000-000000000099', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Cooking essentials', 'Vegetable oil', '10 litres', 160),
  ('5eed0002-0000-4000-8000-000000000100', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Cooking essentials', 'Palm oil', '4 litres', 170),
  ('5eed0002-0000-4000-8000-000000000101', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Cooking essentials', 'Tomato paste (tin)', '16', 180),
  ('5eed0002-0000-4000-8000-000000000102', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Cooking essentials', 'Tomatoes and pepper mix', '10 kg', 190),
  ('5eed0002-0000-4000-8000-000000000103', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Cooking essentials', 'Onions', '6 kg', 200),
  ('5eed0002-0000-4000-8000-000000000104', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Cooking essentials', 'Seasoning cubes', '6 packs', 210),
  ('5eed0002-0000-4000-8000-000000000105', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Cooking essentials', 'Salt', '2 kg', 220),
  ('5eed0002-0000-4000-8000-000000000106', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Cooking essentials', 'Curry and thyme', '5 each', 230),
  ('5eed0002-0000-4000-8000-000000000107', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Breakfast and drinks', 'Powdered milk', '3.6 kg', 240),
  ('5eed0002-0000-4000-8000-000000000108', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Breakfast and drinks', 'Chocolate or malt drink', '3.6 kg', 250),
  ('5eed0002-0000-4000-8000-000000000109', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Breakfast and drinks', 'Tea bags', '100', 260),
  ('5eed0002-0000-4000-8000-000000000110', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Breakfast and drinks', 'Sugar', '4 kg', 270),
  ('5eed0002-0000-4000-8000-000000000111', '5eed0000-0000-4000-8000-000000000003', '5eed0001-0000-4000-8000-000000000004', 'Breakfast and drinks', 'Margarine or spread', '2 kg', 280),
  ('5eed0002-0000-4000-8000-000000000112', '5eed0000-0000-4000-8000-000000000011', '5eed0001-0000-4000-8000-000000000011', 'In the gift box', 'Biscuits and cookies', '', 10),
  ('5eed0002-0000-4000-8000-000000000113', '5eed0000-0000-4000-8000-000000000011', '5eed0001-0000-4000-8000-000000000011', 'In the gift box', 'Chocolate', '', 20),
  ('5eed0002-0000-4000-8000-000000000114', '5eed0000-0000-4000-8000-000000000011', '5eed0001-0000-4000-8000-000000000011', 'In the gift box', 'Juice or malt drinks', '', 30),
  ('5eed0002-0000-4000-8000-000000000115', '5eed0000-0000-4000-8000-000000000011', '5eed0001-0000-4000-8000-000000000011', 'In the gift box', 'Popcorn', '', 40),
  ('5eed0002-0000-4000-8000-000000000116', '5eed0000-0000-4000-8000-000000000011', '5eed0001-0000-4000-8000-000000000011', 'In the gift box', 'Groundnuts', '', 50),
  ('5eed0002-0000-4000-8000-000000000117', '5eed0000-0000-4000-8000-000000000011', '5eed0001-0000-4000-8000-000000000011', 'In the gift box', 'Small cake mix', '', 60),
  ('5eed0002-0000-4000-8000-000000000118', '5eed0000-0000-4000-8000-000000000011', '5eed0001-0000-4000-8000-000000000011', 'Presentation', 'Gift wrap, ribbon and handwritten card', 'Included', 1000),
  ('5eed0002-0000-4000-8000-000000000119', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'In the gift box', 'Rice', '10 kg', 10),
  ('5eed0002-0000-4000-8000-000000000120', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'In the gift box', 'Vegetable oil', '3 litres', 20),
  ('5eed0002-0000-4000-8000-000000000121', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'In the gift box', 'Tomato paste', '', 30),
  ('5eed0002-0000-4000-8000-000000000122', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'In the gift box', 'Seasoning cubes', '', 40),
  ('5eed0002-0000-4000-8000-000000000123', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'In the gift box', 'Curry and thyme', '', 50),
  ('5eed0002-0000-4000-8000-000000000124', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'In the gift box', 'Spices', '', 60),
  ('5eed0002-0000-4000-8000-000000000125', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'In the gift box', 'Drinks', '', 70),
  ('5eed0002-0000-4000-8000-000000000126', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'In the gift box', 'Biscuits', '', 80),
  ('5eed0002-0000-4000-8000-000000000127', '5eed0000-0000-4000-8000-000000000012', '5eed0001-0000-4000-8000-000000000012', 'Presentation', 'Gift wrap, ribbon and handwritten card', 'Included', 1000),
  ('5eed0002-0000-4000-8000-000000000128', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'In the gift box', 'Rice', '5 kg', 10),
  ('5eed0002-0000-4000-8000-000000000129', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'In the gift box', 'Sugar', '', 20),
  ('5eed0002-0000-4000-8000-000000000130', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'In the gift box', 'Powdered milk', '', 30),
  ('5eed0002-0000-4000-8000-000000000131', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'In the gift box', 'Chocolate drink', '', 40),
  ('5eed0002-0000-4000-8000-000000000132', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'In the gift box', 'Biscuits', '', 50),
  ('5eed0002-0000-4000-8000-000000000133', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'In the gift box', 'Dates', '', 60),
  ('5eed0002-0000-4000-8000-000000000134', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'In the gift box', 'Groundnuts', '', 70),
  ('5eed0002-0000-4000-8000-000000000135', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'In the gift box', 'Drinks', '', 80),
  ('5eed0002-0000-4000-8000-000000000136', '5eed0000-0000-4000-8000-000000000013', '5eed0001-0000-4000-8000-000000000013', 'Presentation', 'Gift wrap, ribbon and handwritten card', 'Included', 1000),
  ('5eed0002-0000-4000-8000-000000000137', '5eed0000-0000-4000-8000-000000000014', '5eed0001-0000-4000-8000-000000000014', 'In the gift box', 'Tea and chocolate drink', '', 10),
  ('5eed0002-0000-4000-8000-000000000138', '5eed0000-0000-4000-8000-000000000014', '5eed0001-0000-4000-8000-000000000014', 'In the gift box', 'Biscuits', '', 20),
  ('5eed0002-0000-4000-8000-000000000139', '5eed0000-0000-4000-8000-000000000014', '5eed0001-0000-4000-8000-000000000014', 'In the gift box', 'Groundnuts', '', 30),
  ('5eed0002-0000-4000-8000-000000000140', '5eed0000-0000-4000-8000-000000000014', '5eed0001-0000-4000-8000-000000000014', 'In the gift box', 'Dates', '', 40),
  ('5eed0002-0000-4000-8000-000000000141', '5eed0000-0000-4000-8000-000000000014', '5eed0001-0000-4000-8000-000000000014', 'In the gift box', 'Honey', '', 50),
  ('5eed0002-0000-4000-8000-000000000142', '5eed0000-0000-4000-8000-000000000014', '5eed0001-0000-4000-8000-000000000014', 'In the gift box', 'Small sweet treat', '', 60),
  ('5eed0002-0000-4000-8000-000000000143', '5eed0000-0000-4000-8000-000000000014', '5eed0001-0000-4000-8000-000000000014', 'Presentation', 'Gift wrap, ribbon and handwritten card', 'Included', 1000),
  ('5eed0002-0000-4000-8000-000000000144', '5eed0000-0000-4000-8000-000000000021', '5eed0001-0000-4000-8000-000000000021', 'What''s inside', 'Egusi (ground melon seeds)', '4 mudu', 10),
  ('5eed0002-0000-4000-8000-000000000145', '5eed0000-0000-4000-8000-000000000021', '5eed0001-0000-4000-8000-000000000021', 'What''s inside', 'Cow leg and tripe (shaki)', '1 kg', 20),
  ('5eed0002-0000-4000-8000-000000000146', '5eed0000-0000-4000-8000-000000000021', '5eed0001-0000-4000-8000-000000000021', 'What''s inside', 'Smoked catfish (medium)', '4 pieces', 30),
  ('5eed0002-0000-4000-8000-000000000147', '5eed0000-0000-4000-8000-000000000021', '5eed0001-0000-4000-8000-000000000021', 'What''s inside', 'Stockfish', '1 bundle', 40),
  ('5eed0002-0000-4000-8000-000000000148', '5eed0000-0000-4000-8000-000000000021', '5eed0001-0000-4000-8000-000000000021', 'What''s inside', 'Crayfish (ground)', '2 derica', 50),
  ('5eed0002-0000-4000-8000-000000000149', '5eed0000-0000-4000-8000-000000000021', '5eed0001-0000-4000-8000-000000000021', 'What''s inside', 'Palm oil', '2 litres', 60),
  ('5eed0002-0000-4000-8000-000000000150', '5eed0000-0000-4000-8000-000000000021', '5eed0001-0000-4000-8000-000000000021', 'What''s inside', 'Ugu and waterleaf', '6 bunches', 70),
  ('5eed0002-0000-4000-8000-000000000151', '5eed0000-0000-4000-8000-000000000021', '5eed0001-0000-4000-8000-000000000021', 'What''s inside', 'Pepper and seasonings', '1 pack', 80)
on conflict (id) do nothing;
