/**
 * The columns of `shops` that anyone may read.
 *
 * `shops` is publicly readable (RLS `shops_select_all` is `true`), and the
 * public anon key ships in every page's JavaScript. So any column readable by
 * `anon` is readable by the whole internet through PostgREST, whatever the app
 * shows. Migration 031 therefore grants SELECT on exactly this list to `anon`
 * and `authenticated`. The settlement columns (`settlement_bank_code`,
 * `settlement_account_number`, `settlement_account_name`,
 * `flutterwave_subaccount_id`, `paystack_subaccount_code`) are readable only
 * with the service role (`createAdminClient()`), after the route has checked who
 * is asking.
 *
 * Use this instead of `select("*")` on `shops` with a session or public client:
 * once 031 is applied, `*` names a column those roles can't read and the whole
 * query fails ("permission denied for table shops"). The same goes for
 * `.insert(…).select()` and `.update(…).select()`, which return `*` by default.
 * Keep it in step with 031 when a column is added.
 */
// One string literal, not a concatenation: supabase-js parses the select list
// at the type level, and a plain `string` would type every row as an error.
export const SHOP_PUBLIC_COLUMNS =
  "id, owner_id, name, slug, description, short_description, category_id, category_name, location, contact, hours, images, video, tags, is_verified, is_featured, rating, review_count, created_at, updated_at, lat, lng, is_elite, images_complete";
