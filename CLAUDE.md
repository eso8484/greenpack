# GreenPack

## Overview
**Current release: Green Pack Delight — Simple Luxury Packages.** The site runs in
**Foodstuff-only mode** (`FOODSTUFF_ONLY`, default on): Green Pack Delight is the only seller and sells
its own food **packages** — Student (Single / Student), Family, Large Family, and one gift package per
occasion — delivered across Abuja. The marketplace below is **hidden, not deleted**; it returns when the
switch is turned off. Read **Foodstuff-only mode & packages** before touching the storefront.

GreenPack (brand: **Green Pack Delight**) is also a Nigerian service and shop discovery platform (the
marketplace). Vendors list businesses with video showcases, products, and services (laundry, barbershop, phone repair, fashion, food, etc.). Customers browse, discover, and connect with providers via phone, WhatsApp, or inquiry form. Couriers handle deliveries end-to-end.

**Backend**: Supabase (PostgreSQL + Auth + RLS). Falls back to mock TypeScript data when `NEXT_PUBLIC_SUPABASE_URL` is not configured.

## Tech Stack
- **Next.js 16.4.6** — App Router, TypeScript, Turbopack (16.2.6 until 2026-12-16; upgraded for security fixes, with `eslint-config-next` 16.4.6, zod 4.6, nodemailer 10)
- **Vercel** — functions pinned to `dub1` (Dublin) in `vercel.json`, next to the database (eu-west-1). They ran in `iad1` (Washington) before, so every database query crossed the Atlantic
- **React 19**
- **Tailwind CSS v3** — class-based dark mode (`darkMode: "class"`)
- **Framer Motion** — animations (`whileHover`, `whileTap`, `AnimatePresence`)
- **Sonner** — toast notifications
- **next-themes** — dark mode toggle (ThemeProvider wraps app)
- **Supabase** — Auth, PostgreSQL DB, Row Level Security (RLS), SSR client via `@supabase/ssr`
- **Termii** — Nigerian SMS API for courier/delivery notifications
- **Currency**: Nigerian Naira (NGN), symbol: `₦`

## Commands
```bash
npm run dev        # Start dev server (Turbopack)
npm run build      # Production build
npm run start      # Start production server
npm run lint       # ESLint
npm run smoke      # Read-only checks of the live site (pages, redirects, closed APIs, headers,
                   # admin host 404s, private shop columns). `npm run smoke -- <url>` for another
                   # host; `node --env-file=.env.local scripts/smoke.mjs` adds the database checks;
                   # SMOKE_VOICE_URL=https://… adds the voice server. Exit code 1 on any failure
```

## Project Structure
```
src/
├── app/
│   ├── layout.tsx                  # Root: ThemeProvider > CartProvider > Header + Footer + Toaster
│   ├── page.tsx                    # Homepage
│   ├── globals.css                 # Tailwind + dark mode body/scrollbar
│   ├── loading.tsx                 # Global loading state
│   ├── not-found.tsx               # 404 page
│   ├── browse/page.tsx             # Browse/listings
│   ├── shop/[shopId]/page.tsx      # Shop detail (generateStaticParams)
│   ├── cart/page.tsx               # Cart
│   ├── checkout/page.tsx           # Checkout
│   ├── help/page.tsx               # Help Center with FAQs
│   ├── contact-support/page.tsx    # Floating support widget + assistant/live-agent handoff
│   ├── search/page.tsx             # Search results
│   ├── wishlist/page.tsx           # Saved/wishlisted shops
│   ├── profile/page.tsx            # Customer profile (auth required)
│   ├── login/page.tsx              # Login
│   ├── register/page.tsx           # Register (customer)
│   ├── signup/page.tsx             # Customer signup (?role=vendor redirects to vendor host)
│   ├── sell/page.tsx               # Become a vendor landing
│   ├── become-courier/page.tsx     # Become a courier landing
│   ├── vendor/dashboard/page.tsx   # Vendor dashboard (role: vendor/admin)
│   ├── seller/                     # Seller management pages
│   │   ├── dashboard/page.tsx      # Dashboard — also the entry point to /seller/elite
│   │   ├── shop/page.tsx           # Shop editor (category picker is grouped)
│   │   └── elite/page.tsx          # Elite Partner — status card + application form
│   ├── admin/
│   │   ├── layout.tsx              # Admin layout — Server Component (keeps `metadata`), renders AdminShell
│   │   ├── page.tsx                # Chooser — the three action queues, plus the support console
│   │   ├── couriers/page.tsx       # Courier applications queue
│   │   ├── vendors/page.tsx        # Elite applications queue
│   │   ├── outreach/page.tsx       # Image outreach — email the owners of shops missing images
│   │   ├── support/page.tsx        # Support agent console
│   │   └── verify/page.tsx         # Google Authenticator step — set up once, then a code per sign-in
│   ├── courier/
│   │   ├── layout.tsx              # Courier layout — Server Component (keeps `metadata`), renders CourierShell
│   │   ├── register/page.tsx       # Courier application form — same path on all hosts
│   │   └── dashboard/page.tsx      # Courier dashboard (role: courier/admin) — served at /dashboard on the hub
│   ├── terms/page.tsx              # Terms of service
│   ├── privacy/page.tsx            # Privacy policy
│   └── api/
│       ├── admin/
│       │   ├── couriers/           # Courier queue + per-application review (admin)
│       │   ├── outreach/           # GET the unlisted queue | POST a test or a real send (admin)
│       │   └── vendors/            # Elite queue + per-application review (admin)
│       ├── auth/callback/          # Supabase auth callback (OAuth/magic link)
│       ├── auth/phone-signin/      # POST — phone + password sign-in, done on the server (replaced verify/phone-lookup)
│       ├── couriers/apply/         # POST — courier application
│       ├── deliveries/             # GET all | POST create delivery
│       │   ├── available/          # GET available jobs for couriers
│       │   └── [id]/               # GET/PATCH specific delivery
│       ├── orders/                 # GET all | POST create order
│       │   └── [orderId]/          # GET/PATCH specific order
│       ├── products/               # Products CRUD
│       ├── profile/                # GET/PATCH current user profile
│       ├── reviews/                # Reviews CRUD
│       ├── seller/elite/           # GET own application | POST apply (vendor session)
│       ├── seller/shop/image/      # AI shop image — complete but DORMANT: no UI caller today
│       ├── shops/                  # Shops CRUD
│       ├── support/
│       │   ├── tickets/            # Customer support tickets + chat messages API
│       │   └── agent/
│       │       ├── events/         # Agent webhook-style events (assign/reply/resolve/reopen)
│       │       └── tickets/        # Admin agent console APIs (list/manage tickets/messages)
│       ├── upload/                 # POST — image upload to Supabase Storage, validated by magic
│       │                           # bytes (never the client's declared MIME)
│       └── verify/                 # OTP verification endpoint
├── components/
│   ├── ui/           # Button, Card, Badge, Rating, PriceTag, Input, EmptyState, Skeleton, Toaster,
│   │                 # ImageUpload, ImageGalleryUpload, MakeImageWithGoogle, VideoUpload
│   ├── layout/       # Header, Footer, MobileNav, SearchBar, ThemeToggle, AppChrome
│   ├── courier/      # CourierShell — the courier hub's own top bar (no sidebar; it is one page)
│   ├── admin/        # AdminShell — the console's top bar, its five-page nav, and a sign-out
│   ├── providers/    # ThemeProvider (next-themes wrapper)
│   ├── auth/         # OTPInput, PasswordStrength
│   ├── home/         # HeroSection, TrendingShops, FeaturedShops, DiscoveryWall, ShopTile,
│   │                 # VideoHighlights, HowItWorks, StatsBand, TrustSection, CTABanner
│   │                 # (no CategoryNav — the homepage's category entry point is CategoryRail,
│   │                 # which lives with the browsing UI in components/browse/)
│   ├── browse/       # CategorySidebar (+ its CategoryRail named export, the homepage's
│   │                 # collapsed rail), ShopCard, ShopGrid, FilterBar — sidebar and rail
│   │                 # share one SubcategoryPanel, so the taxonomy renders from one place
│   ├── shop/         # ShopHeader, VideoShowcase, ServiceList, ServiceCard,
│   │                 # ProductGrid, ProductCard, ShopContactInfo, ReviewSection, ReviewCard
│   ├── cart/         # CartItem, CartItemList, CartSummary
│   ├── checkout/     # ContactForm, OrderReview, CheckoutSummary
│   └── help/         # FAQAccordion, CategoryCard
├── lib/
│   ├── data/         # shops.ts, categories.ts, services.ts, products.ts, reviews.ts, faqs.ts (mock fallback)
│   ├── db.ts         # DB access layer — Supabase queries with mock fallback + snake_case→camelCase mappers
│   ├── supabase/
│   │   ├── client.ts # Browser Supabase client (createBrowserClient)
│   │   ├── server.ts # Server Supabase client (createServerClient with cookies)
│   │   └── admin.ts  # Admin client (service_role key — server-only)
│   ├── termii.ts     # Termii SMS helpers (sendSMS, notifyCourier*, notifyVendor*, notifyCustomer*)
│   ├── vendor-identity.ts # Split vendor/customer accounts — the only home for the synthetic-address rule
│   ├── account-identity.ts # Role-scoped registration gate — pre-OTP conflict check per lane + courier attach resolver
│   ├── hosts.ts      # Multi-host helpers — isVendorHost(), isCourierHost(), isAdminHost(), vendorUrl(), courierUrl(), adminUrl(), siteUrl()
│   ├── utils.ts      # formatPrice, filterShops, cn(), BLUR_PLACEHOLDER, etc.
│   └── constants.ts  # SITE_NAME, CURRENCY, CURRENCY_SYMBOL
├── hooks/            # useCart.ts, useSearch.ts
├── context/          # CartContext.tsx (useReducer: ADD, REMOVE, UPDATE, CLEAR)
├── middleware.ts     # Auth + role-based route protection + the closed vendor, courier, and admin hosts
└── types/            # index.ts (Shop, Service, Product, Review, CartItem, etc.)

supabase/
└── migrations/
    ├── 001_initial_schema.sql                       # profiles, shops, services, products, orders, reviews, deliveries
    └── 002_verification_and_profile_update.sql      # verification_otps, profile fields (DOB, email/phone_verified, terms)
  └── 003_support_tickets.sql                      # support_tickets, support_messages, RLS policies
  └── … up to 016
  └── 017_vendor_accounts.sql                      # profiles.email, vendor-only unique index, handle_new_user() email
  └── 018_elite_vendors.sql                        # shops.is_elite, elite_applications, trg_guard_shop_elite
  └── 019_backfill_shop_category_ids.sql           # slug→id repair for seeded category_id (no-op in prod)
  └── 020_shop_image_generations.sql               # AI shop-image usage ledger — the per-vendor daily cap
  └── 021_shop_images_complete.sql                 # shops.images_complete generated column — the display rule in SQL
  └── 022_shop_image_outreach.sql                  # image-outreach send ledger — server-written, RLS with no policies
  └── 023_foodstuff_orders.sql                     # foodstuff_baskets & foodstuff_orders tables + RLS policies (NOT applied in prod)
  └── 024_categories_visibility.sql                # categories.is_visible (Foodstuff on, 45 off) + admin_audit_log (applied in prod)
  └── 025_packages.sql                             # packages/options/items + seed, admin_upsert_package(), order-line columns, idempotency key (applied in prod)
  └── 026_orders_server_writes.sql                 # customers lose INSERT/UPDATE on orders + order_items — deploy the code FIRST (applied in prod)
  └── 027_customisation_and_assistant.sql          # catalogue_items (unpriced seed), package_items links, order snapshot, store_settings, ai_requests (applied in prod)
  └── 028_itemized_boxes.sql                       # every live line linked (milk/malt per 100 g, gift lines with quantities) — apply WITH the repricing
  └── 029_item_photos.sql                          # catalogue_items.image_url (https only) — item photos (applied in prod)
  └── 030_voice.sql                                # ai_requests.task allows 'voice' and 'speak' (applied in prod)
  └── 031_shop_settlement_private.sql              # shops: bank details hidden from the public, privileged columns guarded — deploy the code FIRST (applied in prod)
```

`src/lib/vendor-identity.ts` — the one home for the split vendor/customer identity rule (see
**Vendor Accounts**).

## Routes

| Route | Type | Auth | Description |
|-------|------|------|-------------|
| `/` | Server | — | **Foodstuff-only mode:** hero, core row, Occasional row, trust strip — nothing else. The hero is the **AI shopping assistant's** while it is on (`AssistantHomeHero`), the package hero when it is off. **Marketplace mode:** homepage — hero, then shops (trending, featured, discovery). **No category grid in the body**: the only category affordance is a collapsed `absolute` **top-left** rail (`CategoryRail`), whose subcategory panels expand rightward on hover. It sits over the hero and scrolls away with it — it must never hang over a section below |
| `/browse` | Server | — | Browse shops — supports `?category=X&q=Y&sort=Z&verified=true` |
| `/shop/[shopId]` | Server | — | Shop detail — video, services, products, reviews, contact info |
| `/search` | Server | — | Search results page |
| `/cart` | Client | — | Cart management — grouped by shop, quantity controls |
| `/checkout` | Client | — | Contact form + order review, success state clears cart |
| `/wishlist` | Client | — | Saved/wishlisted shops |
| `/help` | Client | — | Help Center — FAQ categories, search, accordion Q&A |
| `/contact-support` | Client | — | Floating support chat widget with assistant triage and live-agent ticket handoff |
| `/login` | Client | — | Supabase Auth login — `?mode=vendor` selects the vendor lane |
| `/register` | Client | — | Customer registration |
| `/signup` | Client | — | Customer signup — `?role=vendor` sends you to the vendor host's `/vendor/register` |
| `/sell` | Server | — | Become a vendor landing page |
| `/become-courier` | Server | — | Become a courier landing page — on the courier host it is rewritten onto `/` |
| `/profile` | Client | ✅ Required | Customer profile management |
| `/vendor/dashboard` | Client | ✅ vendor/admin | Vendor dashboard — orders, revenue, listings |
| `/seller` | Client | ✅ vendor/admin | Seller management pages |
| `/seller/elite` | Client | ✅ vendor/admin | Elite Partner — apply, and see the status of an application; `/elite` on the vendor host |
| `/courier/dashboard` | Client | ✅ courier/admin | Courier dashboard — available jobs, delivery tracking; served at `/dashboard` on the courier host |
| `/courier/register` | Client | — | Courier application form — the same path on every host |
| `/admin` | Server | ✅ admin | Chooser — links the three review queues and the support console |
| `/admin/vendors` | Client | ✅ admin | Elite applications queue — approve grants homepage placement, decline explains itself |
| `/admin/support` | Client | ✅ admin | Internal support agent console — queue, assignment, replies, resolution |
| `/admin/couriers` | Client | ✅ admin | Courier applications queue — approve flips the applicant's `profiles.role` to `courier` |
| `/admin/outreach` | Client | ✅ admin | Image outreach — email the owners of shops that are missing images, one at a time or in bulk |
| `/admin/foodstuff` | Client | ✅ admin | Foodstuff market runs queue — active Abuja orders, paper receipt audits, and price reconciliations |
| `/packages` | Server | — | The store: header band, the three core cards (fixed order), the Occasional row, the trust strip |
| `/packages/[slug]` | Server | — | One package: size selector, What's inside, notes, gift note, Add to cart. Hidden/unknown → real 404 |
| `/admin/orders` | Client | ✅ admin | Staff order queue — package, size and gift note per line; status moves; links to the packing slip |
| `/admin/orders/[id]` | Client | ✅ admin | Printable packing slip with the per-size contents as a tick-list |
| `/admin/packages` | Client | ✅ admin | List / add / edit / hide packages; `/admin/packages/[id]` (or `new`) is the editor |
| `/admin/categories` | Client | ✅ admin | One visibility switch per category, audit-logged |
| `/admin/items` | Client | ✅ admin | Items & prices — price each item per unit, add each item's photo; the "Let customers change what's inside" switch |
| `/admin/assistant` | Client | ✅ admin | Shopping assistant — on/off switch, model status, asked → added → bought, items asked for but not stocked |
| `/admin/verify` | Client | ✅ admin (aal1) | Google Authenticator: QR set-up on the first sign-in, the 6-digit code on every sign-in after. The one console page open before the code |
| `/foodstuff` | Client | — | **Closed in Foodstuff-only mode** (308 → `/packages`). Legacy market-run ordering; its tables were never migrated in prod |
| `/foodstuff/order/[orderId]` | Client | — | Foodstuff order live tracking & paper receipt verification view |
| `/terms` | Server | — | Terms of service |
| `/privacy` | Server | — | Privacy policy |

Every `/admin/*` route above is served on the **admin console host**, not the customer site —
`greenpackdelight.com/admin` hands over to `admin.greenpackdelight.com` (see **Multi-Host Setup**).
The paths do not change there, so this table describes the console host directly. Neither the
`/admin` entry in `ROLE_REQUIRED` nor `hideIfUnauthorized`'s `/admin` prefix needs a per-page
addition: both match by prefix, so `/admin/couriers`, `/admin/vendors`, `/admin/outreach`, and
`/admin/support` are covered by the one entry.

## Architecture Patterns

### Foodstuff-only mode & packages (the launch configuration)
Source brief: "Green Pack Delight: Simple Luxury Packages — Developer Build Prompt". Rule from it:
**if a feature is not in its sections 3–9 (plus §13), it is not in this release** — no tiers, no Royal
Reserve, no hamper builder, no subscriptions, no loyalty, no Soup.

**The switch.** `isFoodstuffOnly()` in `src/lib/storefront-mode.ts` reads `FOODSTUFF_ONLY`
(server-only, default **on**, parses toward on — only `false/0/off/no` turn it off). The root layout
reads it once and passes it through `AppChrome` → `StorefrontModeProvider`; client code calls
`useStorefrontMode()`, **never `process.env`**. While on:

| Where | Behaviour |
|---|---|
| `src/middleware.ts` (before the Supabase client is created) | `/browse`, `/shop/*`, `/sell`, `/vendor/*`, `/seller/*`, `/foodstuff` → **308** to `/packages` with `Cache-Control: no-store` (so the permanent redirect stays reversible for returning visitors) and `X-Robots-Tag: noindex`. `/foodstuff/order/*` stays open (past orders). `/login?mode=vendor` and `/signup?role=vendor` → 307 with the param stripped. The vendor host redirects everything to `siteUrl("/packages")` (its `/api` answers 403). `/api/seller/*`, `/api/vendor/*`, `/api/foodstuff*` and non-GET `/api/shops|products|services*` → 403 JSON (`/api/foodstuff*` since 2026-12-16: its tables were never migrated, and its mock fallback served demo orders to anyone). Courier and admin hosts: untouched |
| Auth routes | `email-otp/start`, `email-otp/complete`, `reset/request`, `verify/send-email` (role=vendor) refuse the vendor lane with `VENDOR_PORTAL_CLOSED_MESSAGE`; the OAuth callback sends a vendor lane to `/login?error=vendor_closed` |
| Homepage / header / footer / help | Hero (AI-first while the assistant is on) + core row + Occasional row + trust strip only; nav is Home, Packages, Help, Cart, Account; no vendor links; package FAQs (`src/lib/data/faqs.ts`; the marketplace set is kept in `faqs-marketplace.ts`) |
| Search | `/api/search/suggest`, `/api/search`, `/search` return **packages only** (`src/lib/package-search.ts`, matched on name, occasion and every item inside) |

The marketplace code is kept and lazy-loaded (`next/dynamic`) where it shares a route
(`MarketplaceHome`, `MarketplaceSearchResults`, `MarketplaceWishlist`) so its client code and mock data
never ship on the food store's pages.

**Category visibility** (`src/lib/catalog-visibility.ts`, table `categories` from migration 024). The
taxonomy still renders from `src/lib/data/categories.ts`; the table only owns `is_visible`. Applied only
while the switch is on (`null` = unrestricted when off). Two load-bearing properties: it **fails
closed** (unreadable table → "Foodstuff only"), and answers are cached **30 s per instance** (the admin
toggle clears its own instance) — the brief's "within one minute". Packages are public iff the
`foodstuff` row is visible. Public shop reads (`/api/shops`, `/api/shops/[id]` + products/services,
`/api/reviews`, the cart sweep, POST `/api/orders` marketplace lines) all apply it.

**Packages** (migration 025, types in `src/types/packages.ts`). `packages` → `package_options` (the size;
`price_ngn` **NULL = not priced**: shown as "Price coming soon", refused by the cart and the order API)
→ `package_items` (one row per line per option, `group_label` heading; a size with no row for an item
doesn't include it — the brief's "None"). `category` on a package is its *kind*
(student/family/large_family/occasional/soup), not the marketplace category. Soup is seeded
`is_active = false` (hidden, not deleted). **The seed prices nothing — the brief says never invent
prices; the owner sets them in `/admin/packages`.**

Dual path, one catalogue: `src/lib/data/packages.ts` (fixed UUIDs) is both the mock path and the source
the SQL seed was generated from. `src/lib/packages.ts` reads through `createPublicClient()` (anon,
cookie-less — RLS decides) memoized per request with React `cache()`; a failed DB read falls back to the
seed, which is safe **because the seed is unpriced**. `resolvePurchasableOptions()` is the only source of
prices; with `requireDatabase` it refuses rather than trusting the fallback (cart endpoints and orders
use it — otherwise a DB outage would "un-price" and the cart sweep would empty carts).

**Cart → order → payment.** The cart is browser-side; `POST /api/cart/items` is the server gate that
returns the canonical line (`pkg:<packageId>:<optionId>`), `POST /api/cart/validate` sweeps a restored
cart on load and on sign-in and reports removals. `POST /api/orders` takes package lines as
`{item_type:"package", package_id, package_option_id, quantity, gift_note}` only — name, size label and
price come from the DB; delivery is **computed server-side** from the hub (`src/lib/delivery-hub.ts`,
`GPD_HUB_*`, same ₦2,000 + ₦500/km capped ₦5,000 formula, refused beyond 60 km = outside FCT);
packages cannot be mixed with marketplace lines. `idempotency_key` (unique per customer, migration 025)
makes a double tap return the same order, even when requests race. Package orders pay the **main**
Flutterwave account (no subaccount split; `platform_fee = subtotal`, `vendor_payout = 0`), initialize
reuses a link minted in the last 30 min, and verify/webhook recover the order from the `tx_ref`
(`orderIdFromTxRef`) if a customer pays through an older link. Delivery legs pick up from the hub.
`sendOrderPaidEmails()` (customer confirmation + staff packing notice to `ORDERS_NOTIFY_EMAIL`) runs
**only** in the request that flipped unpaid → paid, so repeated webhooks never resend.

**Admin.** `admin_upsert_package(p_package, p_options, p_items)` saves a package, its sizes and its full
item list **atomically**; EXECUTE is revoked from anon/authenticated (service role only). Every admin
catalogue, order-status and category change is written to `admin_audit_log` via `writeAudit()`
(`src/lib/admin-auth.ts`). AdminShell hides the vendor tools (Elite, Outreach, Market runs) in
Foodstuff-only mode.

**Design system.** Tokens in `tailwind.config.ts`: `forest` (#0F3D2E), `gold` (#C9A24B), `ivory`
(#FAF6EC), `ink`; `font-display` = Playfair Display (headings only — prices stay in Inter, Playfair has
no ₦). Gold is **decoration only** on ivory (2.2:1) — use `gold-700` for gold text on light grounds.
Shared class strings in `src/components/packages/styles.ts` (44px+ controls). A package's picture is
the owner's photo of the box, else (except gift packages) photos of its items, else the isometric SVG
in `PackageArt.tsx` — see **Item photos**. Storefront icons are inline SVG (`components/packages/icons.tsx`).

**Performance rules** (brief §9: under 3 s on a typical mobile connection):
- `public/fonts/material-symbols-outlined.woff2` is a **25 KB subset** of the 4 MB icon font, not
  preloaded. **After adding any new Material Symbols icon name, run `python3 scripts/subset-icon-font.py`**
  or the icon renders as its text name. The script keeps only names in **Google's current** icon list,
  so a name Google has retired renders as text even after a re-run: `auto_awesome` (now `wand_stars`)
  and `expand_more` (now `keyboard_arrow_down`) did exactly that until 2026-12-11 — the admin chooser
  showed "AUTO_AWESOME" and the help widget's FAQ rows showed "expand_more". The script also stamps the font's
  content hash into its URL in `globals.css` (`…woff2?v=<hash>`): with one fixed filename, a tab left
  open across the deploy drew the new name with the old font ("WAND_☆S" — the old subset had `star`).
- Header/footer use `public/brand/gpd-mark-128.png` (7 KB), not the 312 KB `logo.png` (kept for emails/OG).
- `SupportWidget` is loaded with `next/dynamic` (`ssr:false`).
- There is **no root `loading.tsx`** on purpose: with one, the shell streams before `notFound()` runs and
  hidden packages answer 200 instead of 404.

**Deploy order.** Migrations 024 and 025 must be applied before this code serves real orders. Without
them the site still renders (fallbacks: Foodstuff-only visibility, unpriced seed catalogue), but nothing
can be bought and the admin screens report the missing migration. Both are re-runnable and were tested
on a fresh Supabase stack on top of 001–023. **Both are applied to production
(`cruujajrrcmuyabuoudr`) as of 2026-12-10**, recorded in `supabase_migrations.schema_migrations`
as `20261210034833` and `20261210034834`. **027 and 026 followed the same day**, in that order around
the deploy of `20734a5`: 027 before the code (`20261210085115`), 026 once the code was live
(`20261210085339`). As of that day every package size and every catalogue item was still
**unpriced** in production.

**Estimated prices went in on 2026-12-11**, at the developer's request ("the client wants to
inspect the website… just give an estimate, we will update it later"). They are *estimates*, not
the owner's prices: Abuja retail per unit from November–December 2026 market reports (NAN's
Dei-Dei/Kubwa/Dutse survey, Nairametrics, Supermart.ng and other online shop prices), and each
package size = the sum of its contents rounded **up** to the next ₦1,000. No margin, box or labour
cost is added. 28 items were priced (the 26 linked core items, plus Powdered milk and Chocolate or
malt drink, which also got the unit "400 g refill" so customers can add them); the gift-box-only
items, the Soup items and the hidden Soup package stay unpriced. Gift boxes were priced from
assumed contents, because their lines have no quantities. Every change was written to
`admin_audit_log` as `price.estimate` with `actor_id` NULL (no admin session was involved), and
the write only touched rows whose price was still NULL. The same transaction switched
`assistant_enabled` **on**. The assistant went **live on 2026-12-14** (see **Shopping assistant**).

**Then every box was itemised (migration 028, same day).** The owner's ask: "people will not just
accept the total price you present … show them the price of every item … if they add 2, the total
price changes, and the total price by that item also changes". So every line of every live box now
points at a priced item: milk and the malt drink are counted in **100 g** (₦1,150 / ₦1,100), and the
gift-box lines carry the quantities their estimates were built from (5 packs of biscuits, 2 bars…),
gift lines naming a core item point at that item (rice, tomato paste, seasoning, curry and thyme,
sugar, milk, chocolate drink), and the three gift-only duplicates are switched off. Each box's price
became **exactly the sum of its items** (Single ₦79,400, Student ₦185,250, Family ₦333,700, Large
Family ₦662,900), plus **₦3,500 gift wrap, ribbon and card** on the gift boxes (Birthday ₦31,700,
Festive ₦62,600, Wedding ₦42,400, Thank You ₦27,600). 028 sets no prices, but milk and malt change
unit in it, so in production it must run in **one transaction with the repricing** (each price
update guarded on the value it replaces, audit rows `price.estimate`).


### Orders are server-written (migration 026)
Before 026, RLS let a signed-in customer INSERT an order with any total/payment_status, UPDATE every
column of their own order (`payment_status = 'paid'`, a lower `total_amount`), and INSERT order lines at
any price — straight through PostgREST with the public anon key and their session. 026 drops those
policies and revokes INSERT/UPDATE/DELETE/TRUNCATE on `orders` and `order_items` from anon and
authenticated; SELECT and its RLS scoping are unchanged. **Every order write goes through a route
handler with `createAdminClient()` after that route's own checks**: POST `/api/orders`, PUT
`/api/orders/[orderId]` (customer/vendor/admin status rules live in the route), the Flutterwave
initialize route (`.eq("customer_id", user.id)` kept on every write), the webhook/verify path
(`payment-fulfillment.ts`) and `/api/admin/orders/*`. **Never write orders with the session client
again** — it fails now, by design. Deploy order: code first, then 026.

### Shop bank details are private (migration 031)
Found on 2026-12-16: `shops` is world-readable by design (`shops_select_all` is `true`), and the
`anon` role could SELECT **every column**, including `settlement_bank_code`,
`settlement_account_number`, `settlement_account_name`, `flutterwave_subaccount_id` and
`paystack_subaccount_code`. The anon key ships in the JS bundle, so anyone could read the bank
details of the 5 shops that had them, straight from PostgREST. RLS chooses rows, not columns.

- **031** revokes table-wide SELECT on `shops` from `anon` and `authenticated` and grants back only
  the public columns. Those columns are `SHOP_PUBLIC_COLUMNS` in `src/lib/shop-columns.ts`; the two
  lists must stay the same.
- **Never `select("*")` on `shops` with a session client.** After 031 it fails with "permission
  denied". The same goes for `.insert().select()` / `.update().select()` without a list, which
  default to `*`. Every shop read in `db.ts`, `/api/shops*` and `/api/seller/shop` passes
  `SHOP_PUBLIC_COLUMNS`. It must be **one string literal**: supabase-js parses the list at the type
  level, and a concatenated string types every row as an error.
- **Settlement columns are read with `createAdminClient()`**, scoped in code:
  - `/api/seller/payout` reads with `.eq("owner_id", user.id)`;
  - `POST /api/orders` and Flutterwave initialize read the subaccount after their own checks.
- **Writes are guarded by triggers.** Column-level INSERT/UPDATE revokes would do nothing while the
  table grants stand.
  - `trg_guard_shop_insert` refuses a client-created shop that starts verified, featured, Elite,
    rated, or with settlement details.
  - `trg_guard_shop_elite` now also covers `rating` and `review_count`. A nested trigger
    (`update_shop_rating`, from a review) may change only those two.
  - The service role and admins pass both.
- 031 also revokes `check_rate_limit()` from `anon`/`authenticated`: anyone could call it to fill
  or reset another person's limits. Only the admin client calls it.
- **Deploy order: code first, then 031.** Old code that selects `*` breaks the moment 031 lands.
  Tested on a local Postgres with Supabase-like roles: public reads work, bank columns, `*` and the
  rate-limiter call are denied, vendors can edit their own shop but can't raise their rating or set
  bank details, and a review still updates the rating.
- **Applied to production on 2026-12-16**, after the code went live (`fdbb5f4`), and recorded as
  `20261216081611`. Checked afterwards with the anon key:
  - the public columns answer 200;
  - bank columns, `*`, a filter on a bank column and the rate-limiter call all answer 401;
  - every storefront page and API still answers 200.

  Undo would be: grant `select` on `shops` back to anon/authenticated, drop
  `trg_guard_shop_insert`, restore the 018 trigger columns, and re-grant `check_rate_limit`.

Other fixes from the same review (2026-12-16):
- **Phone sign-in moved to the server.** `/api/verify/phone-lookup` returned the email address of
  the account behind any phone number, so anyone could build an address book from it. It was
  removed. `/api/auth/phone-signin` takes phone, password and lane and signs in on the server.
  Limits: 15 tries an hour per IP and 10 per number. Every failure gets the same 401.
- **Bank-name lookup** (`/api/banks/resolve`, which spends the Flutterwave key) needs a signed-in
  vendor, courier or admin, at most 20 an hour.
- **Legacy market-run API.** `/api/foodstuff/orders` GET (the list) and `/api/foodstuff/orders/[id]`
  PATCH are staff-only: `requireCourierOrAdmin()` in `src/lib/staff-auth.ts`. On the customer host
  the whole API is closed (see the table above). POST still takes guest orders, by its old design;
  it fails in production anyway, because the tables don't exist.
- **Caps:**
  - `/api/upload`: 120 an hour per account;
  - the support assistant: 40 an hour per user;
  - `email-otp/complete`: 10 tries per email and 30 per IP every 10 minutes (the code was matched
    in the query, with no attempt count).
- **Search input in PostgREST `.or()` filters** goes through `likeTerm()`
  (`src/lib/postgrest-text.ts`). A comma in the search box used to add a filter of its own.
- **Age.** The terms' minimum age (13 for a customer) is checked on the server in
  `/api/verify/signup` (`src/lib/age.ts`). The date picker's limit is only a hint.
- **Courier delivery counts.** The code called `increment_courier_deliveries`, a database function
  that never existed, so `couriers.total_deliveries` stayed at 0. The count is now recounted from
  `deliveries` with the admin client each time a delivery is marked delivered.
- **Storage.** Two public buckets that this app doesn't use, `mutiny-photos` and `mutiny-cards`
  (created 2026-05-16, empty), let anyone upload anonymously. Their two INSERT policies ("Public can
  upload photos", "Service can upload cards") were dropped on 2026-12-16; their read policies remain.
  The service role bypasses RLS, so a server that uploads there with it is unaffected.
- **ESLint.** `react-hooks/set-state-in-effect` is a warning, not an error. Plugin 7.1 also flags
  setState inside functions an effect calls, which is every load-on-mount effect here. The linter
  ignores `.claude/**` (old worktrees) and `voice-server/**`.

### Changing what's inside (customisation, migration 027)
Decided by the user on 2026-12-10, after being told the brief excluded a "hamper builder": customers
may take items out, change amounts, and add items from a priced list. Owner switch:
`store_settings.customisation_enabled` (on), toggled on `/admin/items`.

- **Catalogue.** `catalogue_items` — one row per thing stocked, sold by a unit (`unit_label` "1 kg",
  "tin", "half crate (15 eggs)"), `price_ngn` per unit (**NULL = not priced = can't be added or
  changed**; the seed prices nothing), `aliases` (ororo, elubo, Indomie — searched by the picker and
  read by the assistant), `is_addable`. Items are switched off, never deleted. Seed + links are
  generated from `src/lib/data/packages.ts` (`PACKS` table: units per size, every count checked against
  the brief's quantity) by `node scripts/generate-package-seed.mjs`.
- **Links.** `package_items.catalogue_item_id` + `units` (25 × "1 kg"). Only a linked line with a
  priced item can be changed; unlinked lines (gift wrap, Powdered milk / malt drink until the owner picks
  a pack) are fixed. The editor (`/admin/packages/[id]`) links rows and auto-fills units from the
  written quantity (`unitsFromQuantity` in `src/lib/units.ts`); one item may be linked once per size.
- **The rule** lives in `src/lib/customisation.ts` (client-safe) and nowhere else: a request is
  "item → units wanted" (0 = take out); keys are **catalogue item ids, never line ids** (the editor
  re-creates line ids on every save). **Swap pricing**: added value at item prices, taken-out value
  credited against it, `surcharge = max(0, added − removed)` — a box never costs less than its package.
  Strict for add-to-cart and orders (any unhonourable change refuses, naming the item); lenient for the
  cart sweep (drops the change, reports it under `changed`). Prices for changes come **only from the
  database** (`requireDatabase`), never the seed.
- **Every line shows its price** (`PackageDetail`), customising on or off: the amount and what it
  comes to in the list, and while changing the box the price per unit ("₦1,900 per kg") and the
  line's live total. Under the list, `BoxTotal` adds it up: **Items** (the box at today's item prices,
  ± the priced changes) + the package's own difference from them (**Gift wrap, ribbon and card** /
  **Packing and box**, or **Package saving** when negative) + **Credit not yet used** (only when more
  was taken out than added — the swap rule's floor) = **Your box**, which is the server's price for
  the same box. So the rows always add up, even after the owner reprices an item but not its box.
- **Where it shows.** `PackageDetail` (Change what's inside: inline − amount + controls, ItemPicker
  combobox with search + browse, `BoxTotal`, `?edit=<cartLineId>` from the cart's "Edit this box",
  `?draft=1` from the assistant), cart line id `pkg:<pkg>:<opt>:<signature>`, `order_items.customisation`
  (server snapshot; `price` includes the surcharge), packing slip (Leave out / More / Less / Added tags,
  "usually …"), emails, order history, admin queue badge.

### Item photos (migration 029)
Asked for by the owner on 2026-12-15: customers should see what the items in a package look like,
and the illustrated boxes should give way to photos of the food — except on the gift packages.

- **Data.** `catalogue_items.image_url`: nullable, https only, at most 1000 characters (a CHECK
  constraint; the zod rule in `admin-item-schema.ts` says the same). `readCatalogue()` selects `*`,
  so the code runs before 029 is applied (no column = no photo); saving a photo before it answers
  **503** "needs database migration 029" (PostgREST `PGRST204`). **029 is applied to production**
  (2026-12-15, recorded as `20261215024918`), so this only matters on a fresh database.
- **Admin.** On `/admin/items` a 56 px square beside each item opens the camera or the gallery. The
  photo is shrunk in the browser to a 1000 px JPEG (`src/lib/shrink-photo.ts`), stored through
  `/api/upload` (folder `items`) and saved with `PATCH /api/admin/items/{id}` `{ image_url }`; the ×
  on its corner saves `null`. Audit actions `item.photo` / `item.photo_removed`. A "No photo" filter
  and an "N of M items have a photo" count. Replaced files stay in Storage. The package photo
  uploader (`ImageUpload`) now shrinks a photo over 5 MB, or in a type the upload refuses (HEIC,
  where the browser can decode it), to a 2000 px JPEG instead of refusing it; GIFs are never
  re-encoded.
- **A package's picture** — one rule, in `PackageVisual`, everywhere a package is pictured (cards,
  the package page, the assistant's pick, search, saved, the editor's card preview):
  1. the package's own photo (`packages.image_url`);
  2. else, **except gift packages** (`category === "occasional"`), its items' photos, once at least
     `MIN_PICTURE_PHOTOS` (3) items in the size have one: a 2×2 collage with "+N more";
  3. else the illustrated box (`PackageArt`).

  `linePhotos()` (`package-utils.ts`) picks them **a heading at a time** — the first photographed
  item under each heading, then the second under each — so a picture shows a grain, a protein and an
  oil rather than four sacks of staples. Cards use the default size. The three core packages hold
  the same items in different amounts, so their collages look alike: a photo of each packed box is
  what tells them apart.
- **Homepage hero** (the AI hero and the classic one): four item photos once four exist, else the
  lineup art.
- **"What's inside"** puts each item's photo (44 px, `ItemThumb` in `ItemPhotos.tsx`) beside its line
  once any item in the size has one; an item without one keeps a faint leaf so the list stays
  aligned. Tapping opens `PhotoViewer` (Escape, × or a tap outside closes it; focus goes back). The
  item picker shows them too. Photos come from the active catalogue, priced or not (`itemPhotoMap`);
  `/api/packages` returns that map as `photos` for cards built in the browser (the saved page).

### Shopping assistant (AI, migration 027)
"Help me choose" (describe your home → one priced box), "Use my list" (typed or photographed market
list → the package that covers most of it, topped up), gift-note writer, and voice (say it in
English, Pidgin, Hausa, Yorùbá or Igbo; see **Voice ordering** below). Owner switch
`store_settings.assistant_enabled` (**off** by default) on `/admin/assistant`; **available only when that
switch is on AND a model is configured** (`assistantState()` in `src/lib/ai/config.ts`) — otherwise
the launchers don't render and `/api/assistant/*` answer 404.

**Live in production since 2026-12-14.** `AI_MODEL=greenpack-shop` is a combo on the owner's
self-hosted **OmniRoute** gateway (a VPS; Caddy exposes only `/v1/chat/completions` and `/v1/models`),
named in `AI_BASE_URL`. The combo is *Priority*: `nvidia/nemotron-3.5-super-vl:free` →
`openrouter/free` → `google/gemma-4-26b-a4b-it:free`, all OpenRouter free models reached with an API
key. **Never add the gateway's personal-subscription providers to it** (their terms cover the account
holder's own use, not shoppers). OmniRoute only sends a `json_schema` request to combo members flagged
for structured output. Free models are slow (5–15 s) and OpenRouter caps free requests per day; past
the cap the rule-based answers step in.

**The AI is the homepage's hero** (the owner's call, 2026-12-14: the assistant is the platform's core
feature and was too easy to miss as the hero's third button). `AssistantHomeHero`
(`StorefrontSections.tsx`) says so in the headline, and its ask box, `HeroAssistant`, takes the
shopper's own words, a photo of a market list ("Snap your list"), a tap on an example (Pidgin
included), or, while voice is on, their voice ("Say it"). Each opens `HelpMeChoose` already working: `initialPrompt` asks the choose route
with `who`/`people` "not said", `initialPhoto` reads the photo, and the dialog shows the exchange as a
conversation with a *thinking* step, because a free model's 10 seconds behind a bare spinner reads as
broken. An empty ask opens the guided questions. The dialog's code still loads only on first use
(prefetched when the pointer or focus reaches the box). `/packages` keeps the smaller
"Not sure which box?" band (`AssistantLauncher`).

- **Provider-neutral layer** `src/lib/ai/`: `config.ts` (env), `model.ts` (the only place a model is
  built: OpenAI-compatible/OpenRouter via `@ai-sdk/openai-compatible`, or the Vercel AI Gateway),
  `run.ts` (`generateText` + `Output.object`, `reasoning: "low"`, token budgets sized for reasoning
  models), `gate.ts` (switch, burst limit 8/min, daily caps), `ledger.ts` (`ai_requests`).
  AI SDK **7** (`ai@7.0.182`) — its APIs differ from older versions; read `node_modules/ai/docs/`.
- **The model never names a uuid or a price.** Sizes are codes ("family", "student/single"), items
  "i12"; the server maps codes back, drops anything off-list, clamps counts, strips links/markup
  (`cleanModelText`), prices everything itself (`pick.ts` → `priceCustomisation`). Off-list, invalid or
  slow answers fall back to a **rule-based** answer (`fallbackChoose`, `readListByName`, template gift
  notes); the ledger records which path answered.
- **List reading is the model's only job** in "Use my list"; coverage, what to add, and what we don't
  stock are plain code (`matchList`). Photos are byte-sniffed (`sniffImageType`), shrunk in the
  browser to 1600 px JPEG, read once, never stored.
- **Ledger & privacy.** `ai_requests` stores task, model, tokens, latency, fallback, and *what was
  recommended* (package, changes, names of items not stocked) — **never the shopper's words, list or
  photo**. Guests are keyed by an HMAC of IP + day. Caps: `AI_DAILY_LIMIT` per person per task,
  `AI_GLOBAL_DAILY_LIMIT` for the store. Conversion: `/api/cart/items` with `ai_request_id` marks the
  recommendation accepted; `order_items.ai_request_id` (validated) ties a paid line to it.
- **Evals.** `npm run assistant:evals -- <base-url>` runs 12 fixed shopper scenarios (students, family
  without beans, 9 people, birthday, prompt injection, Pidgin, market list with local names, and since
  2026-12-18 three spoken ones: a short answer, a question only when who/how many is missing, a reply
  that says only what changed) against a live server; `EVAL_ONLY=spoken` runs the matching ones. Run it
  before changing the model or a prompt. 2026-12-18, the free model on OpenRouter directly: 12/12
  (three needed a second run: the free model timed out). 2026-12-10 baseline: 9/9 on the free
  `nvidia/nemotron-3.5-super-vl:free` (median 10 s; free models are slow and rate-limited — production
  needs a paid model). 2026-12-14, live through the `greenpack-shop` combo: 9/9, median 9.5 s.

### Voice ordering (Spitch, migration 030)
Built on 2026-12-15, the first idea from the AI proposal: a shopper **says** what they need, in
English or Pidgin, Hausa, Yorùbá or Igbo, and hears the answer back in the same language. It was
live from 2026-12-18, answered by our self-hosted server (below), not by Spitch.

**Switched off on 2026-12-19**, because the owner is stopping the GPU. `SPITCH_API_KEY` was removed
from Vercel production. `SPITCH_BASE_URL` and `SPITCH_TIMEOUT_MS` were kept, so the privacy page
still names the right service if voice comes back. The typed assistant is unaffected. To turn voice
back on, start a voice server (or choose Spitch) and put a key back:
`tr -d '\n' < ~/.config/greenpack/voice-api-key | vercel env add SPITCH_API_KEY production`, then
redeploy. A new machine makes a new key (`setup.sh`), so use that file's new value.

Voice is **available only
when the assistant is AND `SPITCH_API_KEY` is set** (`speechConfig()` / `voiceAvailable()` in
`src/lib/ai/speech.ts`); without the key no "Say it" renders and `/api/assistant/voice` and `/speak`
answer 404.

- **Provider: Spitch** (`api.spitch.app`, Nigerian), the one service found that covers all four
  languages with listening, translation and speaking. It is separate from the model on purpose: the
  OmniRoute combo is text and images only.
- **Where it shows.** "Say it" beside "Find my box" in the homepage ask box, "Say it" in the
  `/packages` band, "Say it instead" above the dialog's questions, and a microphone beside Send to
  answer a follow-up (with its own language picker). The voice panel: four language buttons (two by
  two on a phone; remembered in `localStorage` `gp-voice-language`), a 96 px microphone with a level
  ring, 30 s at most, and the privacy line. `useCanRecordVoice()` answers yes on the server so the
  button is there from the first paint (it used to pop in and push the other buttons along); a browser
  that can't record (no MediaRecorder, not https) drops it once the page is live.
- **Listening.** The browser records (MediaRecorder), decodes and resamples to a **16 kHz mono PCM16
  WAV** (`src/lib/record-voice.ts`, `src/lib/wav.ts`), refuses a clip under 0.6 s or silent, and posts
  it with the language to **`POST /api/assistant/voice`**. The server parses the WAV itself
  (`parseWav`: not a WAV 415, over 32 s or 2 MB 413, under 0.6 s or silent 422, all before paying),
  transcribes with the catalogue's names and aliases as Spitch `special_words` hints, and translates
  Hausa, Yorùbá and Igbo to English. It returns `{heard, english, language, seconds}`; the dialog shows
  the shopper's own words (with "In English: …") and asks `/api/assistant/choose` with the English and
  `channel: "voice"`.
- **Answering out loud.** For a `channel: "voice"` question only, choose also returns
  `speech: {text, token}`: the reply signed with an HMAC (`speakToken`). **`POST /api/assistant/speak`**
  reads out only text carrying a valid token (403 otherwise, so it can't be used as a free
  text-to-speech service), translates it for ha/yo/ig, and returns a 64 kbps MP3 as base64 (voices remi,
  amina, sade, ngozi). `SpokenReply` plays it at once with Stop / Play again, shows the translated
  text, and the microphone pauses it before listening. Typed questions are never read out.
- **Short, and said once (2026-12-18).** The owner heard every spoken answer run ~24 s: each restated
  the whole box and ended with an offer ("Would you like to change the quantity of any of those?"),
  which, read aloud, sounded like a second message from nowhere. Now:
  - a spoken question adds `VOICE_RULES` to the prompt (one or two sentences, under 160 characters, no
    item lists), and every reply to a follow-up says only what changed;
  - `followUp` is kept only when it asks something (`realQuestion()` drops offers), and the prompt
    asks one only when who it's for or how many is unknown;
  - `spokenText()` reads at most 220 characters of the reply, cut at a sentence end, plus a question of
    at most 120: about 13 + 7 seconds;
  - a reply plays by itself **once** (`autoPlayed`); shown again it waits for a tap, and it never
    starts while the microphone is on (`recordingNow`).
  Measured: first answers ~80–110 characters (5–7 s spoken).
- **Answering back.** After a spoken question the reply step opens on the microphone ("Tap the
  microphone and answer", "Type instead" beside it). "Not what you said? Say it again" under the
  latest spoken message drops the assistant's last answer and listens again (the first question goes
  back to the voice panel). The assistant's question shows as "Question for you".
- **Nothing kept.** Spitch stores uploads and generated audio, so after each request `forgetFiles()`
  (run in `after()`) finds our files by request id (paging, one retry) and deletes them. The ledger
  records language, seconds, whether it was translated and a word count, never the words.
- **Guests get a taste (decided 2026-12-18).** Typed help stays open to everyone, but a guest gets
  `VOICE_GUEST_LIMIT` (default 3; 0 = signed-in only) spoken questions a day, and replies read out up
  to that plus 2. Only calls that worked count (`ok`), so our server failing doesn't use them up. Why:
  every shopper shares one GPU and the store's daily voice limit, so one abuser could use it up.
  **Counted per browser, not per IP**: `GET /api/assistant/voice` sets `gp_voice_guest` (a random id,
  httpOnly, path `/api/assistant`, a year), and the gate keys a guest's voice rows on its HMAC. Nigerian
  mobile networks put many customers behind one address, so an IP key let strangers use up each other's
  questions (on 2026-12-18 the owner's phone and this laptop, on one home connection, shared them).
  `VOICE_GUEST_IP_LIMIT` (default 30) spoken questions a day from all guests on one address is the
  ceiling for a guest who keeps clearing the cookie (`rateLimit`, fails open). The privacy page lists
  the cookie. `GET /api/assistant/voice` answers
  `{signedIn, left, limit}` and the panel asks before opening the microphone: "N free spoken questions
  left today · Sign in for more", and at 0 "Sign in to keep talking" instead of the microphone (the
  gate answers 401 `signIn: true` too). Sign-in returns to `<page>?ask=voice`, which `HeroAssistant`
  and `AssistantLauncher` turn back into the open voice panel (`takeResumeVoice()`).
- **Caps and cost.** The assistant's gate applies (8/min burst, `AI_DAILY_LIMIT` per person per task),
  plus `VOICE_DAILY_LIMIT` (default 150) listening and speaking calls a day for the whole store. On the
  self-hosted server a call costs nothing extra (the GPU is paid by the hour); the Spitch prices below
  apply only if the store goes back to Spitch. Spitch
  charges $0.00042 a second to listen, $0.0014 a second to speak and $1 per 10,000 words translated:
  roughly 1–2 US cents for a spoken question with a spoken answer. A 401/402/403 from Spitch (bad key,
  no credit) shows "Voice is resting for now. Please type instead."
- **Migration 030** (applied to production on 2026-12-15, recorded as `20261215061350`) widens the
  `ai_requests.task` CHECK to `voice` and `speak`. On a database without it every voice ledger write
  fails, which silently switches off the per-person cap and `VOICE_DAILY_LIMIT`: both count ledger
  rows.
- **Headers** (`next.config.ts`): `Permissions-Policy` has `microphone=(self)` (it was `microphone=()`,
  which blocks `getUserMedia` outright) and the CSP has `media-src 'self' blob:` for the reply's audio.
- **Admin.** `/admin/assistant` says whether voice is on, and shows spoken questions, answers read out,
  minutes heard and the split by language.
- **Tested** on 2026-12-15 against a stand-in Spitch (25 route checks; 38 browser checks with a fake
  microphone, desktop and phone, on the dev server and a production build), **never against real
  Spitch**: how well it understands each language is unverified until the key exists.

#### Self-hosted voice server (`voice-server/`)
Built on 2026-12-15 as the alternative to a Spitch account. It is a small Python server (Starlette)
for one NVIDIA GPU that answers the **same calls in the same shapes** as Spitch, so switching the
store is Vercel variables with no code change:
- `SPITCH_BASE_URL` = the server's https address;
- `SPITCH_API_KEY` = its `VOICE_API_KEY`;
- `SPITCH_TIMEOUT_MS=50000` (see the timings below; unset, it is the 25 s chosen for Spitch).

Switching back is the same. **The privacy page follows by itself**: it names Spitch only while
`SPITCH_BASE_URL` is Spitch's (`speechService()` in `src/lib/ai/speech-service.ts`), and otherwise
says recordings go to our own server rented in the United States from Massed Compute through NVIDIA
Brev, passing through another of ours at Amazon Web Services (the VPS above) that only forwards them.
**If either machine moves to another provider or country, change that sentence.**

**Ran on NVIDIA Brev from 2026-12-17, and was the store's voice from 2026-12-18 to 2026-12-19**
(voice is switched off; see above). A live check
that day worked end to end on www: a spoken Hausa question (heard and translated in 10 s), the
assistant's pick (12 s), and the reply read back in Hausa (15 s of speaking). The machine is an RTX A6000 48 GB from Massed Compute (Kansas City), $0.61 an
hour, paid from the owner's Brev credit, which expires on 2027-03-31. Always on, it lasts until about
late February 2027; an A4000 from Hyperstack ($0.18 an hour) would reach March, but it failed to
provision twice. An L4 ran the first tests and was deleted. Massed Compute and Hyperstack instances
can't be stopped, only deleted, and deleting loses the disk with the models.

- **Models**, all Apache-2.0 or MIT, each pinned to a commit:
  - listening, since 2026-12-18 (until then Omnilingual 1B heard all four languages):
    - Hausa, Yorùbá and Igbo: Meta's **Omnilingual ASR** `omniASR_LLM_7B_v2` (`OMNI_MODEL`);
    - English and Pidgin: **NaijaVox 2.0**, Whisper large-v3 tuned on Nigerian speech
      (`ASR_ENGINE_EN=naijavox`);
  - translating: **MADLAD-400 3B**, with a food glossary (`voicebox/glossary.py`);
  - speaking: **YarnGPT2** with the WavTokenizer decoder.

  Together they use 25 GB of the A6000's 49 GB. With the 1B alone it was 12 GB, measured on an L4
  and the A6000. The 7B's checkpoint (31 GB) is bigger than the machine's RAM (23 GB), and Linux
  refuses a private memory map that large, so `engines/omnilingual.py` reads it through a shared
  one: loading only copies out of it, so the file is never written. MADLAD needs bfloat16, so a
  T4 won't do. Licences that forbid or cap commercial use ruled out MMS, NLLB,
  OmniVoice, YarnGPT-local, XTTS and N-ATLaS.
- **Open licence question.** YarnGPT2's speaker prompts come from the author's GitHub repo, which has
  no licence file. They are fetched on the GPU box, never committed. Settle this before shoppers hear
  it.
- **Reaching it: a reverse SSH tunnel through the OmniRoute VPS** (the server behind the shopping
  assistant's model, which already has Caddy and a Let's Encrypt certificate). The GPU machine dials
  out (`brev-tunnel.sh`, a systemd service with `Restart=always`) and opens port 18000 on the VPS's
  127.0.0.1; a second Caddy site there, `voice.<the VPS's sslip name>`, forwards to it, and that
  address is `SPITCH_BASE_URL`. The tunnel's account on the VPS (`voicetunnel`) has no password and
  no shell, and its one key may open only that port (`restrict,port-forwarding,permitlisten=…`).
  The OmniRoute site is untouched, and Caddy keeps no access log. The owner ran the VPS half
  themselves: the permission check refused to let Claude add a login there.
- **Why not the Brev secure link.** It sits behind Cloudflare, which answers requests from cloud
  servers (Vercel's) with a browser check, "Just a moment…" 403, so on 2026-12-18 the store's calls
  never arrived and shoppers saw "Voice is resting". From a home connection it passes, which is why
  every earlier test looked fine. **Test the store's path from the store** (or read Vercel's logs:
  the store logs `[speech] … → <status>`), not from this computer. The link still exists and is
  handy for testing; the server also listens on Brev's mesh (`VOICE_BIND`, kept current at boot by
  `brev-start.sh`) for it. Caddy and sslip.io on the GPU machine itself didn't work: Massed
  Compute's firewall blocks 80/443. Cloudflare also answers error 1010 to Python's default
  `Python-urllib` agent, so the self-test sends its own agent name.
- **The driver was updated under it (2026-12-17, 23:49 UTC).** A package update replaced the NVIDIA
  driver on the running machine (595.91 → 595.112). The loaded driver no longer matched its files,
  Docker's GPU file list (`/var/run/cdi/nvidia.yaml`) still named the old ones, and the server
  could not start again. Fixed without a reboot (reload the modules, regenerate the CDI list,
  recreate the container). Since then the driver packages are on `apt-mark hold` (the provider
  already held the kernel's), and `brev-watchdog.sh` runs every five minutes from a systemd timer:
  if the container isn't healthy it does those three steps itself (tested: stopped on purpose,
  back in 80 s).
- **Getting it running** needed four fixes, all in the repo:
  - Python 3.11, because omnilingual-asr allows at most 3.12;
  - `pyarrow==22.0.0`, because pyarrow 24+ needs NumPy 2, which fairseq2 0.6 can't use;
  - speaker files write durations as text (`_seconds()`);
  - `TTS_BATCH=1`, because batched sentences cut Yorùbá short.
- **Speed.** Speaking is one model step per audio token (~75 per second of speech). Launched one
  kernel at a time it was CPU-bound: 50–60 ms a token behind the A6000's 2016 Xeon. `GraphDecoder`
  in `engines/yarngpt.py` records the whole step (model, repetition penalty, greedy pick) once as a
  CUDA graph over a fixed 4,096-token cache, and replays it at 12 ms a token. Token for token, it
  gives the same output as transformers' `generate` on the same cache, in all four languages.
  `TTS_CUDA_GRAPHS=off` goes back to `generate`. Measured through the link:
  - listening: 2–4 s;
  - translating: 1–3 s, or 7 s for 500 characters;
  - speaking: about 0.06 s a character, so 8–12 s for 150–200 characters, and 31–33 s for 500.

  Two shoppers at once slow each other down: each model has its own queue, but they share one GPU
  and an old CPU. On the live site a 2 s translation took 23 s while someone else's long reply was
  being spoken; both still finished inside the 50 s.

  The longest spoken reply is ~580 characters (reply ≤ 420 plus follow-up ≤ 160), more once
  translated. Hence `SPITCH_TIMEOUT_MS` (`speechConfig()`: 25 s unless set, at most 55 s, because the
  voice and speak routes stop at 60).
- **Accuracy, measured on 2026-12-18** (`eval/`; the tables are in the server's README, "How
  accurate it is"). The owner had reported words coming out wrong.
  - **Listening.** Word errors on public recordings of real people (FLEURS for Hausa, Yorùbá and
    Igbo; OpenSLR 70 for Nigerian English; 120 clips each):
    - English: NaijaVox 2.8%, Omnilingual 1B 11.6%, 7B 8.9%;
    - from the 1B to the 7B: Hausa 21.8% → 19.7%, Igbo 35.9% → 31.5%, Yorùbá 49.3% → 45.6%
      (17.3% if tone marks are ignored).
  - **Translation was the bigger fault.** Given exactly what was said, MADLAD turned "shinkafa"
    (rice) into "oats" and Igbo "osikapa" (rice) into "corn". So food words are put into English
    before translating (`MT_GLOSSARY`), with 4 beams into English (`MT_BEAMS`). The share of shop
    words that reach the English rose:
    - Hausa 65% → 85%;
    - Yorùbá 35% → 82%;
    - Igbo 69% → 100%.
  - **The store's food names** (`special_words`) now reach NaijaVox as a Whisper prompt, capped at
    120 tokens (all 60 names broke it). Food words heard in English shop phrases rose from 27% to
    45%. Those phrases were read by YarnGPT2's own voices, so they compare listeners; they don't
    stand for shoppers.
  - **Live through the store, after the switch:** the morning's Hausa clip now comes back with
    "rice" (it was "oats"). The 7B also added a word and misspelled "'ya'ya" (children), which
    became "sisters", so on that one clip the 1B was otherwise closer.
  - **Still weak:**
    - replies translated out of English, Yorùbá most of all ("Good evening" became the Yorùbá for
      "eleventh day");
    - YarnGPT2's English and Yorùbá voices, which garble the self-test.

    No native speaker has judged any of it yet. `eval/evaluate.py` scores recordings made from
    `eval/PHRASES.md` (the recordings are gitignored).
- **Files.** The store's `forgetFiles()` lists "files" after each call. The server answers with
  receipts: request ids only, no audio or text, kept 10 minutes. The store's clean-up therefore finds
  and clears them, and logs no errors.
- **Setup.** `voice-server/setup.sh` writes a 600-mode `.env` with an `openssl rand -hex 32` key,
  builds the image, fetches about 25 GB of models, starts the server (with Caddy, a quick tunnel, or
  neither), and runs `voicebox.selftest`. The README's "On NVIDIA Brev" section covers the rest.
- **Tested:**
  - 55 pytest checks of the HTTP contract (2 need ffmpeg);
  - the store's voice routes against stand-in engines on `next dev`;
  - the self-test on the A6000, all steps passing, through the public link (again after the
    2026-12-18 switch, through the VPS address the store uses);
  - the accuracy evaluation above;
  - `npm run smoke` with `SMOKE_VOICE_URL`, 44/44.
- **Kept out of Vercel** by `.vercelignore`.
- **Cost compared.** Spitch, at the 150-call cap, costs at most about $2–3 a day. An always-on GPU
  ($14.60 a day for the A6000) saves money only at high volume, or while there is credit to spend.

### Middleware & Auth
`src/middleware.ts` handles all route protection using Supabase SSR:
- `AUTH_REQUIRED` routes (`/profile`, `/checkout`) → redirect to `/login?redirect=<path>` if no session
- `ROLE_REQUIRED` routes → additionally checks `profiles.role` from DB
  - `/vendor/dashboard`, `/seller` → `["vendor", "admin"]`
  - `/courier/dashboard` → `["courier", "admin"]`
  - `/admin` → `["admin"]`
  - `/seller/elite` → `["vendor", "admin"]`, listed separately from `/seller` so the
    closed-host rewrite `/elite` → `/seller/elite` is covered by an explicit entry rather than
    by prefix luck
- Roles: `customer` | `vendor` | `courier` | `admin`

Matching is `effectivePathname.startsWith(route)`, so every sub-path of a protected route inherits
its check — `/admin/vendors` is covered by the `/admin` entry and needs no configuration of its
own. An unauthorized visitor is **rewritten** to `/not-found` with a 404 rather than redirected;
`hideIfUnauthorized` in `middleware.ts` applies that to anything under `/admin`, again by prefix —
**except on the admin host past the device gate**, where a signed-out visitor is sent to
`/login?redirect=<path>`, a non-admin account is signed out of that host first, and an admin who
has not yet entered the Google Authenticator code is sent to `/admin/verify` (see **The admin
console**).

### Multi-Host Setup (vendor center + courier hub + admin console)
The customer site, the vendor center, the courier hub, and the admin console are **one deployment
serving four hostnames**: `greenpackdelight.com`, `vendor.greenpackdelight.com`,
`courier.greenpackdelight.com`, and `admin.greenpackdelight.com`. No separate app, no extra cost.

The vendor center and the courier hub are built the same way — a small set of clean URLs
rewritten onto existing routes behind a closed-host allow-list, with storefront chrome
suppressed — so the vendor section below is the reference and the courier section that follows
notes only where it deliberately differs. The admin console is the **fourth** host and the **odd
one out**, twice over: it has no rewrite map (its paths are already clean), and its isolation is a
*security* property rather than a tidiness one. Two hostnames are two JavaScript origins, so an
XSS on the storefront can no longer script the console. That is containment, not exclusion —
every certificate is published to Certificate Transparency logs the day it is issued, so the
hostname is public from day one. **What keeps the public off the host is the twin gate, not the
URL.**

`src/middleware.ts` detects the vendor host (`isVendorHost` from `src/lib/hosts.ts`, which reads
the `host` header — **never** `x-forwarded-host`, which clients can append to) and rewrites clean
vendor URLs onto the existing `/seller/*` routes:

| Vendor-host URL | Renders |
|---|---|
| `/` | *redirects* to `/dashboard` |
| `/dashboard` | `/seller/dashboard` |
| `/shop` | `/seller/shop` |
| `/services` | `/seller/services` |
| `/products` | `/seller/products` |
| `/payout` | `/seller/payout` |
| `/elite` | `/seller/elite` |
| `/onboarding` | `/seller/onboarding` |

`/` is a redirect rather than a rewrite on purpose: serving the dashboard at `/` would make it
indistinguishable from the customer homepage, and `AppChrome` has only the pathname to go on.

**The vendor host is closed.** `isVendorHostPathAllowed()` in `src/middleware.ts` allows the seven
rewrite targets (matched *exactly* — `/shop/xyz` is the storefront's shop page, not the vendor's
shop editor), the `/seller/*` routes they rewrite onto, `/sell`, `/vendor/register`, `/login`,
`/reset-password`, `/api/*`, `/not-found`, `/_next`, and any path whose last segment looks like a
file. Everything else — `/browse`, `/cart`, `/wishlist`, the customer `/register` and `/signup` —
redirects to `/dashboard`, which itself bounces a signed-out visitor to `/login?mode=vendor`. So
there is no customer page on the vendor host, no chrome-less dead end, and no route back to the
store but the address bar. `/_next` is in the list deliberately: the matcher does **not** exclude
`/_next/webpack-hmr`, and redirecting it breaks HMR.

**Chrome is decided by host, not path.** `src/app/layout.tsx` reads `headers()`, computes
`isVendorHost`, `isCourierHost`, and `isAdminHost` from that one call, and passes `onVendorHost` /
`onCourierHost` / `onAdminHost` to `AppChrome` as props — not a client-side
`window.location.hostname` read, which would flash the Header before hydration. `AppChrome`
short-circuits to bare `children` when any of the three is set. The path
lists it keeps are for the **customer** host, where `/seller/*`, `/courier/*`, and `/admin/*` still
resolve directly and must not wear storefront chrome either: `STANDALONE_PREFIXES =
["/seller", "/courier", "/admin"]` and `STANDALONE_EXACT = ["/vendor/register"]`. The `/admin`
entry is the whole console rather than the one page that originally had no chrome of its own,
because the console now carries a shell on all five pages — the invariant is "the admin console
never wears storefront chrome", regardless of host.
`/become-courier` is *not* under `/courier`, so the public pitch page keeps storefront chrome on the
customer host — correct, it is a marketing page.

Reading `headers()` costs nothing: the site is already fully dynamic (`db.ts` → `supabase/server.ts`
→ `await cookies()`), so the root layout's rendering mode is unchanged.

The clean vendor names (`/dashboard`, `/shop`, …) are deliberately **absent** from
`STANDALONE_EXACT`. They only exist through the vendor host's rewrite, and everything on that host
renders bare via `onVendorHost` — so listing them would be dead configuration that looks
load-bearing. They fail together with host detection too: if the host is ever misread, middleware
stops rewriting `/dashboard` as well and the path never renders.

`usePathname()` reports the **browser** path, not the rewrite target, so it is the *clean* name that
would match — which is why the host gate, not the path list, is what actually suppresses chrome on
vendor pages.

The vendor host has **no clean `/register` and no `/signup`**: both are customer routes, and both are
outside the allow-list, so they redirect to `/dashboard` there. Vendor registration lives at
**`/vendor/register`** — the same path on both hosts, unambiguous, and chrome-free.

`/seller/*` also still resolves directly, so existing internal links keep working.

**The courier hub.** Same machinery, much smaller surface — a courier has one page of
dashboard, not six sections of management, so there is nothing to rewrite beyond it:

| Courier-host URL | Renders |
|---|---|
| `/` | `/become-courier` (the pitch, *rewritten*, not redirected) |
| `/dashboard` | `/courier/dashboard` |
| `/courier/register` | the application form — same path on both hosts |
| `/login` | the plain **customer** lane |
| `/terms`, `/privacy` | not served here; `/courier/register` links them absolutely |

`/` is a **rewrite** here, unlike the vendor host where it *redirects* to `/dashboard`. The
vendor redirect exists because serving the *dashboard* at `/` would make it indistinguishable
from the customer homepage. A marketing landing at `/` has no such ambiguity.

**No `mode=courier` login lane.** Couriers have **no split identity** — same account, real
email, `profiles.role` flipping `customer`→`courier` on admin approval (see
`src/lib/vendor-identity.ts` for the vendor contrast). The customer lane is already correct, so
`/login` on the courier host is not forced to anything.

**No clean `/register` either.** Courier registration stays at `/courier/register` on both
hosts, mirroring the `/vendor/register` precedent.

`isCourierHostPathAllowed()` allows `/` and `/dashboard` (exact), `/courier/*`, `/login`,
`/reset-password`, `/api/*`, `/not-found`, `/_next`, and the file-request fallback. Everything
else redirects to `/dashboard`. `/become-courier` is in the exact list too: it is the rewrite
*target* of `/`, so a visitor arriving on the hub from a stale absolute link to
`courier.greenpackdelight.com/become-courier` should still see the pitch rather than a bounce.

**The courier hub's clean names live in `COURIER_REWRITES`, and `rewriteTo` picks the map by
host** — `onVendorHost ? VENDOR_REWRITES : onCourierHost ? COURIER_REWRITES : undefined`. That
is what feeds `effectivePathname` (`/dashboard` → `/courier/dashboard`) and therefore what makes
`ROLE_REQUIRED["/courier/dashboard"]` match on the hub. `isVendorHost` is tested first: the two
can never both be true for one hostname (different first labels), so the order only matters if
an env var is ever misconfigured to point at the other's host, and the vendor host is the older,
more load-bearing one.

**The `/courier/*` routes bring their own chrome.** `src/app/courier/layout.tsx` is a thin
Server Component — it keeps the section's `metadata` — wrapping
`src/components/courier/CourierShell.tsx`, which is the Client Component that renders the sticky
top bar and the Logout button. The split is forced: a `"use client"` module cannot export
`metadata`, and the shell needs `usePathname()` to render `/courier/register` **bare**. That
comparison is exact and safe because `/courier/register` is never rewritten — only `/` and
`/dashboard` are — so the rewritten dashboard path fails the equality and gets the shell.

The shell exists because the courier dashboard previously had **no chrome of its own**: it
inherited the storefront Header, and the storefront Header was where its sign-out lived.
Suppressing that without a replacement would leave a signed-in courier with no way out.

Two deliberate differences from the seller shell:

- **It has a "← Back to GreenPack" link.** Rule 4 below says the vendor center has none; a
  vendor's shopping session is a *different account*, whereas a courier's is the *same* one, so
  stranding them would be gratuitous. `siteUrl("/")` is absolute, so it resolves on both hosts.
- **Logout lands on `/login` with no `mode`**, because there is no courier lane to select.

**Why this exists:** Supabase session cookies are host-only, so each hostname gets an independent
session. Logging into the vendor center no longer replaces the customer session. For the courier
hub that independence is a **side effect, not the goal** — a courier's account *is* their
customer account, but the cookie still cannot cross, so after signing in on the hub they are a
guest on `greenpackdelight.com` until they sign in there too. Widening the cookie to
`.greenpackdelight.com` was considered and rejected: it would re-couple the vendor center.

Rules that keep it working — breaking any of them silently re-couples the hosts:

1. **Sign-out is always `scope: "local"`, never `"global"`.** Global revokes the refresh token
   server-side for the whole user, which would sign them out of *every* host. Applies to
   `src/app/seller/layout.tsx`, `src/components/courier/CourierShell.tsx`, and
   `src/context/AuthContext.tsx`.
2. **Cross-host links must be absolute.** Use `vendorUrl()` / `courierUrl()` / `adminUrl()` /
   `siteUrl()` from `src/lib/hosts.ts`. A bare `/` or `/dashboard` stays on whichever host rendered
   it.
3. **"Become a Vendor" / "Sell on GreenPack" links point at the vendor host and open in a new tab**
   (`vendorUrl("/sell")` + `target="_blank"`). They live in `Header`, `MobileNav`, `Footer`, and
   `CTABanner` — change all four together or the entry points drift apart. The courier
   equivalents (`courierUrl("/")`) live in `Header`, `MobileNav`, and `Footer` — there is no
   courier link in `CTABanner` — and also open in a new tab.
4. **The vendor center has no link back to the customer site** — the "← Back to site" button was
   removed deliberately. The seller header's logo still points at `/`, which on the vendor host
   resolves to `/dashboard`.
5. **Vendor-facing links out of a shared page use `vendorUrl()` for both the host and the path.**
   `src/app/sell/page.tsx` renders on both hosts, so its "Register Your Business" buttons point at
   `vendorUrl("/vendor/register")` and "Log in to your dashboard" at `vendorUrl("/login?mode=vendor")`.
   A bare `/vendor/register` would follow whichever host rendered the page, and a bare `/login`
   opens the **customer** lane — which is exactly the bug those two links previously had.
6. **Post-login redirects stay on the host that owns the session.** A vendor's cookie only exists on
   the host they signed in on, so `src/app/login/page.tsx` picks `vendorUrl`'s clean `/dashboard`
   only when it is already on the vendor host, and `/seller/dashboard` otherwise. Jumping hosts
   there lands them on a signed-out page. The courier case is the same shape with one extra twist:
   `/browse` — the default landing spot for a signed-in non-vendor — is outside the courier
   allow-list, so on the hub the default becomes `siteUrl("/browse")`. Without that, a non-courier
   signing in on the hub bounces through `/dashboard` (fails the role check) back to `/`, i.e. the
   "become a courier" advert.
7. **A page that renders on more than one host must read `headers()` to pick its links.**
   `src/app/become-courier/page.tsx` is served directly on the customer host *and* as the `/`
   rewrite target on the hub, so its "Log in to your dashboard" link has to follow:
   `onCourierHost ? "/login?redirect=/dashboard" : "/login?redirect=/courier/dashboard"`.
   Otherwise the hub leaks `/courier/dashboard` into the address bar at the exact moment a courier
   signs in — the thing its clean URLs exist to avoid. Same rule for
   `src/app/api/auth/reset/request/route.ts`, which must return a recovery link on the origin that
   asked: GoTrue builds the session on whichever origin the link points at, so a reset started on
   the hub that returns to the customer site leaves the hub signed out, which reads as the reset
   having silently failed. `src/app/api/auth/callback/route.ts` needs it only for the default
   `next` (`/dashboard` on either closed host — `/` is the pitch on the hub, so it would drop a
   signed-in courier on the advert); its vendor-lane backstop does not extend to couriers, because
   a courier sign-in can only ever be *started* on the hub — there is no `mode=courier` to carry
   across hosts — so `origin` is already the host that owns the session.

Vendor sign-out lands on `/login?mode=vendor`, and middleware forces that lane for any `/login`
request on the vendor host, so a vendor never sees the customer sign-in copy.

**That forcing is a redirect, and it must stay one.** `/login` is a Client Component that reads the
lane through `useSearchParams()`, which reflects the **browser** URL. A rewrite — the obvious
"optimization", since it hides the ugly query string — injects `mode=vendor` into the server render
only; the client then hydrates against the bare `/login`, recomputes `isVendorIntent` as `false`,
and throws the vendor copy away. The page flashes the right heading and settles on the customer
one. This is the same trap as `usePathname()` reporting the browser path rather than the rewrite
target; the rule is that **anything a client component reads off the URL must be delivered by
redirect, not rewrite.**

**The vendor and courier hosts exempt `/login` from the guest-only bounce; the admin console does
not.** `AUTH_ONLY_GUEST` normally sends a signed-in visitor straight to their dashboard, and that
is what the customer host still does. On those two hosts `/login` is the front door — every other
route there redirects to `/dashboard` — so bouncing off it would leave signing out as the only way
to reach it. The visible
symptom is a link explicitly labelled "Log in to your dashboard" (on `/sell`, and on
`/become-courier`) silently entering whichever account the cookie already holds, which reads as
the site signing you in by itself. The exemption is `isClosedHostLoginPage =
(onVendorHost || onCourierHost) && effectivePathname === "/login"` in `middleware.ts`; `/register`
still bounces. The admin console is deliberately left out of it — see **The admin console** below
for why that omission is load-bearing rather than an oversight.

The guest-only bounce's target is host-aware too: a signed-in **courier** leaving `/login` goes to
`onCourierHost ? "/dashboard" : "/courier/dashboard"`, for the same clean-URL reason as rule 6.

Auth matching in middleware runs against the **rewritten** path (`effectivePathname`), not the
incoming one — otherwise `/` on the vendor host doesn't match `ROLE_REQUIRED["/seller/dashboard"]`
and unauthenticated visitors get the dashboard shell.

**The admin console.** Same detection, and the one host with **no rewrite map at all** — the
console keeps `/admin/*` on the subdomain, so nothing needs mapping and all five existing internal
links (`/admin`, `/admin/vendors`, `/admin/couriers`, `/admin/outreach`, `/admin/support`) keep
working untouched.
That is the whole of the change: `ADMIN_HOST_ALLOWED_PREFIXES = ["/admin", "/login",
"/reset-password", "/api", "/not-found", "/_next"]` plus the file-request fallback, and everything
else redirects to `/admin`. There is no `/dashboard` equivalent, because there is no second page to
land on.

`/` is deliberately **not** in the allow-list: it bounces to `/admin`. What a visitor gets there
depends on the device gate (below), which runs before everything else on this host:

| Browser | Every path, `/login` included | `/admin/*` |
|---|---|---|
| **Not enrolled** (no gate cookie) | 404 — a stranger learns nothing | 404 |
| Enrolled, signed out | `/login` renders | → `/login?redirect=<path>` |
| Enrolled, signed in, **not** an admin | → signed out of this host, `/login?redirect=…&error=not_admin` (the form says why) | same |
| Enrolled, signed in as admin, **code not entered yet** (`aal1`) | `/login` → `/admin` → `/admin/verify` | → `/admin/verify?redirect=<path>` |
| Enrolled, admin **through Google Authenticator** (`aal2`) | `/login` → `/admin` | the console |
| Enrolled, admin, signed in **over 12 h ago** or **unused for 1 h** | signed out (here and at the Auth server), `/login?redirect=…&error=expired` | same |
| Any of the above, opening the **door link** | its session is ended; always the form | — |

The middle two rows changed on 2026-12-10, after the owner reported the console "not responding".
Both used to be the 404, which on an enrolled device only ever made the console look broken: a
bookmarked `/admin` with an expired session 404'd, and the wrong account was **stuck** — `/login`
bounced it to the storefront and every other path 404'd, with no sign-out anywhere, so the only way
to switch accounts was clearing cookies by hand. (The owner's personal Gmail is a legacy **vendor**
account; the admin is a different Gmail. Google's account chooser makes that an easy slip.) The
sign-out expires the `sb-*-auth-token` cookies directly (`signOutOfConsole` in `middleware.ts`)
rather than calling `auth.signOut()`, which keeps them when its network call fails — and a kept
cookie would loop. Cookies are host-only, so the same account's storefront session is untouched.
Saying "not an admin" is safe **only because the gate already passed**: a device holding the key is
the owner's. Off the admin host, `hideIfUnauthorized` still answers 404.

`src/app/not-found.tsx` points its two buttons at `siteUrl()` on this host. Relative, they went to
`/packages` and `/`, which this host sends straight back to the 404 — buttons that looked dead,
which is most of what "not responding" was.

You sign in on the console through the ordinary **customer lane**. There is no `mode=admin`, for
the same reason there is no `mode=courier`: an admin's account *is* their customer account, and
`/login` on this host is not forced to anything.

**The admin host is the one closed host whose `/login` is NOT exempted from the guest-only
bounce** (see the paragraph above). For the vendor and courier hosts `/login` *is* the front
door, so bouncing off it would leave signing out as the only way back. The console's front door is
`/admin`, so leaving `/login` un-exempted is what lets `greenpackdelight.com/admin` hand a
signed-in admin straight through: the customer host redirects to
`adminUrl("/login?redirect=/admin")`, and on arrival the bounce finds a signed-in admin and
forwards to `/admin`, where the cookie is already valid. Adding the exemption later would silently
reintroduce a redundant "sign in again" step. A signed-in **non-admin** hitting the bounce here is
signed out of the host and shown the form with `error=not_admin` (the table above) — not sent to
the storefront, which is what stranded the wrong account before.

That cross-host redirect is rule 6's shape with one addition — it is **gated on none of the three
closed hosts**, so it cannot fire anywhere but the customer host:
`!onVendorHost && !onCourierHost && !onAdminHost && pathname.startsWith("/admin")`, redirecting to
`adminUrl("/login?redirect=" + pathname)`. It routes through `/login` rather than straight to the
path because cookies are host-only: an admin signed in on the customer host is a *guest* on the
console, and `adminUrl("/admin")` would show him a 404 at the exact moment he asked for his queue.
The sign-in door gives the right result either way — signed in there, it forwards; not signed in,
he signs in once.

**`AdminShell` — and why it had to come first.** No page under `src/app/admin/` had a sign-out of
its own, and `/admin/support` was *already* suppressed in `AppChrome`'s `STANDALONE_PREFIXES`, so
an admin on the support console had **no way out** before this change. The other four pages only
had one because the storefront `Header` happened to wrap them. Suppressing chrome for a whole host
makes that gap universal, so `src/components/admin/AdminShell.tsx` closes it first: a sticky top
bar with the logo, a **five-tab nav** (Admin · Elite · Couriers · Outreach · Support), and a Logout
button.

The layout split is forced and identical in shape to the courier pair: `src/app/admin/layout.tsx`
stays a Server Component so it can export `metadata`, and renders `AdminShell`, the Client
Component that needs `usePathname()` to mark the current tab. Three deliberate differences from
`CourierShell`:

- **It has nav; the courier hub has none.** A courier has one page, the console has five.
- **No `STANDALONE_PATHS`.** `CourierShell` needs one because `/courier/register` renders bare
  under its own layout. Nothing under `/admin` does, so the shell applies uniformly.
- **Sign-out reuses `useAuth().signOut`** rather than copying `CourierShell`'s inline block.
  `AuthProvider` is mounted in the root layout, and that function already does `scope: "local"`
  with a storage purge and a retry — the security-required behaviour, kept in one place.

Its five-tab `isActive` treats `/admin` **exactly** and the other four by prefix, because `/admin`
is a prefix of all four — otherwise the Admin tab would light up on every page.

No link back to the storefront, following the vendor centre's rule 4 rather than the courier's
divergence: the console is a closed host whose every other path redirects away, so `siteUrl("/")`
would be the one way to leak the storefront into an admin tab. The logo points at `/admin`.

**The twin gate.** Requested as a "twin gate" to protect the panel because *"sometimes my IP or
home network can change"* — and that clause is the requirement, because it rules out the obvious
design: **an IP allow-list is precisely the thing that breaks when a network changes.** So this
door is bound to the **device**, not the address. No IP is consulted anywhere.

(The product actually named "Twingate" was researched and is not buildable here. Its *Privileged
Access for Web Apps* fronts **private** in-cluster resources, is documented as **in beta — request
access**, and deploys as a Kubernetes-shaped **Layer 7 reverse proxy** whose `Host`-header
behaviour is undocumented for this case. `isAdminHost()`, `AppChrome`, and every branch in
`middleware.ts` key off `request.headers.get("host")`, so a rewritten Host would switch host
detection off for the whole feature. Doing it for real means renting a VM, moving the DNS record
off Vercel, managing its certificate, and installing the Twingate Client on every device — which
makes the console *harder* to reach when a network changes, the opposite of the request. Twingate
publishes official Next.js middleware guides for verifying its injected JWT, so if GreenPack ever
gets a private network the app-side half is a drop-in; the infrastructure is the blocker, not the
code.)

Three doors, independent of each other (the third was added on 2026-12-10, at the owner's request
for "Google Authenticator on the admin page"):

| Door | Proves | Bound to | Survives an IP change |
|---|---|---|---|
| **A** the door key | this browser was granted access | a long-lived cookie | **yes — that is the point** |
| **B** the identity | this session is an `admin` | the Supabase session cookie | yes |
| **C** the phone | that session was confirmed with a Google Authenticator code (`aal2`) | the same session | yes |

Door B is `ROLE_REQUIRED["/admin"]` — on this host it sends anyone who isn't a signed-in admin to
the sign-in form (the table above), elsewhere `hideIfUnauthorized`'s 404. Door A is small: `ADMIN_GATE_COOKIE = "gp_admin_gate"`, an
`httpOnly`/`secure`/`sameSite: "lax"` cookie on `path: "/"` with a 400-day `maxAge` (the browser
ceiling). Its value is an **HMAC of a fixed string keyed on the secret**, never the secret itself —
so a leaked cookie grants access without disclosing the URL that mints it.

Enrolment is one secret URL, visited **once per browser**:
`https://admin.greenpackdelight.com/gate/<secret>`. It sets the cookie, **ends whatever console
session the browser held** (at the Auth server too), and forwards to `/login?redirect=/admin` — so
enrolling always shows the form. The link proves the device, never the person: on 2026-12-11 the
owner opened it in a profile signed in to the console months earlier and walked straight in. There
is nothing to redo when a network changes, because the network was
never consulted. Rotating `ADMIN_GATE_SECRET` invalidates every enrolled device at once — that is
the revocation story.

**In Vercel it is a Secret-type variable, which is write-only**: after saving, nobody — the owner
included — can read the value back, and `vercel env pull` cannot either. So the full door link has
to be kept (a password manager) at the moment the value is set. If it is lost, recovery *is*
revocation: save a new value, redeploy (an env change only reaches new deployments), and visit the
new link once per browser. On 2026-12-10 the owner had no copy of the October value; a fresh one
can be made with `openssl rand -hex 32` (hex, because it travels in a URL path).

**Door C — Google Authenticator (Supabase Auth MFA, TOTP).** Supabase does the cryptography: the
admin account carries a TOTP factor, and a code from it upgrades the session from `aal1` (signed
in) to `aal2`. The level is the `aal` claim of the access token; `tokenAal()`/`sessionAal()` in
`src/lib/mfa.ts` read it, which is safe only because `getUser()` has just accepted that same token
on the same client (decoding is not verifying — call them after `getUser()`, never instead of it).
Three places enforce it:

- **Middleware**, at the end of the role check: an admin on any `/admin/*` page who is not `aal2`
  goes to `/admin/verify?redirect=<path + query>`; on `/admin/verify` an `aal2` admin is forwarded
  to `safeAdminRedirect(redirect)` (a console path or `/admin` — never another host, never the
  verify page itself).
- **`requireAdmin()`** (`src/lib/admin-auth.ts`), which every `/api/admin/*` and
  `/api/support/agent/tickets*` route now imports — the eight routes that carried private copies of
  the check were switched to it, because a copy is where a new rule gets missed. Below `aal2` it
  answers **403 `{ mfaRequired: true }`**, on every host: `/api` is not behind the device gate.
- **`/admin/verify`** itself (`src/app/admin/verify/page.tsx`): with no verified factor it enrols
  one (QR code, a typed setup key, and on phones an `otpauth://` link), clearing any half-finished
  unverified factors first; with one, it asks for the code. `challengeAndVerify` writes the `aal2`
  session cookie and the page does a **full navigation** so middleware sees it. AdminShell hides its
  nav on this page (every tab would only bounce back) but keeps Logout.

**A console session does not last for ever.** Supabase sessions never expire on this plan (no
time-boxed or inactivity limit), so a browser that once reached the console used to stay in. Now a
session is accepted on the console only if it **signed in under 12 hours ago** and was **used in the
last hour** (`ADMIN_SESSION_MAX_AGE_S` / `ADMIN_SESSION_IDLE_S` and `consoleSessionVerdict()` in
`src/lib/mfa.ts`); otherwise middleware ends it — `auth.signOut({ scope: "local" })`, bounded to 3 s,
then the cookies are expired regardless — and shows the form with `error=expired`, and
`requireAdmin()` answers **401 `{ sessionExpired: true }`**. The sign-in time is the oldest `amr`
timestamp in the access token (Supabase carries them unchanged through refreshes; a token without
them fails closed). "Used" is the newest of the `amr` timestamps and the **`gp_admin_seen`** cookie,
which every console page and every successful `requireAdmin()` call re-sets: `<unix s>.<HMAC>` keyed
on `ADMIN_GATE_SECRET` and bound to the `session_id`, so it can't be edited forward or moved to
another sign-in, with a one-hour `maxAge`. The verify page is checked too, so a stale sign-in can't be
topped up with a code alone. Within those limits the code is asked once per sign-in. Tested on a
local stack (33 checks) by moving `auth.mfa_amr_claims` back in time and refreshing the token.
Prerequisites and recovery:

- **TOTP must be enabled on the Supabase project** (Authentication → Multi-Factor). It is on by
  default for hosted projects; the **CLI's local `config.toml` ships it off** —
  `[auth.mfa.totp] enroll_enabled/verify_enabled = true` for a local stack. Off, the page says so
  (`mfa_totp_enroll_not_enabled`) instead of failing silently.
- **Lost phone**: remove the factor and the next sign-in sets up a new one —
  `delete from auth.mfa_factors where user_id = (select id from auth.users where email = '<admin email>');`
  in the SQL editor (or delete it from the user in the Auth dashboard). The setup key shown during
  set-up restores the codes on a new phone without this, which is why the page says to keep it.
- **Not covered yet** (deliberately, as a follow-up): admin powers that bypass the console. RLS
  policies that grant admins extra reads/writes check `profiles.role = 'admin'` inline (003, 004,
  005, 009, 016, 018, 023) and the shared routes that also admit an admin (`/api/orders/[orderId]`,
  `/api/deliveries*`, `/api/courier/payout`, `/api/seller/*`, `/api/shops/[shopId]`) check the role
  only — so an `aal1` admin session still has those powers outside the console. Closing it means an
  `aal2` condition in each of those policies (a migration) and in those routes; an admin on another
  host could then no longer use them at all, because the verify step exists only on the console.

Four properties are load-bearing rather than incidental:

1. **An unset `ADMIN_GATE_SECRET` fails CLOSED.** `adminGateValue()` returns `""`, no cookie can
   match, and the host serves 404s and nothing else — including `/login`. That is the safe
   direction, and it is worth stating explicitly because the neighbouring `rateLimit()` in
   `src/lib/rate-limit.ts` deliberately fails **open**. The two must not be assumed to agree.
2. **A wrong secret is indistinguishable from any other ungated path** — the same `/not-found`
   rewrite with a 404 that `hideIfUnauthorized` already returns. A distinct error would confirm the
   URL exists and turn the secret into something guessable by oracle.
3. **The gate sits before the closed-host block**, so an ungated visitor learns nothing about the
   host's shape — not even which paths redirect where. Every branch returns through
   `withAuthCookies()` like every other branch in the file; the gate cookie is set *after* that
   call so the two never contend for the same response.
4. **The comparison is constant-time** (`gateSafeEqual`). A plain `===` leaks the secret one byte
   at a time to anyone willing to measure the response.

`ADMIN_GATE_SECRET` is **server-only** — no `NEXT_PUBLIC_` prefix, ever: a `NEXT_PUBLIC_` value is
inlined into the client bundle, which would hand the secret to every visitor. `/_next` stays exempt
or dev breaks, and file requests are exempt mechanically (their last segment contains a dot). The
enrolment path needs no entry in the allow-list: it is handled and returned before the closed-host
block ever runs, and nothing in the app links to it.

**Do not layer a Vercel `deny` IP allow-list on top of this.** A WAF `deny` fires at the edge
*before* the app runs, so it would block `/gate/<secret>` itself and lock you out of the very
mechanism that frees you from IP — the exact failure the gate exists to remove. A `log`-only rule is
fine and useful; a blocking one is not. (Vercel WAF Custom Rules exist on every plan, and **Hobby
caps this project at 3 total**. The neighbouring options are all wrong here: Trusted IPs are
Enterprise-only — that *is* the proper allow-list tool, and it is not on this plan; Password
Protection is Pro at $20/mo/project; Vercel Authentication is project-scoped and would gate the
public storefront too.)

Env: `NEXT_PUBLIC_VENDOR_URL`, `NEXT_PUBLIC_COURIER_URL`, `NEXT_PUBLIC_ADMIN_URL`, and
`NEXT_PUBLIC_SITE_URL` (all optional in production — the defaults in `hosts.ts` are the real
domains). Locally set them to `http://vendor.localhost:3000`, `http://courier.localhost:3000`,
`http://admin.localhost:3000`, and `http://localhost:3000`; `vendor.localhost`,
`courier.localhost`, and `admin.localhost` are also listed in `allowedDevOrigins` in
`next.config.ts` (a missing entry there shows up as unstyled headings or half-loaded pages in dev,
because Next.js blocks the cross-origin dev CSS/HMR requests).

**Supabase Redirect URLs — all nine, and they are not interchangeable:**

```
http://localhost:3000/**                 ← customer lane, local
http://vendor.localhost:3000/**          ← vendor lane, local
http://courier.localhost:3000/**         ← courier hub, local
http://admin.localhost:3000/**           ← admin console, local
https://greenpackdelight.com/**          ← customer lane, production (the apex — it 307s to www)
https://www.greenpackdelight.com/**      ← customer lane, production — where the store actually runs
https://vendor.greenpackdelight.com/**   ← vendor lane, production
https://courier.greenpackdelight.com/**  ← courier hub, production
https://admin.greenpackdelight.com/**    ← admin console, production
```

Supabase matches the **full origin**, so `localhost` does not cover `vendor.localhost`,
`courier.localhost`, or `admin.localhost` — they are different hosts, and a wildcard on one does not
cover the others. Each missing entry costs one host in one environment.

The failure mode is quiet and easy to misread: an unlisted `redirectTo` is **not** rejected.
GoTrue silently discards it and substitutes the project's **Site URL**, so a Google sign-in started
on the vendor host comes back to production instead of to the dev server. Nothing errors, no code
is wrong, and it looks like an OAuth bug in the app. Leave Site URL pointed at production — it is
the fallback for everything unlisted, and pointing it at localhost would break real sign-ins.

**The `www` entry was missing in production on 2026-12-10** (checked by reading
`auth.flow_state.referrer` after an `/auth/v1/authorize` call: a `www` callback came back as the
bare Site URL, while the admin host's was kept). The apex 307s to `www`, so every storefront Google
sign-in was affected. It still signs people in, because the browser client exchanges the `?code=` on
the homepage, but `next` and the callback route's lane handling are skipped. The fix is that one
dashboard entry; no code is involved.

### Vendor Accounts (split identity)
One email, **two accounts**. A person who shops and sells with `user@example.com` has a customer
account and a separate vendor account — separate `auth.users` rows, separate passwords, separate
sessions. `profiles.role` still means exactly what it always did; what changed is that a vendor
account is no longer a role worn by the customer row.

`auth.users.email` is unique, so two rows cannot both own `user@example.com`. The vendor row is
therefore keyed on an internal address, while the address the person actually typed lives in
`profiles.email` (nullable, deliberately **not** unique — unique only among vendors, via a partial
index):

| | `auth.users.email` | `profiles.email` |
|---|---|---|
| Customer account | `user@example.com` | `user@example.com` |
| Vendor account | `v.<uuid>@vendors.greenpackdelight.com` | `user@example.com` |

`src/lib/vendor-identity.ts` is the **only** place that constructs or interprets a vendor auth
address. `makeVendorAuthEmail()` mints one, `findVendorIdentity()` resolves a typed email to the
vendor account registered under it, `createVendorAccount()` builds the pair.

**Never display `user.email` on a vendor surface.** For a vendor it is the internal address. Read
`profile.email` instead (`/api/profile`, `/api/seller/payout`, `/api/vendor/register`). Customer
surfaces are unaffected — a customer's two addresses are identical.

Each sign-in path resolves the lane before authenticating, because the typed email is *not* the
address a vendor signs in with:

- **Password / OTP** — `email-otp/start` and `complete` take `mode`; the vendor lane signs in
  against `resolveVendorAuthEmail(email)`. The OTP row and the emailed code stay on the typed
  address, so the code lands in the right inbox.
- **Password reset** — `reset/request` takes `mode`, generates the recovery link for the vendor
  row, and redirects to the vendor host so the session lands in the vendor cookie jar. Aimed at an
  email with no vendor account it stops rather than mailing a link that would reset the *customer*
  password.
- **Google** — the interesting one. Google can only ever prove the address; it cannot say "this is
  the vendor John." `handleGoogleSignIn` passes `mode` to `/api/auth/callback`, which exchanges the
  code and then, on the vendor lane, resolves the email to a vendor account, signs the Google
  session out (`scope: "local"`), and mints a vendor session via
  `generateLink({ type: "magiclink" })` → `verifyOtp({ token_hash, type: "magiclink" })`. No vendor
  account → sign out and go to `/vendor/register`, never silently granting the customer session on
  a vendor page. The trust boundary holds: Google asserted control of the address, and we map it to
  the vendor account registered under it.

**The vendor lane finishes on the vendor host, whatever host the callback was served from.**
`handleGoogleSignIn` refuses to *start* the round-trip anywhere else — off the vendor host it hands
the browser to `vendorUrl("/login?mode=vendor")` first — and the callback redirects with
`new URL(safeNext, VENDOR_ORIGIN)` rather than the request's own `origin`. Both halves are needed,
and the second is the non-obvious one: `origin` is merely wherever the browser landed, and because
Supabase session cookies are **host-only**, landing on the wrong host means landing *signed out*.
The failure is not subtle either — the default `next` is `/dashboard`, which exists only on the
vendor host, so a vendor-lane callback served from the customer host builds
`http://localhost:3000/dashboard` and 404s. A vendor-lane callback that still arrives on the
customer host is a backstop case (stale link, hand-built URL): it signs the just-exchanged customer
session out and restarts on the vendor host.

Redirect URLs must therefore cover **both** origins — `http://vendor.localhost:3000/**` alongside
`http://localhost:3000/**` locally. GoTrue matches on the full origin, and an unlisted one is
**silently substituted with the project's Site URL** (`https://greenpackdelight.com`), which is the
"Google bounces me to the live site" symptom. There is no error to read. To check what GoTrue
actually decided, hit `/auth/v1/authorize?provider=google&redirect_to=…` and read the resulting
`auth.flow_state.referrer` — it stores the sanitized value.

Two smaller consequences:

- `createVendorAccount()` creates the auth row with `user_metadata.contact_email`, and
  `handle_new_user()` (migration 017) prefers that over `new.email`, so a new profile's
  `profiles.email` is the visible address from the first write.
- A **customer account on the same email is not a conflict** when registering as a vendor — that is
  the feature. Only a second *vendor* account for one email is rejected, in the app layer and by the
  partial unique index.

Vendors registered before migration 017 keep signing in on their real-email row: the backfill gives
them a `profiles.email`, so `findVendorIdentity()` finds them, and their `authEmail` comes back as
the real address. They are not split, and not broken.

### Registration Identity (role-scoped email gate)
`src/lib/account-identity.ts` is the one home for the question every registration form asks before
anything expensive happens: **"does this address already belong to an account in the lane being
applied for?"** It is deliberately one column per lane, because the three accounts a person can
hold are not the same account:

| Lane | Is a conflict | Is **not** a conflict |
|---|---|---|
| customer | a customer or courier role; a legacy (pre-017) vendor that owns the typed address | — |
| vendor | any vendor identity (`findVendorIdentity()`) | a customer account on the same email — that is the split-identity feature |
| courier | a `courier` role; an **approved** or **pending** `couriers.application_status`; a legacy vendor | a plain customer account — it is the account the application attaches to |

An **admin** address is refused with a generic message in every lane, before the lane rules: saying
"that is an admin" would turn the registration form into a directory of the console's operators.

Two exported shapes:

- `checkRegistrationEmail(email, role)` — the gate. Called by **`/api/verify/send-email`** *before*
  the OTP is generated and mailed, so a conflict costs neither the person's time nor our mail
  quota. That route accepts `role` (absent or unrecognised → `customer`, which is what every caller
  predating the field was) and, on the vendor lane, `slug` — a taken shop URL is the same kind of
  form-field conflict, and `/api/vendor/register` can only report it after a code has been fetched
  and typed. On the courier lane the response's `existingAccount` lets the page say *before* the
  code that the application will join an account the address already has.
- `findConsumerAccount(email)` — resolves the reusable customer account for the attach path. It
  requires both `profiles.role = 'customer'` **and** that the row's auth user is keyed on the typed
  address; a split vendor's profile also carries the visible address, and attaching a courier
  application to a vendor login would put delivery work under the wrong account.

Both read through `createAdminClient()`: the caller is a signed-out form, so there is no session for
RLS and `profiles` is not world-readable. This makes the check an enumeration oracle **by
construction** — the caller learns an address is taken in a given lane. That is the requested
behaviour, kept as narrow as possible (role-scoped answers, generic admin refusal) and still behind
the route's two rate limiters.

**The courier attach path.** `/api/courier/register` resolves first, then either creates or
attaches. `auth.users.email` is unique, so a second auth row for an address that already has one
can never exist — attaching is the only way to register an existing customer as a courier. Three
properties are load-bearing:

1. **The typed password is discarded, never applied.** Applying it would silently change a
   customer's password from a courier form — including on a typo. The OTP has already proved
   control of the mailbox, so a session is minted the way a password reset mints one
   (`generateLink({ type: "magiclink" })` → `verifyOtp`, after a **local** sign-out), and the stored
   password is left alone.
2. **The existing profile is not overwritten.** Name, phone, and date of birth are filled only where
   blank; replacing saved data because someone applied to deliver would be real loss.
3. **The UI is told.** The response carries `attached`, and the page explains that the application
   was attached and the existing password is unchanged.

**Couriers sign in on the customer lane.** `/api/auth/email-otp/start` and `/complete` both admit
`role = courier` when `mode = customer`. There is deliberately no `mode=courier` (a courier's
account *is* their customer account), so that lane is the only door they have; excluding them locked
approved couriers out of their own hub and told them they were vendors. The two gates are
defense-in-depth and must stay in step.

### Database Access Layer (`src/lib/db.ts`)
Single source of truth for all data queries. Auto-detects Supabase config:
- **Supabase configured** → queries `shops`, `services`, `products`, `reviews` tables
- **Not configured** → falls back to mock TypeScript data in `src/lib/data/`

Key functions: `dbGetShops()`, `dbGetShopById()`, `dbGetServicesByShopId()`, `dbGetProductsByShopId()`, `dbGetReviewsByShopId()`, `dbGetFeaturedShops()`

Row mappers convert Supabase `snake_case` to app `camelCase` types.

**Elite-first ordering.** `dbGetShops()` chains `.order("is_elite", { ascending: false })`
*first*, ahead of the requested `rating` / `created_at` sort — so an admin-approved Elite shop
leads every listing while each tier keeps the order the visitor asked for. PostgREST applies
chained `.order()` calls in sequence, which is the multi-key sort this needs.
`filterShops()` in `src/lib/utils.ts` is the **mock path's half of the same rule** and must agree
with it, or behaviour diverges the moment `NEXT_PUBLIC_SUPABASE_URL` is unset: it applies the same
elite-first sort *after* its `sortBy` switch, relying on `Array.prototype.sort` being stable
(ES2019) so the inner order survives within a tier. Sorting elite *before* the switch instead would
let elite win only ties — a 4.9 non-elite would still jump a 3.0 elite.

With **zero** approved elite shops both paths collapse to exactly the previous single-key
ordering, which is what makes the change regression-free. `is_elite` is additionally honoured by
`dbGetShops({ elite: true })` as a *filter* — a filter and an ordering are different jobs, and both
are wanted.

**The image display rule.** A shop is **displayable only with a thumbnail, a banner, and at least
one gallery image**. It is a *display* rule — applied where shops are **listed**, never at identity
lookup — so a shop can be saved, editable, and real while being invisible to customers. That gap is
deliberate and the UI is required to say so rather than let a vendor assume the save failed.

One rule, three runtimes, and they must agree:

| Layer | Where | What it is |
|---|---|---|
| SQL | `shops.images_complete` — the generated column in migration 021 | What the Supabase path filters on |
| JS | `shopImagesComplete()` in `src/lib/utils.ts` | The predicate itself, and the mock path's half |
| UI | the shop editor and the seller dashboard | Reports the verdict; never computes its own |

`dbGetShops()` and `GET /api/shops` apply `.eq("images_complete", true)`; `filterShops()`,
`searchShops()`, `getShopsByCategory()`, and `getFeaturedShops()` apply the predicate in JS. The
JS half is not redundant with SQL for the same reason the elite-first sort is not: it is the mock
path's implementation, and the two must agree or behaviour diverges the moment
`NEXT_PUBLIC_SUPABASE_URL` is unset.

Four properties are load-bearing rather than incidental:

1. **The filter runs before the pagination cut, not after it.** `GET /api/shops` chains
   `.eq("images_complete", true)` **ahead of** `.range(offset, offset + limit - 1)`. Filtering
   after the cut returns a short page while displayable shops sit just past the boundary — a bug
   that looks like missing data rather than a misplaced filter.
2. **The predicate counts array *length*, not non-blank entries.** `gallery.length >= 1` —
   deliberately, so the generated column can mirror it with `jsonb_array_length`. Making the TS
   stricter than the SQL would break the pair. The **editor's save filters blanks** before sending,
   so the editor must feed the predicate the *sanitized* array (`savedGalleryUrls` in
   `src/app/seller/shop/page.tsx`) — fed the raw form, a single empty row reads as `[""]`, which
   the predicate calls present and the save stores as nothing, and the editor shows "you are
   listed" for a shop that is not.
3. **`getShopById` is deliberately unfiltered.** Identity lookup answers "what is shop X", and the
   vendor fixing an incomplete shop needs to read back what they saved. Note the consequence: an
   incomplete shop **is still reachable at `/shop/[shopId]` by anyone holding the URL** — that page
   checks only `if (!shop) notFound()`. It is unlisted in the sense that decides *discovery*
   (browse, search, category, homepage), not in the sense of being unreachable. Gating it needs an
   owner check on that page; the owner is already available as `shop.owner` (`mapShop` maps it from
   `owner_id`), so that is a small change rather than a refactor. This is current behaviour, not an
   endorsement.
4. **`images_complete` is generated, so it is never written.** It is derived by Postgres from
   `images`; a client that sends it gets an error, which is the correct outcome.

**The rule's admin-side half — image outreach.** `/admin/outreach` exists because this rule hides a
shop from customers while the vendor is only told on pages they may never open again: 91 of 95
production shops were saved, real, and invisible. The panel reads **this same column** —
`.eq("images_complete", false)` — so **SQL decides who gets emailed**, and the page never
re-derives the list in JavaScript. The helper that describes *which pieces* are missing feeds the
email copy only; it mirrors `shopImagesComplete()` piece for piece (including property 2's
array-length quirk), and if it ever disagrees and comes out empty, the copy falls back to the
generic three-item checklist rather than changing who receives mail. Two further properties are
load-bearing:

- **It sends to `profiles.email`** — never `shops.contact.email`, and never `auth.users.email`. The
  last of those is a split vendor's *internal* address
  (`v.<uuid>@vendors.greenpackdelight.com`, see **Vendor Accounts**), so mailing it reaches nobody.
- **The test send has no `testTo` parameter, by design.** The sample goes to the calling admin's own
  address, resolved server-side from the session; an arbitrary recipient would turn an admin
  endpoint into an open relay.

Sends are recorded in `shop_image_outreach` (migration 022) — **on success only**, so a failed
delivery leaves no row and the panel offers it again.

**Migration 021 must be applied before this ships.** `dbGetShops()` returns `[]` on any query
error, so a missing `images_complete` column does not fail loudly — it silently empties every
listing on the site. **Migration 022 must be applied before `/admin/outreach` is deployed**, for
the same class of reason: the panel's GET reads that table, and a missing one renders as an empty
queue — which reads as "no unlisted shops" rather than as a fault.

### Supabase Clients
Use the correct client for context:

| File | Use When |
|------|----------|
| `src/lib/supabase/client.ts` | Client components (`"use client"`) |
| `src/lib/supabase/server.ts` | Server Components, Route Handlers, Middleware |
| `src/lib/supabase/admin.ts` | Route Handlers that need to bypass RLS (service_role) — **never expose to client** |

### SMS Notifications (Termii)
`src/lib/termii.ts` — Nigerian SMS via Termii API (`api.ng.termii.com`). Mock-logs when `TERMII_API_KEY` is not set.
- `notifyCouriersOfJob(jobId, phones[])` — new delivery job alert
- `notifyCustomerCourierAssigned(phone, name, courierPhone)` — courier on the way
- `notifyVendorItemArrived(phone, orderRef)` — courier at vendor pickup
- `notifyCustomerDeliveryComplete(phone, orderRef)` — delivery done
- Auto-normalizes Nigerian phone numbers to international format (`0xxx` → `234xxx`)

### AI Shop Images — **dormant** (`/api/seller/shop/image`)
**There is no in-app image generator in the UI.** The route below is complete and correct but
**nothing calls it**; the vendor-facing half is now `src/components/ui/MakeImageWithGoogle.tsx`,
which is Google's two image generators and nothing else.

It was removed on 2026-10-09 because it cannot succeed at a $0 provider balance, not because it
was broken: `imageConfig()` checks *configuration*, never the account balance, so a key that is
present but unfunded passes and the button appears — then the first real generation returns `402`.
Verified that day: OpenRouter lists `inclusionai/ming-image-0.1-design` at `0` on every pricing
field, but it carries **no `:free` suffix**, and a non-`:free` endpoint requires a funded account
whatever it lists — a live call on a $0 account returns `402 "Insufficient credits. This account
never purchased credits."` Only **two** of the 61 image models OpenRouter lists are all-zero-priced,
both in that one model's family, so there is no free image tier there to fall back to.

**The route is kept, not deleted.** The request was to remove the vendor-facing *option*, not the
capability, and restoring it is a client-side re-mount with no server work. Its header carries the
same warning. Note that Google is **not** a drop-in replacement: Gemini is
`POST /v1beta/models/{model}:generateContent` → `candidates[0].content.parts[].inlineData.data`,
where this route speaks OpenRouter's `POST {baseUrl}/images` → `data[0].b64_json`. Repointing
`SHOP_IMAGE_AI_BASE_URL` at Google would be a **code change, not an env change**. Google has no free
programmatic image tier either — `gemini-2.5-flash-image` is not on the free tier, and image
generation left it in December 2025.

Should it be restored, `GET` returns capability + quota (`{ available, used, limit }`); `POST` takes
`{ description }` (trimmed, 1–300 chars) and returns `{ url }`. Four properties make it safe to ship:

1. **Availability is the server's answer, not the client's assumption.** With
   `SHOP_IMAGE_AI_API_KEY` or `SHOP_IMAGE_AI_MODEL` unset, `GET` answers `available: false` and the
   Generate button is simply **absent** — never present-and-failing, never a button that 503s the
   moment a vendor has typed a description. `SHOP_IMAGE_AI_MODEL` deliberately has **no default**:
   a wrong guess at a text model id is harmless, a wrong guess at an image model id either 400s or
   silently bills at a rate nobody chose.

   Availability is checked against **configuration, not against the provider account** — which is
   precisely the gap that made the feature unusable in practice and got it pulled. That is why the
   route gives the provider's account-level statuses (401/402/403) their **own** copy instead of the
   generic branch: `402` means our credit balance, and answering it with "try describing it
   differently" is advice the vendor could follow forever without ever succeeding. The daily cap is
   what makes the feature affordable, not a nicety.
2. **The cap is durable, never client state.** `shop_image_generations` (migration 020) is the
   ledger; `POST` counts the caller's rows in the last 24h and returns `429` *before* the paid call.
   `SHOP_IMAGE_AI_DAILY_LIMIT` defaults to 5. Unlike the support assistant's `:free` text model,
   **there is no free image tier**, so a cap is load-bearing. Exposure is bounded by
   vendors × cap × price-per-image, not by traffic: the cost lands only when a vendor chooses to
   generate.
3. **The provider's output is untrusted.** The returned bytes get the *identical* magic-byte
   validation an uploaded file gets, via the shared `src/lib/image-bytes.ts` — the declared
   `media_type` is ignored for the same reason a client-declared MIME is. A non-image, a truncated
   payload, or a disguised HTML/SVG document is rejected before it can reach Storage.
4. **The Google links are always rendered, in every state — and styled as buttons, identically.**
   `MakeImageWithGoogle` shows both free routes (`https://gemini.google.com/app` and
   `https://labs.google/fx/tools/flow`) side by side, with a "Show the steps" walkthrough one click
   away. Both carry the **same** `ROUTE_BUTTON` fill — one shared constant, not two literals —
   because Flow is not the lesser option: it is the only route in the countries where Gemini's
   image tools are not offered, and an outlined Flow read as the fallback. Both are visible at once
   rather than one behind the disclosure: with no in-app generator left, collapsing either would
   hide half the feature. The labels stay **Gemini** and **Flow**; Google makes both products, so
   calling either one "Google" would name the pair rather than the route.

   Three details here are load-bearing rather than cosmetic. The links are **styled as controls, not
   as grey body text** — the original was `text-gray-500` with no underline, read as a caption, and
   vendors did not realise it was clickable. The steps panel is **collapsed by default** because this
   component renders three times on the shop editor (thumbnail, banner, gallery) and seven open steps
   each time would bury the form. And the secondary route is Google **Flow**, not ImageFX: Google
   retired standalone ImageFX into Flow, so the old `labs.google/fx/tools/image-fx` URL redirected
   into Flow while the label still promised "ImageFX" — a vendor who clicked it landed somewhere
   the copy had not described. Flow's real image flow (documented at
   `https://labs.google/fx/tools/flow`) puts the image/video switch behind the **model-name button
   inside the prompt box**, and it defaults to *video*; that is the step everyone misses, so the
   copy spells it out. Gemini's route needs the prompt to open with "Create an image of…", because
   asked plainly it replies with text instead of a picture.

Provider note: OpenRouter's image API is **`POST {baseUrl}/images`**, *not* `/images/generations`,
and it returns base64 inline (`data[0].b64_json`) with **no `url` field at all**. There is therefore
no remote image URL for the server to fetch, which is also why no server-side URL-fetch path exists.
Both uploaders (`ImageUpload`, `ImageGalleryUpload`) render `MakeImageWithGoogle` as a **shared child**
rather than one wrapping the other — they do not share an upload path (the gallery has its own
`fetch("/api/upload")`), and the gallery's multi-image grid and ordering controls make a merge
larger and riskier than the shared child. Each parent decides where its own image goes; the helper
reports **nothing** back, because the vendor downloads the picture and uploads it through the parent
exactly as if they had taken it themselves.

### OTP Verification
`verification_otps` table stores 6-digit codes (email/phone), TTL 10 min, auto-cleaned via DB trigger. API route `/api/verify` handles validation. `OTPInput` and `PasswordStrength` components live in `src/components/auth/`.

### Server vs Client Components
Server Components by default. Only add `"use client"` when the component needs:
- React hooks (useState, useEffect, useContext)
- Event handlers (onClick, onChange)
- Browser APIs

**Client components**: CartContext, SearchBar, MobileNav, FilterBar, VideoShowcase, ProductCard, ServiceCard, CartItem, CartItemList, CartSummary, ThemeToggle, FAQAccordion, CategoryCard, CourierShell, AdminShell, ImageUpload, ImageGalleryUpload, MakeImageWithGoogle, cart/page, checkout/page, help/page, wishlist/page, profile/page, login/page, register/page, signup/page, vendor/dashboard/page, courier/dashboard/page

### State Management
- **Cart**: `src/context/CartContext.tsx` — React Context + `useReducer`
  - Actions: `ADD_ITEM`, `REMOVE_ITEM`, `UPDATE_QUANTITY`, `UPDATE_NOTES`, `CLEAR_CART`
  - Access via `useCart()` hook from `src/hooks/useCart.ts`
- **Theme**: Managed by `next-themes` ThemeProvider in `src/components/providers/ThemeProvider.tsx`
- **Auth**: Supabase session (SSR cookie-based, persisted across server/client)
- **Search/Filter**: URL search params (`searchParams`) on browse page — no client state

### Category Reveal (CSS-only, never `useState`)
Subcategories reveal on hover/focus through Tailwind **named groups** — `group/row` +
`group-hover/row:` + `group-focus-within/row:` — not through React state. This is a property to
preserve, not a style preference: it keeps `CategorySidebar` and its `CategoryRail` export Server
Components, and ships no JS to decide the reveal. `group-focus-within/row:` is what gives keyboard
users the same reveal.

**Panels never open except under a pointer or focus.** Nothing derives an open group from the URL:
the sidebar reads `activeCategory` / `activeGroup` only to mark the *current* row and tile, and the
scope props do not open anything. A bare `/browse` shows the group rail and nothing else — as does
every other `/browse` state, including a leaf view. `CategoryRail` is hover-only for the same
reason, so the homepage and `/browse` behave identically.

**No space is reserved for a panel, on either surface.** Panels are `absolute left-full` with an
explicit `w-[19rem]`, so they overlay whatever sits beside the rail — the homepage's shop sections,
`/browse`'s own grid — and the sidebar column is sized by the rail alone (13.5rem). This is worth
stating because the previous arrangement had that space held open: the panels were sized
`left-48 right-0` into a column reserved by `w-[32rem]` on the `/browse` flex item, and the column
was load-bearing *only* because the space existed to be painted into. At rest it was a bordered
empty box beside a 192px rail, which is what the user reported. Two consequences are easy to
re-break: `/browse`'s sidebar wrapper must not carry `overflow-y-auto` (any `overflow` other than
`visible` on one axis computes the other to `auto`, which would clip the panel that now overflows
it), and the panel's `left-full` needs its `w-48` nav to stay fixed, since that nav is what sizes
the aside, the column, and the panel's origin all at once. Both panels keep `shadow-lg` for the
same reason: they lift off real content that is merely underneath, not off the box they sat in.

**`CategoryRail` is `absolute`, not `fixed`** — and that is a correctness property, not taste.
`fixed` pinned it to the viewport, so it stayed over the left edge of every section that scrolled
under it and covered real text. Absolute, it belongs to the page: it occupies the top-left corner
on arrival and scrolls away with the hero. The homepage root div carries `relative` for this, which
is load-bearing in the other direction — without a positioned ancestor the rail would resolve
against the document and `top-8` would park it behind the 80px sticky header. Everything else about
the arrangement is unchanged: `top-8` reproduces the on-screen 112px the old `fixed top-28`
resolved to, and `z-40` still keeps it under the header (`z-50`) and over `HeroSection` (`z-20`).

That is a deliberate departure from what this section used to describe. The sidebar formerly
resolved an `openGroup` with two clauses — an explicit `?group=`, else the group owning the active
leaf — and rendered that panel `block` at rest, so `/browse?category=plumber` painted a panel the
visitor had not asked for. Both clauses are gone. **Do not reintroduce one to "restore" deep-link
targeting:** the reveal is a pointer affordance, and a deep link's job is to select the *listing*,
which the row and tile highlighting still shows.

Below `lg` — where `:hover` cannot exist — the equivalent is a native `<details>`, closed at rest:
`FilterBar`'s pill row (all 45 leaves) and `MobileNav`'s drawer. Same "closed until asked", still no
state. At `lg`+ on touch there is now **no reveal at all**: `:hover` does not exist and no URL opens
a panel, so a rail row's tap navigates to that group's listing with every panel shut. Leaf
navigation on such a device goes through `FilterBar`'s `<details>` row (`lg:hidden`, so reachable by
narrowing the window) or by typing `?category=`. Adding a touch affordance back would need an
explicit opt-in — a `@media (hover: hover)` gate is not available, since `tailwind.config.ts` sets
no `future.hoverOnlyWhenSupported`.

### Path Alias
`@/*` maps to `./src/*` (configured in `tsconfig.json`)

## Database Schema (Supabase)

### Tables
| Table | Description |
|-------|-------------|
| `profiles` | Extends `auth.users` — role, full_name, phone, avatar_url, DOB, email/phone_verified, terms_accepted, **`email`** (the address the user typed; may repeat across a customer and a vendor row) |
| `shops` | Vendor shop listings — owner_id, slug, category, location (JSONB), contact (JSONB), images (JSONB), video (JSONB), tags, is_verified, is_featured, **`is_elite`** (set by admin review only, never from a vendor request — see `trg_guard_shop_elite`) |
| `services` | Shop services — price, price_type (fixed/from/hourly), duration, is_available |
| `products` | Shop products — price, original_price, image, in_stock, quantity |
| `reviews` | Customer reviews — rating, comment, customer_name/avatar |
| `orders` | Customer orders |
| `deliveries` | Courier delivery jobs |
| `verification_otps` | 6-digit OTP codes — identifier (email/phone), type, expires_at, used |
| `support_tickets` | Customer support tickets (queued/assigned/resolved) |
| `support_messages` | Support chat messages linked to tickets |
| `shop_image_generations` | AI shop-image usage ledger — owner_id, shop_id (nullable, `ON DELETE SET NULL`), model, cost_usd, created_at. Indexed on `(owner_id, created_at desc)`, which is exactly the cap query. RLS is owner `SELECT` only: every write goes through `createAdminClient()`, so an INSERT policy would be unused config *and* a standing channel to forge usage rows, and a DELETE policy would let a vendor reset their own daily cap |
| `shop_image_outreach` | Vendor image-outreach send ledger — shop_id (`ON DELETE CASCADE`), owner_id and sent_by (both `SET NULL`), **`to_email`** (denormalised on purpose: the address can change, and a bounced send must stay attributable to the address that received it), sent_at. Indexed on `(shop_id, sent_at desc)` — the panel's only read is "the latest send per shop". RLS is enabled with **no policies at all**, a different shape from `shop_image_generations` above: nothing vendor-facing reads this table, so a `SELECT` policy would have no caller, and an INSERT policy would be unused config *and* a standing channel to forge "already emailed" rows — which is exactly the state that makes the panel skip a vendor who was never contacted. Every write goes through `createAdminClient()`. One row per email *actually sent*: a failed send leaves no row, so the panel offers it again. There is deliberately **no `is_test` column** — the test send writes nothing, because it is not outreach |

### Triggers
- `on_auth_user_created` → auto-creates `profiles` row on signup with role from `raw_user_meta_data`, and `email` from `contact_email` (the split vendor's real address) falling back to `new.email`
- `trg_guard_profile_role` → blocks role changes except by an admin or the service role
- `trg_cleanup_otps` → deletes expired OTPs (>1hr) on each insert
- `trg_guard_shop_elite` → blocks client writes to `shops.is_elite`, `is_verified`, and `is_featured`; only an admin or the service role may set them (migration 018)

## Styling Conventions

### Dark Mode Color Mapping
Apply these consistently when adding dark mode to new components:

| Light | Dark | Usage |
|-------|------|-------|
| `bg-white` | `dark:bg-gray-900` | Page/panel backgrounds |
| `bg-gray-50` | `dark:bg-gray-900/50` | Section backgrounds |
| `bg-gray-100` | `dark:bg-gray-800` | Image placeholders, subtle bg |
| `bg-green-100` | `dark:bg-green-900/30` | Icon circles, highlights |
| `text-gray-900` | `dark:text-white` | Headings |
| `text-gray-700` | `dark:text-gray-300` | Labels, secondary text |
| `text-gray-600` | `dark:text-gray-400` | Body text |
| `text-gray-500` | `dark:text-gray-400` | Muted text |
| `text-green-600` | `dark:text-green-400` | Links, prices, accents |
| `border-gray-200` | `dark:border-gray-700` | Card/section borders |
| `border-gray-300` | `dark:border-gray-600` | Input borders |
| `hover:bg-gray-100` | `dark:hover:bg-gray-800` | Hover states |
| `focus:ring-green-200` | `dark:focus:ring-green-900` | Focus rings |

### General Rules
- Green-themed branding (green-50 through green-950 palette)
- `cn()` utility from `src/lib/utils.ts` for conditional class merging
- Mobile-first responsive: 1-col → 2-col (`md:`) → 3-col (`lg:`)
- Inter font via `next/font/google` + Material Symbols Outlined icons via Google Fonts CDN
- Framer Motion on interactive elements (Button `whileTap`, Card `whileHover`)
- Page background: `bg-[#f6f8f7]` light / `dark:bg-gray-900`

### Image Handling
- Use `next/image` with `unoptimized` for external placeholder URLs (placehold.co)
- Add `placeholder="blur"` and `blurDataURL={BLUR_PLACEHOLDER}` to all images
- `BLUR_PLACEHOLDER` is a green-tinted SVG base64 constant from `src/lib/utils.ts`

## Environment Variables
```env
NEXT_PUBLIC_SUPABASE_URL=          # Supabase project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=     # Supabase anon/public key
SUPABASE_SERVICE_ROLE_KEY=         # Supabase service role (server-only, never expose)
TERMII_API_KEY=                    # Termii SMS API key
SUPPORT_AGENT_API_KEY=             # Shared secret for backend agent event ingestion
SUPPORT_AI_API_KEY=                # Support assistant model key (server-only)
SUPPORT_AI_PROVIDER=               # "openrouter" (default) | "openai"
SUPPORT_AI_MODEL=                  # Defaults per provider — openrouter: meta-llama/llama-3.1-8b-instruct:free
SUPPORT_AI_BASE_URL=               # Defaults per provider (openrouter.ai/api/v1)
SUPPORT_AI_APP_URL=                # Attribution header for the provider
SUPPORT_AI_APP_NAME=               # Attribution header for the provider
SHOP_IMAGE_AI_API_KEY=             # AI shop-image key (server-only). DORMANT — see AI Shop Images
SHOP_IMAGE_AI_MODEL=               # No default, deliberately — an unset model means no generation, no spend
SHOP_IMAGE_AI_BASE_URL=            # Defaults to https://openrouter.ai/api/v1
SHOP_IMAGE_AI_DAILY_LIMIT=         # Per-vendor images per 24h (default 5). The cap is what bounds cost
NEXT_PUBLIC_SITE_URL=              # Customer-site origin (optional; hosts.ts defaults to the real domain)
NEXT_PUBLIC_VENDOR_URL=            # Vendor-center origin (optional; defaults to vendor.greenpackdelight.com)
NEXT_PUBLIC_COURIER_URL=           # Courier-hub origin (optional; defaults to courier.greenpackdelight.com)
NEXT_PUBLIC_ADMIN_URL=             # Admin-console origin (optional; defaults to admin.greenpackdelight.com)
FOODSTUFF_ONLY=                    # Storefront mode — server-only. Unset/true = single-seller food store
                                   # (marketplace hidden). "false" restores the marketplace. See
                                   # **Foodstuff-only mode & packages**.
GPD_HUB_LAT= / GPD_HUB_LNG=        # Packing hub coordinates — package delivery is priced from here.
                                   # Defaults to central Abuja (CBD) as a placeholder; set the real hub.
GPD_HUB_ADDRESS= / GPD_HUB_PHONE=  # Shown to couriers as the pickup point (defaults: generic + WhatsApp no.)
ORDERS_NOTIFY_EMAIL=               # Where the staff packing notice goes on each paid order (default: support@)
AI_PROVIDER=                       # Shopping assistant — "openrouter" (default, any OpenAI-compatible API) | "gateway"
AI_API_KEY=                        # Server-only. Required for openrouter. Gateway uses AI_GATEWAY_API_KEY / Vercel OIDC
AI_MODEL=                          # No default, deliberately: unset = assistant hidden (no spend)
AI_VISION_MODEL=                   # For list photos (defaults to AI_MODEL)
AI_BASE_URL=                       # Defaults to https://openrouter.ai/api/v1
AI_JSON_SCHEMA=                    # "off" for models without json_schema structured outputs
AI_TIMEOUT_MS=                     # Wait before the rule-based answer steps in (default 35000; photos ×1.5)
AI_DAILY_LIMIT= / AI_GLOBAL_DAILY_LIMIT=   # Per person per task per 24 h (20) / whole store per 24 h (2000)
AI_CLIENT_SALT=                    # Optional HMAC key for guest keys (defaults to the service-role key)
SPITCH_API_KEY=                    # Voice ordering (Spitch) — server-only. Unset = no "Say it" anywhere; voice routes 404
SPITCH_BASE_URL=                   # Defaults to https://api.spitch.app
SPITCH_TIMEOUT_MS=                 # Per voice call (default 25000, at most 55000). 50000 for the self-hosted server
VOICE_DAILY_LIMIT=                 # Voice listening + speaking calls per 24 h for the whole store (default 150)
VOICE_GUEST_LIMIT=                 # Spoken questions a day for a guest (default 3; 0 = signed-in shoppers only)
VOICE_GUEST_IP_LIMIT=              # Spoken questions a day from all guests on one IP together (default 30)
ADMIN_GATE_SECRET=                 # The admin console's door key — server-only, NEVER prefix with
                                   # NEXT_PUBLIC_ (that inlines it into the client bundle). Unset, the
                                   # console serves 404s and nothing else: it fails CLOSED, deliberately
                                   # the opposite of rateLimit() in src/lib/rate-limit.ts. Rotating it
                                   # revokes every enrolled device at once. See **The twin gate**.
```

## Key Files Reference
| File | Purpose |
|------|---------|
| `src/lib/constants.ts` | Site name, currency symbol, config values |
| `src/lib/utils.ts` | All utility/query functions + BLUR_PLACEHOLDER |
| `src/lib/db.ts` | Supabase data access layer with mock fallback |
| `src/lib/supabase/client.ts` | Browser Supabase client |
| `src/lib/supabase/server.ts` | Server Supabase client |
| `src/lib/supabase/admin.ts` | Admin/service-role client (server only) |
| `src/lib/termii.ts` | Termii SMS notification helpers |
| `src/lib/vendor-identity.ts` | Split vendor/customer account identity — the only place a vendor auth address is built or read |
| `src/lib/account-identity.ts` | Role-scoped registration gate — the pre-OTP email conflict check per lane, and the customer-account resolver the courier attach path uses |
| `src/lib/hosts.ts` | Multi-host helpers — `isVendorHost()`, `isCourierHost()`, `isAdminHost()`, `vendorUrl()`, `courierUrl()`, `adminUrl()`, `siteUrl()` |
| `src/types/index.ts` | All TypeScript interfaces |
| `src/context/CartContext.tsx` | Cart state provider |
| `src/hooks/useCart.ts` | Cart hook |
| `src/middleware.ts` | Auth + role-based route protection + the closed vendor, courier, and admin hosts + the admin gate |
| `src/components/layout/AppChrome.tsx` | Suppresses storefront Header/Footer on the closed hosts and standalone routes |
| `src/components/courier/CourierShell.tsx` | The courier hub's own top bar + Logout (its layout must stay a Server Component to export `metadata`) |
| `src/components/admin/AdminShell.tsx` | The admin console's own top bar, its five-page nav, and a sign-out — which no `/admin/*` page had before, because the storefront Header used to supply it. Its layout is split the same way `courier/layout.tsx` is, and for the same reason. The nav is hidden on `/admin/verify` |
| `src/lib/mfa.ts` | Door C helpers — `ADMIN_VERIFY_PATH`, `tokenAal()` / `sessionAal()` (read the session's `aal`, only after `getUser()`), `safeAdminRedirect()` |
| `src/app/globals.css` | Global styles, dark mode body, scrollbar |
| `tailwind.config.ts` | Theme colors, dark mode config, animations |
| `supabase/migrations/001_initial_schema.sql` | Core DB schema |
| `supabase/migrations/002_verification_and_profile_update.sql` | OTP + profile fields |
| `supabase/migrations/017_vendor_accounts.sql` | `profiles.email` + vendor-only uniqueness + trigger email |
| `supabase/migrations/018_elite_vendors.sql` | `shops.is_elite` + `elite_applications` + the elite guard trigger |
| `supabase/migrations/019_backfill_shop_category_ids.sql` | slug→id repair for seeded `category_id` (no-op against production) |
| `supabase/migrations/020_shop_image_generations.sql` | AI shop-image usage ledger — owner `SELECT` only; the daily cap's numerator |
| `supabase/migrations/021_shop_images_complete.sql` | `shops.images_complete` generated column — the display rule's SQL half. **Apply before shipping** |
| `supabase/migrations/024_categories_visibility.sql` | `categories.is_visible` (Foodstuff on, 45 off) + `admin_audit_log`. **Apply before deploying** |
| `supabase/migrations/025_packages.sql` | Packages, sizes, items + unpriced seed; `admin_upsert_package()`; order-line package columns; `orders.idempotency_key`; Soup hidden. **Apply before deploying** |
| `src/lib/storefront-mode.ts` | `isFoodstuffOnly()`, `SELLER_NAME`, the vendor-closed message |
| `src/lib/catalog-visibility.ts` | The category visibility rule (fails closed, 30 s cache) |
| `src/lib/packages.ts` / `src/lib/package-utils.ts` | Server package reads + purchase checks / client-safe helpers (pricing, grouping, cart lines) |
| `src/lib/delivery-hub.ts` | Hub origin + server-side package delivery quote (Abuja radius) |
| `src/lib/order-emails.ts` | Paid-order emails (customer + staff), sent once |
| `src/components/packages/` | Storefront: cards, detail, art, sections, icons, styles, ItemPicker, CustomisationSummary, ItemPhotos (line photos + the photo viewer) |
| `src/lib/shrink-photo.ts` | Browser-only: shrink a photo to a JPEG before upload (item photos, package photos, list photos for the assistant) |
| `src/lib/customisation.ts` / `src/lib/units.ts` | The one customisation pricing rule (swap pricing) / unit formatting and parsing — both client-safe |
| `src/lib/catalogue.ts` / `src/lib/store-settings.ts` | Item catalogue reads (dual path) / the owner's switches (fail closed, 30 s cache) |
| `src/lib/ai/` | The assistant: config, model, run, gate, ledger, catalogue context, choose, list, gift-note, pick |
| `src/components/assistant/` | HeroAssistant (the homepage's ask box), AssistantLauncher (/packages), HelpMeChoose dialog (lazy, portalled), PickCard, GiftNoteHelper, VoiceRecorder (+ `Heard`, `SpokenReply`, the guest voice allowance), `resume-voice.ts` (reopen voice after sign-in) |
| `src/lib/ai/speech.ts` | Voice: the Spitch calls (listen, translate, speak, delete files), the store-wide voice cap, the read-aloud token |
| `src/lib/wav.ts` / `src/lib/record-voice.ts` | WAV encode, parse and peak (client-safe; the server's check too) / browser recording → 16 kHz mono WAV |
| `scripts/generate-package-seed.mjs` / `scripts/assistant-evals.mjs` | SQL seed for 027 from the TS data / the assistant's scenario evals |
| `scripts/smoke.mjs` | `npm run smoke` — read-only checks of a deployed site. Writes nothing: its one write probe PATCHes an order id that can't exist |
| `src/lib/ai/speech-service.ts` | `speechService()`: `"spitch"` unless `SPITCH_BASE_URL` points somewhere other than spitch.app. The privacy page reads it to name the service the store really uses |
| `src/lib/package-jsonld.ts` | schema.org `Product` for `/packages/[slug]` (Offer, or AggregateOffer across sizes, in NGN). None for a package with no priced size |
| `supabase/migrations/026_orders_server_writes.sql` | Customers can't write orders directly. **Deploy the code first, then apply** |
| `supabase/migrations/027_customisation_and_assistant.sql` | Catalogue, links, snapshot column, switches, AI ledger. Additive — safe before the code |
| `supabase/migrations/028_itemized_boxes.sql` | Links every live line to a priced item (milk/malt in 100 g, gift lines with quantities). Data only; apply with the repricing |
| `supabase/migrations/029_item_photos.sql` | `catalogue_items.image_url` (https only). Additive and re-runnable; safe before or after the code |
| `supabase/migrations/030_voice.sql` | `ai_requests.task` allows `voice` and `speak`. Applied in prod (2026-12-15); on a fresh database, apply before voice goes live |
| `voice-server/` | Self-hosted, Spitch-compatible voice server for one GPU (Omnilingual ASR 7B for ha/yo/ig and NaijaVox for English since 2026-12-18, MADLAD-400 with a food glossary, YarnGPT2). Ran on a Brev A6000 from 2026-12-17; the store's voice from 2026-12-18 until voice was switched off on 2026-12-19 (`SPITCH_BASE_URL` + `SPITCH_API_KEY` + `SPITCH_TIMEOUT_MS`), reached through a reverse SSH tunnel to the OmniRoute VPS (`brev-tunnel.sh`), kept up by `brev-watchdog.sh`. Its README is the operator's guide |
| `src/lib/shop-columns.ts` | `SHOP_PUBLIC_COLUMNS`, the shop columns the public may read. Must match migration 031's grant |
| `src/lib/staff-auth.ts` | `requireCourierOrAdmin()`, the staff check for the legacy market-run API |
| `src/lib/age.ts` | The terms' age rule, shared by the sign-up forms and `/api/verify/signup` |
| `src/lib/postgrest-text.ts` | `likeTerm()`: typed text made safe inside a PostgREST `.or()` filter |
| `supabase/migrations/031_shop_settlement_private.sql` | Column grants on `shops` (bank details private), insert/rating guards, `check_rate_limit` locked to the service role. **Deploy the code first, then apply.** Applied in prod 2026-12-16 (`20261216081611`) |
| `vercel.json` | Pins functions to `dub1`, next to the database |
| `supabase/migrations/022_shop_image_outreach.sql` | Image-outreach send ledger — RLS enabled with no policies; one row per email actually sent. **Apply before deploying `/admin/outreach`** |

## Goals Folder Workflow

`goals/ACHIVED.md` is the user's prompt queue (the folder lives at the repo
root, *outside* the worktree, and is intentionally untracked — it holds the
user's working notes, not project source). Whenever the user asks you to
"execute the goals", "run the goals folder", or otherwise act on this file:

1. **Read `goals/ACHIVED.md`** and compute a hash of its contents
   (`sha256sum /mnt/c/Users/enejo/Desktop/GreenPack/goals/ACHIVED.md | awk '{print $1}'`).
2. **Compare against `goals/.last-executed`** — a single-line file in the
   same folder storing the hash of the prompt that was last executed.
   Because the folder isn't tracked in git, this marker is local-only;
   that's fine — it only needs to survive between sessions on the same
   machine.
3. **If the hashes match**: the prompt has already been run. Say so in one
   sentence and stop. Do NOT re-execute — repeating completed work wastes
   tokens and can re-introduce churn.
4. **If the hashes differ (or `.last-executed` is missing)**: execute the
   prompt end-to-end. After the work is committed and pushed to `master`,
   overwrite `goals/.last-executed` with the new hash.

Always run the comparison before touching code. The marker file is the
single source of truth for "what has been executed". If the user explicitly
says "re-run" or "ignore the marker", honor that and overwrite the marker
after.

## Skills

| Skill | Trigger | Description |
|-------|---------|-------------|
| `/feature-builder` | "add X to GreenPack", "build a new feature", "implement X" | Plans and implements new features end-to-end following all project conventions. Gathers requirements, explores code, plans, implements, updates CLAUDE.md, and verifies the build. |
