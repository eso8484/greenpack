/**
 * The storefront's operating mode — one switch, read on the server.
 *
 * `FOODSTUFF_ONLY` (default **on**) turns GreenPack into a single-seller food
 * store: Green Pack Delight sells its own packages, and every other marketplace
 * category, shop, product, service, and the whole vendor portal is hidden — not
 * deleted. Flip it to `false` and the marketplace returns with no data lost.
 *
 * What the switch governs, and where:
 *   - `src/middleware.ts` — redirects the closed marketplace routes (`/browse`,
 *     `/shop/*`, `/sell`, `/vendor/*`, `/seller/*`, `/foodstuff`) to `/packages`,
 *     closes the vendor host, and refuses the vendor/marketplace write APIs.
 *   - `src/lib/catalog-visibility.ts` — while it is on, every public catalogue
 *     read honours `categories.is_visible`; while it is off, nothing is filtered.
 *   - `src/app/layout.tsx` → `AppChrome` → `StorefrontModeProvider` — the client
 *     chrome (nav, footer, search, wishlist) reads the same answer as a prop, so
 *     the server stays the only place the env var is read.
 *
 * Server-only on purpose: no `NEXT_PUBLIC_` prefix, so the value is read at
 * request time (the app is fully dynamic) rather than inlined at build time.
 * Changing it is an environment change plus a redeploy — never a code change.
 *
 * The parse fails toward ON. A typo such as `FOODSTUFF_ONLY=flase` keeps the
 * store in its safe, launch configuration instead of silently reopening the
 * marketplace and the vendor sign-up.
 */
export function isFoodstuffOnly(): boolean {
  const raw = process.env.FOODSTUFF_ONLY?.trim().toLowerCase();
  if (!raw) return true;
  return !["false", "0", "off", "no"].includes(raw);
}

/**
 * The one seller. Every package reads "Sold by Green Pack Delight" — there are
 * no shop names and no vendor badges on a package, by the owner's decision.
 */
export const SELLER_NAME = "Green Pack Delight";

/**
 * The single marketplace category the packages belong to. It is a row in the
 * `categories` table (migration 024) like the other 45, so the admin
 * Categories screen can switch it off — which hides every package, exactly as
 * hiding any other category hides its shops.
 */
export const FOODSTUFF_CATEGORY_ID = "foodstuff";

/**
 * What every vendor entry point answers while FOODSTUFF_ONLY is on — sign-up,
 * sign-in (password, code, Google), and password reset (build prompt §13.5:
 * "no vendor sign-up, no vendor login and no vendor pages"). Vendor records are
 * untouched; the doors reopen when the switch is turned off.
 */
export const VENDOR_PORTAL_CLOSED_MESSAGE =
  "Green Pack Delight is the only seller for now, so vendor accounts are closed. If you're shopping, sign in as a customer.";
