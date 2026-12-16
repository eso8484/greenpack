-- 031: vendors' bank details stop being public.
--
-- Found on 2026-12-16. `shops` is publicly readable (RLS `shops_select_all` is
-- `true`), and the public anon key ships in every page's JavaScript. `anon` and
-- `authenticated` held SELECT on every column, so anyone could ask PostgREST for
-- each vendor's settlement bank code, account number and account name, and
-- their Flutterwave subaccount id. Five vendors had them saved. RLS works on
-- rows, not columns, so the fix is column privileges: both roles keep SELECT on
-- every column except the five settlement columns, which are now readable only
-- with the service role (the routes that need them check who is asking first).
--
-- Deploy the code FIRST. With these grants a `select=*` on shops from the anon
-- or session client fails ("permission denied for table shops"), and the code
-- before this change used `*` in several places. The code now names its
-- columns (src/lib/shop-columns.ts, SHOP_PUBLIC_COLUMNS, which must match the
-- grant below) and reads settlement columns only with the service role.
--
-- While here, two writes the guards missed:
--  * The guards from 018 and the settlement guard run BEFORE UPDATE only, so a
--    vendor could INSERT a shop through PostgREST that was already verified,
--    featured or Elite, carried settlement details, or had a made-up rating.
--    guard_shop_insert() refuses those unless the caller is the service role
--    or an admin. The app's own insert schema (src/lib/shop-schema.ts) never
--    sends these fields, so the app is unaffected.
--  * `rating` and `review_count` could be UPDATEd by the shop's owner. They are
--    now guarded too, except when the update comes from another trigger
--    (update_shop_rating(), which recomputes them whenever a review changes).
--
-- And: check_rate_limit() is called only with the service role
-- (src/lib/rate-limit.ts), but anon could call it through PostgREST and run up
-- the counter of any key, locking someone else out of a code or a form.
--
-- Re-runnable.

begin;

-- 1. Column privileges on shops.
revoke select on public.shops from anon, authenticated;
grant select (
  id, owner_id, name, slug, description, short_description, category_id, category_name,
  location, contact, hours, images, video, tags, is_verified, is_featured, rating,
  review_count, created_at, updated_at, lat, lng, is_elite, images_complete
) on public.shops to anon, authenticated;

-- Writes are left as they are: a column-level REVOKE does nothing while the
-- table-level INSERT/UPDATE grants stand, so the settlement columns are kept
-- out of client writes by triggers instead (trg_guard_shop_settlement on
-- update, trg_guard_shop_insert below on insert).

-- 2. A new shop can't arrive pre-approved, pre-rated or with bank details.
create or replace function public.guard_shop_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_role text;
begin
  if not (
    coalesce(new.is_elite, false) or coalesce(new.is_verified, false) or coalesce(new.is_featured, false)
    or coalesce(new.rating, 0) <> 0 or coalesce(new.review_count, 0) <> 0
    or new.settlement_bank_code is not null or new.settlement_account_number is not null
    or new.settlement_account_name is not null or new.flutterwave_subaccount_id is not null
    or new.paystack_subaccount_code is not null
  ) then
    return new;
  end if;

  -- Service role (the admin client): the trusted path.
  if auth.uid() is null then
    return new;
  end if;

  select role into caller_role from public.profiles where id = auth.uid();
  if caller_role = 'admin' then
    return new;
  end if;

  raise exception 'A new shop starts unverified and unrated, without settlement details'
    using errcode = '42501';
end;
$$;

revoke execute on function public.guard_shop_insert() from public, anon, authenticated;

drop trigger if exists trg_guard_shop_insert on public.shops;
create trigger trg_guard_shop_insert
  before insert on public.shops
  for each row execute function public.guard_shop_insert();

-- 3. Rating and review count: only reviews (through update_shop_rating()), the
--    service role or an admin may change them.
create or replace function public.guard_shop_elite_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_role text;
begin
  if
    new.is_elite is not distinct from old.is_elite
    and new.is_verified is not distinct from old.is_verified
    and new.is_featured is not distinct from old.is_featured
    and new.rating is not distinct from old.rating
    and new.review_count is not distinct from old.review_count
  then
    return new;
  end if;

  -- Service-role bypass: the trusted path used by the admin review route.
  if auth.uid() is null then
    return new;
  end if;

  -- update_shop_rating() recomputes the rating from inside the reviews trigger,
  -- under the reviewer's own session. Let a nested trigger change the two
  -- numbers, and nothing else.
  if pg_trigger_depth() > 1
    and new.is_elite is not distinct from old.is_elite
    and new.is_verified is not distinct from old.is_verified
    and new.is_featured is not distinct from old.is_featured
  then
    return new;
  end if;

  select role into caller_role from public.profiles where id = auth.uid();
  if caller_role = 'admin' then
    return new;
  end if;

  raise exception 'Elite, verified, featured and rating are set by GreenPack only'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_guard_shop_elite on public.shops;
create trigger trg_guard_shop_elite
  before update of is_elite, is_verified, is_featured, rating, review_count on public.shops
  for each row execute function public.guard_shop_elite_change();

-- 4. The rate limiter is the server's, not the public's.
revoke execute on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

commit;
