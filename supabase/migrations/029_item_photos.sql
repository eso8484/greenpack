-- 029: a photo for each catalogue item.
--
-- Asked for by the owner on 2026-12-15: customers should see what they are
-- buying, not only an illustrated box. The owner photographs each item in
-- /admin/items. The storefront then shows each item's photo beside its line in
-- "What's inside". A package that is not a gift box, and has no photo of its own
-- (packages.image_url, migration 025), is pictured by the photos of what is in
-- it. Gift boxes keep the illustrated gift box until the owner uploads a photo.
--
-- Additive and nullable, so it is safe in either order with the code: the
-- storefront reads catalogue_items with select *, and an item without a photo
-- simply shows none. Only the admin's "save photo" needs this column. Writes
-- go through the service role (/api/admin/items/[id]); the public read policy
-- from 027 covers the new column. There are no column-level grants on this
-- table.
--
-- Re-runnable.

alter table public.catalogue_items
  add column if not exists image_url text;

-- https only: the value lands in an <img src> on every package page.
alter table public.catalogue_items
  drop constraint if exists catalogue_items_image_url_https;
alter table public.catalogue_items
  add constraint catalogue_items_image_url_https
  check (image_url is null or (image_url ~* '^https://' and length(image_url) <= 1000));

comment on column public.catalogue_items.image_url is
  'Public https URL of a photo of the item, uploaded in /admin/items. NULL = no photo.';
