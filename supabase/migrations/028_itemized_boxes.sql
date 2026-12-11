-- 028_itemized_boxes.sql — every line of every live box is a priced item
--
-- Asked for on 2026-12-11: "every item should show the price … so they know what totals to
-- 80,000 naira … if they add 2, the total price changes, and the total price by that item also
-- changes". The storefront can only price a line that points at a catalogue item with a unit, so
-- this links the lines that still had none:
--
--   * Powdered milk and the chocolate/malt drink in the Student, Family and Large Family boxes.
--     Their quantities (400 g, 900 g, 1.8 kg, 3.6 kg) are not whole numbers of any real pack, so
--     they are counted in 100 g: 4, 9, 18, 36 units — every quantity stays exactly as written.
--   * Every line of the four gift boxes. The brief gave most of them no quantity; the quantities
--     here are the ones the estimated prices of 2026-12-11 were built from, written down so the
--     shopper can see them — the owner's to change in /admin/packages. A gift line that names a
--     core item (rice, tomato paste, seasoning, curry and thyme, sugar, milk, chocolate drink) now
--     points at that core item, so it is priced the same everywhere; the three gift-only
--     duplicates that are no longer used are switched off (never deleted).
--   * The gift wrap, ribbon and card stays a fixed line, not stock (as in 027).
--
-- Data only and re-runnable. Like 025 and 027 it sets NO prices: the seed never invents them.
-- Where a unit changes on an item that is already priced (milk and malt went from "400 g refill"
-- to "100 g"), the price must be changed in the same transaction — production's was.
--
-- Source of truth for the same data: src/lib/data/packages.ts (the dual path).

-- 1. Units for the items that had none (and 100 g for milk and malt).
update public.catalogue_items as c
set unit_label = v.unit_label, updated_at = now()
from (values
  ('5eed0003-0000-4000-8000-000000000024'::uuid, '100 g'),   -- Powdered milk
  ('5eed0003-0000-4000-8000-000000000025'::uuid, '100 g'),   -- Chocolate or malt drink
  ('5eed0003-0000-4000-8000-000000000029'::uuid, 'pack'),    -- Biscuits and cookies
  ('5eed0003-0000-4000-8000-000000000030'::uuid, 'bar'),     -- Chocolate
  ('5eed0003-0000-4000-8000-000000000031'::uuid, 'bottle'),  -- Juice or malt drinks
  ('5eed0003-0000-4000-8000-000000000032'::uuid, 'pack'),    -- Popcorn
  ('5eed0003-0000-4000-8000-000000000033'::uuid, 'jar'),     -- Groundnuts (gift jar)
  ('5eed0003-0000-4000-8000-000000000034'::uuid, 'pack'),    -- Small cake mix
  ('5eed0003-0000-4000-8000-000000000037'::uuid, 'pack'),    -- Spices
  ('5eed0003-0000-4000-8000-000000000038'::uuid, 'bottle'),  -- Drinks
  ('5eed0003-0000-4000-8000-000000000039'::uuid, 'pack'),    -- Biscuits
  ('5eed0003-0000-4000-8000-000000000041'::uuid, '500 g'),   -- Dates
  ('5eed0003-0000-4000-8000-000000000042'::uuid, 'set'),     -- Tea and chocolate drink
  ('5eed0003-0000-4000-8000-000000000043'::uuid, 'jar'),     -- Honey
  ('5eed0003-0000-4000-8000-000000000044'::uuid, 'treat')    -- Small sweet treat
) as v(id, unit_label)
where c.id = v.id;

-- 2. The gift-only duplicates of core items: their lines now point at the core item.
update public.catalogue_items
set is_active = false, updated_at = now()
where id in (
  '5eed0003-0000-4000-8000-000000000035',  -- Rice            → Rice (parboiled)
  '5eed0003-0000-4000-8000-000000000036',  -- Tomato paste    → Tomato paste (tin)
  '5eed0003-0000-4000-8000-000000000040'   -- Chocolate drink → Chocolate or malt drink
);

-- 3. Link the lines. Matched on (option, item name), which 025/027 seeded once per size.
update public.package_items as p
set catalogue_item_id = v.item_id, units = v.units, quantity_text = coalesce(v.quantity_text, p.quantity_text)
from (values
  -- Student · Single, Student · Student, Family, Large Family
  ('5eed0001-0000-4000-8000-000000000001'::uuid, 'Powdered milk',           '5eed0003-0000-4000-8000-000000000024'::uuid,  4, null::text),
  ('5eed0001-0000-4000-8000-000000000002'::uuid, 'Powdered milk',           '5eed0003-0000-4000-8000-000000000024'::uuid,  9, null),
  ('5eed0001-0000-4000-8000-000000000003'::uuid, 'Powdered milk',           '5eed0003-0000-4000-8000-000000000024'::uuid, 18, null),
  ('5eed0001-0000-4000-8000-000000000004'::uuid, 'Powdered milk',           '5eed0003-0000-4000-8000-000000000024'::uuid, 36, null),
  ('5eed0001-0000-4000-8000-000000000001'::uuid, 'Chocolate or malt drink', '5eed0003-0000-4000-8000-000000000025'::uuid,  4, null),
  ('5eed0001-0000-4000-8000-000000000002'::uuid, 'Chocolate or malt drink', '5eed0003-0000-4000-8000-000000000025'::uuid,  9, null),
  ('5eed0001-0000-4000-8000-000000000003'::uuid, 'Chocolate or malt drink', '5eed0003-0000-4000-8000-000000000025'::uuid, 18, null),
  ('5eed0001-0000-4000-8000-000000000004'::uuid, 'Chocolate or malt drink', '5eed0003-0000-4000-8000-000000000025'::uuid, 36, null),
  -- Birthday
  ('5eed0001-0000-4000-8000-000000000011'::uuid, 'Biscuits and cookies',    '5eed0003-0000-4000-8000-000000000029'::uuid,  5, '5 packs'),
  ('5eed0001-0000-4000-8000-000000000011'::uuid, 'Chocolate',               '5eed0003-0000-4000-8000-000000000030'::uuid,  2, '2 bars'),
  ('5eed0001-0000-4000-8000-000000000011'::uuid, 'Juice or malt drinks',    '5eed0003-0000-4000-8000-000000000031'::uuid,  6, '6 bottles'),
  ('5eed0001-0000-4000-8000-000000000011'::uuid, 'Popcorn',                 '5eed0003-0000-4000-8000-000000000032'::uuid,  3, '3 packs'),
  ('5eed0001-0000-4000-8000-000000000011'::uuid, 'Groundnuts',              '5eed0003-0000-4000-8000-000000000033'::uuid,  1, '1 jar'),
  ('5eed0001-0000-4000-8000-000000000011'::uuid, 'Small cake mix',          '5eed0003-0000-4000-8000-000000000034'::uuid,  1, '1 pack'),
  -- Festive Season (its 3 litres of vegetable oil were linked by 027)
  ('5eed0001-0000-4000-8000-000000000012'::uuid, 'Rice',                    '5eed0003-0000-4000-8000-000000000001'::uuid, 10, '10 kg'),
  ('5eed0001-0000-4000-8000-000000000012'::uuid, 'Tomato paste',            '5eed0003-0000-4000-8000-000000000018'::uuid,  4, '4 tins'),
  ('5eed0001-0000-4000-8000-000000000012'::uuid, 'Seasoning cubes',         '5eed0003-0000-4000-8000-000000000021'::uuid,  2, '2 packs'),
  ('5eed0001-0000-4000-8000-000000000012'::uuid, 'Curry and thyme',         '5eed0003-0000-4000-8000-000000000023'::uuid,  1, '1 each'),
  ('5eed0001-0000-4000-8000-000000000012'::uuid, 'Spices',                  '5eed0003-0000-4000-8000-000000000037'::uuid,  3, '3 packs'),
  ('5eed0001-0000-4000-8000-000000000012'::uuid, 'Drinks',                  '5eed0003-0000-4000-8000-000000000038'::uuid,  7, '7 bottles'),
  ('5eed0001-0000-4000-8000-000000000012'::uuid, 'Biscuits',                '5eed0003-0000-4000-8000-000000000039'::uuid,  3, '3 packs'),
  -- Wedding and Naming
  ('5eed0001-0000-4000-8000-000000000013'::uuid, 'Rice',                    '5eed0003-0000-4000-8000-000000000001'::uuid,  5, '5 kg'),
  ('5eed0001-0000-4000-8000-000000000013'::uuid, 'Sugar',                   '5eed0003-0000-4000-8000-000000000027'::uuid,  2, '1 kg'),
  ('5eed0001-0000-4000-8000-000000000013'::uuid, 'Powdered milk',           '5eed0003-0000-4000-8000-000000000024'::uuid,  4, '400 g'),
  ('5eed0001-0000-4000-8000-000000000013'::uuid, 'Chocolate drink',         '5eed0003-0000-4000-8000-000000000025'::uuid,  4, '400 g'),
  ('5eed0001-0000-4000-8000-000000000013'::uuid, 'Biscuits',                '5eed0003-0000-4000-8000-000000000039'::uuid,  3, '3 packs'),
  ('5eed0001-0000-4000-8000-000000000013'::uuid, 'Dates',                   '5eed0003-0000-4000-8000-000000000041'::uuid,  1, '500 g'),
  ('5eed0001-0000-4000-8000-000000000013'::uuid, 'Groundnuts',              '5eed0003-0000-4000-8000-000000000033'::uuid,  1, '1 jar'),
  ('5eed0001-0000-4000-8000-000000000013'::uuid, 'Drinks',                  '5eed0003-0000-4000-8000-000000000038'::uuid,  5, '5 bottles'),
  -- Thank You
  ('5eed0001-0000-4000-8000-000000000014'::uuid, 'Tea and chocolate drink', '5eed0003-0000-4000-8000-000000000042'::uuid,  1, '1 set (25 tea bags + 400 g chocolate drink)'),
  ('5eed0001-0000-4000-8000-000000000014'::uuid, 'Biscuits',                '5eed0003-0000-4000-8000-000000000039'::uuid,  3, '3 packs'),
  ('5eed0001-0000-4000-8000-000000000014'::uuid, 'Groundnuts',              '5eed0003-0000-4000-8000-000000000033'::uuid,  1, '1 jar'),
  ('5eed0001-0000-4000-8000-000000000014'::uuid, 'Dates',                   '5eed0003-0000-4000-8000-000000000041'::uuid,  1, '500 g'),
  ('5eed0001-0000-4000-8000-000000000014'::uuid, 'Honey',                   '5eed0003-0000-4000-8000-000000000043'::uuid,  1, '1 jar'),
  ('5eed0001-0000-4000-8000-000000000014'::uuid, 'Small sweet treat',       '5eed0003-0000-4000-8000-000000000044'::uuid,  1, '1 treat')
) as v(option_id, item_name, item_id, units, quantity_text)
where p.option_id = v.option_id and p.item_name = v.item_name;
