-- ============================================================================
-- 027_customisation_and_assistant.sql
--
-- Two features on top of the packages store (025):
--
-- 1. Customers can change what is in a package — more of an item, less, none,
--    or something added — from a priced list of items.
--
--      catalogue_items           what Green Pack Delight stocks, sold by the
--                                unit ("1 kg", "tin"), priced by the owner.
--                                price_ngn NULL = not priced = cannot be added
--                                or changed. Nothing is priced by this seed.
--      package_items.catalogue_item_id / units
--                                a line made of N units of an item. Only a
--                                linked line can be changed; the rest (gift
--                                wrap, anything not linked yet) is fixed.
--      order_items.customisation the server-priced snapshot of the changes, so
--                                the packing slip, the emails and the order
--                                history all read the same thing.
--
--    Pricing is swap pricing, computed in src/lib/customisation.ts: what is
--    taken out is credited against what is added, and a box never costs less
--    than its package price.
--
-- 2. The shopping assistant ("Help me choose", "Use my list", gift notes).
--
--      ai_requests               one row per assistant call: task, model,
--                                tokens, what was recommended — never the
--                                shopper's own words. Daily caps count it;
--                                /admin/assistant reports from it.
--      order_items.ai_request_id which recommendation a bought line came from.
--
-- store_settings holds the two owner switches: customisation_enabled (on) and
-- assistant_enabled (off until the owner turns it on in /admin/assistant).
--
-- Re-runnable: IF NOT EXISTS / ON CONFLICT DO NOTHING throughout, and the seed
-- links only lines the owner has not already linked or edited.
-- ============================================================================

-- ── catalogue_items ─────────────────────────────────────────────────────────
create table if not exists public.catalogue_items (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) between 1 and 120),
  unit_label   text not null default '' check (length(unit_label) <= 60),
  price_ngn    integer check (price_ngn is null or price_ngn > 0),
  group_label  text check (group_label is null or length(group_label) <= 60),
  aliases      text[] not null default '{}' check (cardinality(aliases) <= 20),
  is_addable   boolean not null default true,
  is_active    boolean not null default true,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.catalogue_items is
  'Items Green Pack Delight stocks, sold by the unit. Customers add them to a package or take them out at price_ngn per unit. NULL price = not priced: cannot be added or changed.';
comment on column public.catalogue_items.is_addable is
  'Customers may add it, or add more of it. Taking it out of a package only needs a price.';

create unique index if not exists catalogue_items_name_key
  on public.catalogue_items (lower(btrim(name)));
create index if not exists catalogue_items_active_sort_idx
  on public.catalogue_items (is_active, sort_order);

alter table public.catalogue_items enable row level security;
drop policy if exists "catalogue_items_public_read_active" on public.catalogue_items;
create policy "catalogue_items_public_read_active"
  on public.catalogue_items for select
  using (is_active = true);
revoke insert, update, delete, truncate on public.catalogue_items from anon, authenticated;

-- ── package_items: a line made of N units of an item ────────────────────────
alter table public.package_items
  add column if not exists catalogue_item_id uuid references public.catalogue_items(id) on delete set null,
  add column if not exists units integer;

alter table public.package_items drop constraint if exists package_items_units_range;
alter table public.package_items
  add constraint package_items_units_range check (units is null or units between 1 and 999);
-- A deleted item nulls catalogue_item_id (ON DELETE SET NULL); the line then
-- becomes fixed again, so units only has to be NULL when nothing is linked at
-- write time — enforced in admin_upsert_package below, not as a CHECK that the
-- cascade would trip.

create index if not exists package_items_catalogue_idx
  on public.package_items (catalogue_item_id) where catalogue_item_id is not null;

comment on column public.package_items.units is
  'How many units of catalogue_item_id this line holds (25 x "1 kg"). Only a linked line can be changed by a customer.';

-- ── Atomic admin save, now carrying the links ───────────────────────────────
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

  delete from public.package_items where package_id = v_id;

  -- A line keeps its units only while it is linked to an item.
  insert into public.package_items (
    package_id, option_id, group_label, item_name, quantity_text, sort_order,
    catalogue_item_id, units
  )
  select
    v_id,
    nullif(x->>'option_id', '')::uuid,
    nullif(btrim(coalesce(x->>'group_label', '')), ''),
    btrim(x->>'item_name'),
    btrim(coalesce(x->>'quantity_text', '')),
    coalesce((x->>'sort_order')::int, 0),
    nullif(x->>'catalogue_item_id', '')::uuid,
    case when nullif(x->>'catalogue_item_id', '') is null then null
         else nullif(x->>'units', '')::int end
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x
  where length(btrim(coalesce(x->>'item_name', ''))) > 0;

  return v_id;
end;
$$;

revoke all on function public.admin_upsert_package(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.admin_upsert_package(jsonb, jsonb, jsonb) to service_role;

-- ── Order lines: the customisation snapshot, and where it came from ─────────
alter table public.order_items
  add column if not exists customisation jsonb,
  add column if not exists ai_request_id uuid;

alter table public.order_items drop constraint if exists order_items_customisation_shape;
alter table public.order_items
  add constraint order_items_customisation_shape
  check (
    customisation is null
    or (item_type = 'package'
        and jsonb_typeof(customisation) = 'object'
        and octet_length(customisation::text) <= 20000)
  );

comment on column public.order_items.customisation is
  'What the customer changed in the box, as priced by the server: {version, changes[{itemId,name,unitLabel,unitPriceNgn,from,to}], addedNgn, removedNgn, surchargeNgn}. price already includes surchargeNgn.';
comment on column public.order_items.ai_request_id is
  'The ai_requests row whose recommendation this line came from. A soft reference: validated by POST /api/orders, kept if the ledger is pruned.';

-- ── store_settings: the owner's switches ────────────────────────────────────
create table if not exists public.store_settings (
  key         text primary key check (key ~ '^[a-z_]{1,60}$'),
  value       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles(id) on delete set null
);

comment on table public.store_settings is
  'Owner switches read by the storefront (customisation_enabled, assistant_enabled). No secrets: readable by anyone, writable only by the service role.';

alter table public.store_settings enable row level security;
drop policy if exists "store_settings_public_read" on public.store_settings;
create policy "store_settings_public_read"
  on public.store_settings for select
  using (true);
revoke insert, update, delete, truncate on public.store_settings from anon, authenticated;

insert into public.store_settings (key, value) values
  ('customisation_enabled', 'true'::jsonb),
  ('assistant_enabled', 'false'::jsonb)
on conflict (key) do nothing;

-- ── ai_requests: the assistant's ledger ─────────────────────────────────────
create table if not exists public.ai_requests (
  id              uuid primary key default gen_random_uuid(),
  task            text not null check (task in ('choose', 'list', 'gift_note')),
  user_id         uuid references public.profiles(id) on delete set null,
  -- 'user:<uuid>' when signed in, else an HMAC of the IP and the day — never
  -- the raw address.
  client_key      text not null check (length(client_key) <= 100),
  model           text,
  ok              boolean not null default false,
  used_fallback   boolean not null default false,
  error_code      text,
  input_tokens    integer,
  output_tokens   integer,
  latency_ms      integer,
  -- What was recommended or matched (package, size, changes, items we don't
  -- stock). Never the shopper's message, list or photo.
  result          jsonb,
  accepted_at     timestamptz,
  created_at      timestamptz not null default now()
);

comment on table public.ai_requests is
  'One row per shopping-assistant call. Daily caps count it; /admin/assistant reports from it. Holds what was recommended, never what the shopper wrote. Server-written only.';

create index if not exists ai_requests_client_day_idx
  on public.ai_requests (client_key, task, created_at desc);
create index if not exists ai_requests_created_idx
  on public.ai_requests (created_at desc);

-- RLS on with no policies: nothing client-side reads or writes the ledger.
alter table public.ai_requests enable row level security;
revoke insert, update, delete, truncate on public.ai_requests from anon, authenticated;

-- ── Seed: the item catalogue (unpriced) and the line links ──────────────────
-- catalogue_items (generated by scripts/generate-package-seed.mjs)
insert into public.catalogue_items (id, name, unit_label, price_ngn, group_label, aliases, is_addable, is_active, sort_order) values
  ('5eed0003-0000-4000-8000-000000000001', 'Rice (parboiled)', '1 kg', null, 'Grains and staples', array['rice', 'parboiled rice']::text[], true, true, 10),
  ('5eed0003-0000-4000-8000-000000000002', 'Beans (brown or white)', '1 kg', null, 'Grains and staples', array['beans', 'oloyin', 'honey beans', 'black-eyed beans']::text[], true, true, 20),
  ('5eed0003-0000-4000-8000-000000000003', 'Garri', '1 kg', null, 'Grains and staples', array['gari']::text[], true, true, 30),
  ('5eed0003-0000-4000-8000-000000000004', 'Spaghetti or macaroni', '500 g', null, 'Grains and staples', array['spaghetti', 'macaroni', 'pasta']::text[], true, true, 40),
  ('5eed0003-0000-4000-8000-000000000005', 'Semovita or wheat meal', '1 kg', null, 'Grains and staples', array['semo', 'semovita', 'semolina', 'wheat']::text[], true, true, 50),
  ('5eed0003-0000-4000-8000-000000000006', 'Yam flour (elubo)', '1 kg', null, 'Grains and staples', array['elubo', 'amala', 'yam flour']::text[], true, true, 60),
  ('5eed0003-0000-4000-8000-000000000007', 'Instant noodles', 'pack', null, 'Grains and staples', array['indomie', 'noodles']::text[], true, true, 70),
  ('5eed0003-0000-4000-8000-000000000008', 'Oats', '500 g', null, 'Grains and staples', '{}'::text[], true, true, 80),
  ('5eed0003-0000-4000-8000-000000000009', 'Custard or pap (ogi)', '500 g', null, 'Grains and staples', array['custard', 'pap', 'ogi', 'akamu']::text[], true, true, 90),
  ('5eed0003-0000-4000-8000-000000000010', 'Eggs', 'half crate (15 eggs)', null, 'Proteins', array['egg', 'crate of eggs']::text[], true, true, 100),
  ('5eed0003-0000-4000-8000-000000000011', 'Dried fish', '100 g', null, 'Proteins', array['dry fish']::text[], true, true, 110),
  ('5eed0003-0000-4000-8000-000000000012', 'Stockfish', '100 g', null, 'Proteins', array['okporoko']::text[], true, true, 120),
  ('5eed0003-0000-4000-8000-000000000013', 'Crayfish (ground)', '100 g', null, 'Proteins', array['crayfish']::text[], true, true, 130),
  ('5eed0003-0000-4000-8000-000000000014', 'Sardines (tin)', 'tin', null, 'Proteins', array['sardine', 'titus']::text[], true, true, 140),
  ('5eed0003-0000-4000-8000-000000000015', 'Groundnuts (roasted or raw)', '500 g', null, 'Proteins', array['groundnut', 'groundnuts', 'peanuts']::text[], true, true, 150),
  ('5eed0003-0000-4000-8000-000000000016', 'Vegetable oil', '1 litre', null, 'Cooking essentials', array['ororo', 'veg oil', 'cooking oil']::text[], true, true, 160),
  ('5eed0003-0000-4000-8000-000000000017', 'Palm oil', '500 ml', null, 'Cooking essentials', array['red oil', 'epo pupa']::text[], true, true, 170),
  ('5eed0003-0000-4000-8000-000000000018', 'Tomato paste (tin)', 'tin', null, 'Cooking essentials', array['tomato paste', 'tin tomato', 'gino']::text[], true, true, 180),
  ('5eed0003-0000-4000-8000-000000000019', 'Tomatoes and pepper mix', '1 kg', null, 'Cooking essentials', array['tomatoes', 'pepper', 'tatashe', 'rodo']::text[], true, true, 190),
  ('5eed0003-0000-4000-8000-000000000020', 'Onions', '1 kg', null, 'Cooking essentials', array['onion', 'alubosa']::text[], true, true, 200),
  ('5eed0003-0000-4000-8000-000000000021', 'Seasoning cubes', 'pack', null, 'Cooking essentials', array['maggi', 'knorr', 'cubes', 'seasoning']::text[], true, true, 210),
  ('5eed0003-0000-4000-8000-000000000022', 'Salt', '500 g', null, 'Cooking essentials', '{}'::text[], true, true, 220),
  ('5eed0003-0000-4000-8000-000000000023', 'Curry and thyme', 'curry + thyme (1 each)', null, 'Cooking essentials', array['curry', 'thyme']::text[], true, true, 230),
  ('5eed0003-0000-4000-8000-000000000024', 'Powdered milk', '', null, 'Breakfast and drinks', array['milk', 'peak', 'dano']::text[], true, true, 240),
  ('5eed0003-0000-4000-8000-000000000025', 'Chocolate or malt drink', '', null, 'Breakfast and drinks', array['milo', 'bournvita', 'ovaltine', 'beverage']::text[], true, true, 250),
  ('5eed0003-0000-4000-8000-000000000026', 'Tea bags', 'pack of 25', null, 'Breakfast and drinks', array['tea', 'lipton']::text[], true, true, 260),
  ('5eed0003-0000-4000-8000-000000000027', 'Sugar', '500 g', null, 'Breakfast and drinks', '{}'::text[], true, true, 270),
  ('5eed0003-0000-4000-8000-000000000028', 'Margarine or spread', '250 g', null, 'Breakfast and drinks', array['margarine', 'blue band', 'butter']::text[], true, true, 280),
  ('5eed0003-0000-4000-8000-000000000029', 'Biscuits and cookies', '', null, 'Treats and drinks', '{}'::text[], true, true, 290),
  ('5eed0003-0000-4000-8000-000000000030', 'Chocolate', '', null, 'Treats and drinks', '{}'::text[], true, true, 300),
  ('5eed0003-0000-4000-8000-000000000031', 'Juice or malt drinks', '', null, 'Treats and drinks', '{}'::text[], true, true, 310),
  ('5eed0003-0000-4000-8000-000000000032', 'Popcorn', '', null, 'Treats and drinks', '{}'::text[], true, true, 320),
  ('5eed0003-0000-4000-8000-000000000033', 'Groundnuts', '', null, 'Treats and drinks', '{}'::text[], true, true, 330),
  ('5eed0003-0000-4000-8000-000000000034', 'Small cake mix', '', null, 'Treats and drinks', '{}'::text[], true, true, 340),
  ('5eed0003-0000-4000-8000-000000000035', 'Rice', '', null, 'Treats and drinks', '{}'::text[], true, true, 350),
  ('5eed0003-0000-4000-8000-000000000036', 'Tomato paste', '', null, 'Treats and drinks', '{}'::text[], true, true, 360),
  ('5eed0003-0000-4000-8000-000000000037', 'Spices', '', null, 'Treats and drinks', '{}'::text[], true, true, 370),
  ('5eed0003-0000-4000-8000-000000000038', 'Drinks', '', null, 'Treats and drinks', '{}'::text[], true, true, 380),
  ('5eed0003-0000-4000-8000-000000000039', 'Biscuits', '', null, 'Treats and drinks', '{}'::text[], true, true, 390),
  ('5eed0003-0000-4000-8000-000000000040', 'Chocolate drink', '', null, 'Treats and drinks', '{}'::text[], true, true, 400),
  ('5eed0003-0000-4000-8000-000000000041', 'Dates', '', null, 'Treats and drinks', '{}'::text[], true, true, 410),
  ('5eed0003-0000-4000-8000-000000000042', 'Tea and chocolate drink', '', null, 'Treats and drinks', '{}'::text[], true, true, 420),
  ('5eed0003-0000-4000-8000-000000000043', 'Honey', '', null, 'Treats and drinks', '{}'::text[], true, true, 430),
  ('5eed0003-0000-4000-8000-000000000044', 'Small sweet treat', '', null, 'Treats and drinks', '{}'::text[], true, true, 440),
  ('5eed0003-0000-4000-8000-000000000045', 'Egusi (ground melon seeds)', '', null, 'Cooking essentials', array['egusi', 'melon']::text[], true, true, 450),
  ('5eed0003-0000-4000-8000-000000000046', 'Cow leg and tripe (shaki)', '', null, 'Proteins', array['shaki', 'cow leg', 'tripe']::text[], true, true, 460),
  ('5eed0003-0000-4000-8000-000000000047', 'Smoked catfish (medium)', '', null, 'Proteins', array['catfish']::text[], true, true, 470),
  ('5eed0003-0000-4000-8000-000000000048', 'Ugu and waterleaf', '', null, 'Cooking essentials', array['ugu', 'ugwu', 'pumpkin leaves', 'waterleaf']::text[], true, true, 480),
  ('5eed0003-0000-4000-8000-000000000049', 'Pepper and seasonings', '', null, 'Cooking essentials', '{}'::text[], true, true, 490)
on conflict (id) do nothing;

-- link the seeded package lines to their items (generated)
update public.package_items pi
   set catalogue_item_id = v.item_id, units = v.units
  from (values
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Rice (parboiled)', '5 kg', '5eed0003-0000-4000-8000-000000000001'::uuid, 5),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Beans (brown or white)', '2 kg', '5eed0003-0000-4000-8000-000000000002'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Garri', '3 kg', '5eed0003-0000-4000-8000-000000000003'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Spaghetti or macaroni', '1 kg', '5eed0003-0000-4000-8000-000000000004'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Semovita or wheat meal', '1 kg', '5eed0003-0000-4000-8000-000000000005'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Yam flour (elubo)', '1 kg', '5eed0003-0000-4000-8000-000000000006'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Instant noodles', '10 packs', '5eed0003-0000-4000-8000-000000000007'::uuid, 10),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Oats', '500 g', '5eed0003-0000-4000-8000-000000000008'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Custard or pap (ogi)', '500 g', '5eed0003-0000-4000-8000-000000000009'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Eggs', '15', '5eed0003-0000-4000-8000-000000000010'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Dried fish', '200 g', '5eed0003-0000-4000-8000-000000000011'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Crayfish (ground)', '100 g', '5eed0003-0000-4000-8000-000000000013'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Sardines (tin)', '3', '5eed0003-0000-4000-8000-000000000014'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Groundnuts (roasted or raw)', '500 g', '5eed0003-0000-4000-8000-000000000015'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Vegetable oil', '1 litre', '5eed0003-0000-4000-8000-000000000016'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Palm oil', '500 ml', '5eed0003-0000-4000-8000-000000000017'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Tomato paste (tin)', '2', '5eed0003-0000-4000-8000-000000000018'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Tomatoes and pepper mix', '1 kg', '5eed0003-0000-4000-8000-000000000019'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Onions', '1 kg', '5eed0003-0000-4000-8000-000000000020'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Seasoning cubes', '1 pack', '5eed0003-0000-4000-8000-000000000021'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Salt', '500 g', '5eed0003-0000-4000-8000-000000000022'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Curry and thyme', '1 each', '5eed0003-0000-4000-8000-000000000023'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Tea bags', '25', '5eed0003-0000-4000-8000-000000000026'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Sugar', '500 g', '5eed0003-0000-4000-8000-000000000027'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000001'::uuid, 'Margarine or spread', '250 g', '5eed0003-0000-4000-8000-000000000028'::uuid, 1),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Rice (parboiled)', '12 kg', '5eed0003-0000-4000-8000-000000000001'::uuid, 12),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Beans (brown or white)', '5 kg', '5eed0003-0000-4000-8000-000000000002'::uuid, 5),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Garri', '7 kg', '5eed0003-0000-4000-8000-000000000003'::uuid, 7),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Spaghetti or macaroni', '2.5 kg', '5eed0003-0000-4000-8000-000000000004'::uuid, 5),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Semovita or wheat meal', '2 kg', '5eed0003-0000-4000-8000-000000000005'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Yam flour (elubo)', '2 kg', '5eed0003-0000-4000-8000-000000000006'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Instant noodles', '25 packs', '5eed0003-0000-4000-8000-000000000007'::uuid, 25),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Oats', '1 kg', '5eed0003-0000-4000-8000-000000000008'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Custard or pap (ogi)', '1 kg', '5eed0003-0000-4000-8000-000000000009'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Eggs', '1 crate (30)', '5eed0003-0000-4000-8000-000000000010'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Dried fish', '500 g', '5eed0003-0000-4000-8000-000000000011'::uuid, 5),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Stockfish', '300 g', '5eed0003-0000-4000-8000-000000000012'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Crayfish (ground)', '200 g', '5eed0003-0000-4000-8000-000000000013'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Sardines (tin)', '6', '5eed0003-0000-4000-8000-000000000014'::uuid, 6),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Groundnuts (roasted or raw)', '1 kg', '5eed0003-0000-4000-8000-000000000015'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Vegetable oil', '3 litres', '5eed0003-0000-4000-8000-000000000016'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Palm oil', '1 litre', '5eed0003-0000-4000-8000-000000000017'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Tomato paste (tin)', '4', '5eed0003-0000-4000-8000-000000000018'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Tomatoes and pepper mix', '3 kg', '5eed0003-0000-4000-8000-000000000019'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Onions', '2 kg', '5eed0003-0000-4000-8000-000000000020'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Seasoning cubes', '2 packs', '5eed0003-0000-4000-8000-000000000021'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Salt', '1 kg', '5eed0003-0000-4000-8000-000000000022'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Curry and thyme', '2 each', '5eed0003-0000-4000-8000-000000000023'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Tea bags', '50', '5eed0003-0000-4000-8000-000000000026'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Sugar', '1 kg', '5eed0003-0000-4000-8000-000000000027'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000001'::uuid, '5eed0001-0000-4000-8000-000000000002'::uuid, 'Margarine or spread', '500 g', '5eed0003-0000-4000-8000-000000000028'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Rice (parboiled)', '25 kg', '5eed0003-0000-4000-8000-000000000001'::uuid, 25),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Beans (brown or white)', '10 kg', '5eed0003-0000-4000-8000-000000000002'::uuid, 10),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Garri', '12 kg', '5eed0003-0000-4000-8000-000000000003'::uuid, 12),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Spaghetti or macaroni', '4 kg', '5eed0003-0000-4000-8000-000000000004'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Semovita or wheat meal', '4 kg', '5eed0003-0000-4000-8000-000000000005'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Yam flour (elubo)', '3 kg', '5eed0003-0000-4000-8000-000000000006'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Instant noodles', '40 packs', '5eed0003-0000-4000-8000-000000000007'::uuid, 40),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Oats', '2 kg', '5eed0003-0000-4000-8000-000000000008'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Custard or pap (ogi)', '2 kg', '5eed0003-0000-4000-8000-000000000009'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Eggs', '1 crate (30)', '5eed0003-0000-4000-8000-000000000010'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Dried fish', '1 kg', '5eed0003-0000-4000-8000-000000000011'::uuid, 10),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Stockfish', '500 g', '5eed0003-0000-4000-8000-000000000012'::uuid, 5),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Crayfish (ground)', '400 g', '5eed0003-0000-4000-8000-000000000013'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Sardines (tin)', '8', '5eed0003-0000-4000-8000-000000000014'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Groundnuts (roasted or raw)', '2 kg', '5eed0003-0000-4000-8000-000000000015'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Vegetable oil', '5 litres', '5eed0003-0000-4000-8000-000000000016'::uuid, 5),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Palm oil', '2 litres', '5eed0003-0000-4000-8000-000000000017'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Tomato paste (tin)', '8', '5eed0003-0000-4000-8000-000000000018'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Tomatoes and pepper mix', '5 kg', '5eed0003-0000-4000-8000-000000000019'::uuid, 5),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Onions', '3 kg', '5eed0003-0000-4000-8000-000000000020'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Seasoning cubes', '3 packs', '5eed0003-0000-4000-8000-000000000021'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Salt', '1 kg', '5eed0003-0000-4000-8000-000000000022'::uuid, 2),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Curry and thyme', '3 each', '5eed0003-0000-4000-8000-000000000023'::uuid, 3),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Tea bags', '100', '5eed0003-0000-4000-8000-000000000026'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Sugar', '2 kg', '5eed0003-0000-4000-8000-000000000027'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000002'::uuid, '5eed0001-0000-4000-8000-000000000003'::uuid, 'Margarine or spread', '1 kg', '5eed0003-0000-4000-8000-000000000028'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Rice (parboiled)', '50 kg', '5eed0003-0000-4000-8000-000000000001'::uuid, 50),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Beans (brown or white)', '20 kg', '5eed0003-0000-4000-8000-000000000002'::uuid, 20),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Garri', '25 kg', '5eed0003-0000-4000-8000-000000000003'::uuid, 25),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Spaghetti or macaroni', '8 kg', '5eed0003-0000-4000-8000-000000000004'::uuid, 16),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Semovita or wheat meal', '8 kg', '5eed0003-0000-4000-8000-000000000005'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Yam flour (elubo)', '6 kg', '5eed0003-0000-4000-8000-000000000006'::uuid, 6),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Instant noodles', '80 packs', '5eed0003-0000-4000-8000-000000000007'::uuid, 80),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Oats', '4 kg', '5eed0003-0000-4000-8000-000000000008'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Custard or pap (ogi)', '4 kg', '5eed0003-0000-4000-8000-000000000009'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Eggs', '2 crates (60)', '5eed0003-0000-4000-8000-000000000010'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Dried fish', '2 kg', '5eed0003-0000-4000-8000-000000000011'::uuid, 20),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Stockfish', '1 kg', '5eed0003-0000-4000-8000-000000000012'::uuid, 10),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Crayfish (ground)', '800 g', '5eed0003-0000-4000-8000-000000000013'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Sardines (tin)', '16', '5eed0003-0000-4000-8000-000000000014'::uuid, 16),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Groundnuts (roasted or raw)', '4 kg', '5eed0003-0000-4000-8000-000000000015'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Vegetable oil', '10 litres', '5eed0003-0000-4000-8000-000000000016'::uuid, 10),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Palm oil', '4 litres', '5eed0003-0000-4000-8000-000000000017'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Tomato paste (tin)', '16', '5eed0003-0000-4000-8000-000000000018'::uuid, 16),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Tomatoes and pepper mix', '10 kg', '5eed0003-0000-4000-8000-000000000019'::uuid, 10),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Onions', '6 kg', '5eed0003-0000-4000-8000-000000000020'::uuid, 6),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Seasoning cubes', '6 packs', '5eed0003-0000-4000-8000-000000000021'::uuid, 6),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Salt', '2 kg', '5eed0003-0000-4000-8000-000000000022'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Curry and thyme', '5 each', '5eed0003-0000-4000-8000-000000000023'::uuid, 5),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Tea bags', '100', '5eed0003-0000-4000-8000-000000000026'::uuid, 4),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Sugar', '4 kg', '5eed0003-0000-4000-8000-000000000027'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000003'::uuid, '5eed0001-0000-4000-8000-000000000004'::uuid, 'Margarine or spread', '2 kg', '5eed0003-0000-4000-8000-000000000028'::uuid, 8),
  ('5eed0000-0000-4000-8000-000000000012'::uuid, '5eed0001-0000-4000-8000-000000000012'::uuid, 'Vegetable oil', '3 litres', '5eed0003-0000-4000-8000-000000000016'::uuid, 3)
  ) as v(package_id, option_id, item_name, quantity_text, item_id, units)
 where pi.package_id = v.package_id
   and pi.option_id is not distinct from v.option_id
   and pi.item_name = v.item_name
   and pi.quantity_text = v.quantity_text
   and pi.catalogue_item_id is null;
