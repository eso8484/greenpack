import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminUrl, isAdminHost, isCourierHost, isVendorHost, siteUrl } from "@/lib/hosts";
import { isFoodstuffOnly } from "@/lib/storefront-mode";
import {
  ADMIN_SEEN_COOKIE,
  ADMIN_SEEN_COOKIE_OPTIONS,
  ADMIN_VERIFY_PATH,
  consoleSessionVerdict,
  safeAdminRedirect,
  seenCookieValue,
  sessionClaims,
} from "@/lib/mfa";

// Routes that require authentication (any role).
// `/vendor/register` is public — both guests and signed-in users land on the
// unified registration form (it lives outside /seller so it doesn't inherit
// the seller-dashboard sidebar layout). `/seller/shop` still requires auth
// because it edits an existing shop tied to the logged-in vendor.
// The shop POST endpoint flips the user's role to vendor on success.
const AUTH_REQUIRED = ["/profile", "/checkout", "/seller/shop"];

// Routes that should redirect away when user is already signed in
const AUTH_ONLY_GUEST = ["/login", "/register", "/signup"];

// Routes that require specific roles. Use specific subpaths instead of `/seller`
// so vendor onboarding (above) isn't blocked for customers.
const ROLE_REQUIRED: Record<string, string[]> = {
  "/vendor/dashboard": ["vendor", "admin"],
  "/seller/dashboard": ["vendor", "admin"],
  "/seller/products": ["vendor", "admin"],
  "/seller/services": ["vendor", "admin"],
  "/seller/payout": ["vendor", "admin"],
  "/seller/elite": ["vendor", "admin"],
  "/courier/dashboard": ["courier", "admin"],
  "/admin": ["admin"],
};

// Clean URLs served by the vendor host, mapped onto the /seller/* routes that
// actually implement them. The rewrite is internal: the address bar keeps the
// clean form, so `vendor.greenpackdelight.com/products` renders the products
// page without the customer site's route prefix leaking into vendor URLs.
//
// These seven keys mirror STANDALONE_EXACT in src/components/layout/AppChrome.tsx
// — keep the two lists in step. That list is what suppresses the customer
// Header/Footer, and because it contains BOTH the clean path and (via the
// `/seller` prefix) the underlying route, it holds whether usePathname()
// reports the browser URL or the rewritten one.
//
// `/seller/*` still resolves directly on the vendor host too, which is what
// keeps every existing internal link working with no component changes.
//
// `/` is deliberately absent: it is redirected rather than rewritten (below).
const VENDOR_REWRITES = new Map<string, string>([
  ["/dashboard", "/seller/dashboard"],
  ["/shop", "/seller/shop"],
  ["/services", "/seller/services"],
  ["/products", "/seller/products"],
  ["/payout", "/seller/payout"],
  ["/elite", "/seller/elite"],
  ["/onboarding", "/seller/onboarding"],
]);

// What the vendor host is permitted to serve. Everything else belongs to the
// storefront, and requesting it *here* is a dead end: chrome is suppressed on
// this host (see AppChrome), so a customer page would render with no header, no
// navigation and no route back. Such requests go to the dashboard instead, which
// bounces a signed-out visitor on to the vendor login.
//
// The clean rewrite targets are matched EXACTLY, not as prefixes: `/shop/xyz`
// is not the vendor's shop editor, it is the storefront's shop detail page, and
// letting it through would render exactly the dead end this list exists to
// prevent.
const VENDOR_HOST_ALLOWED_EXACT = [...VENDOR_REWRITES.keys()];

// …and these, together with everything beneath them.
const VENDOR_HOST_ALLOWED_PREFIXES = [
  "/seller", // the routes the clean URLs rewrite onto, still reachable directly
  "/sell", // the vendor pitch page — the landing "Become a Vendor" opens
  "/vendor/register",
  "/login",
  "/reset-password",
  "/api",
  "/not-found",
  "/_next", // HMR + data requests; redirecting these breaks the dev server
];

function isVendorHostPathAllowed(pathname: string): boolean {
  if (VENDOR_HOST_ALLOWED_EXACT.includes(pathname)) return true;

  if (
    VENDOR_HOST_ALLOWED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return true;
  }

  // A file request (robots.txt, manifest.webmanifest, …) rather than a page.
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  return lastSegment.includes(".");
}

// Clean URLs served by the courier hub, mapped onto the routes that implement
// them. The same internal-rewrite trick as the vendor host above: the address bar
// keeps the clean form, so the customer site's route prefix never leaks into
// courier URLs.
//
// `/` rewrites to the courier pitch rather than redirecting, which is a
// deliberate departure from the vendor host. There, serving the dashboard at `/`
// would make it indistinguishable from the customer homepage; a marketing landing
// page at `/` has no such ambiguity, and a rewrite keeps the hub's front door at a
// clean `/`.
//
// `/courier/register` is deliberately absent — the application form keeps its own
// path on both hosts, the same choice the vendor centre made for
// `/vendor/register`, so it needs no clean alias.
const COURIER_REWRITES = new Map<string, string>([
  ["/", "/become-courier"],
  ["/dashboard", "/courier/dashboard"],
]);

// What the courier hub is permitted to serve, for the same reason as the vendor
// allow-list above: chrome is suppressed on this host, so a storefront page served
// here would render with no header, no navigation, and no route back.
//
// `/terms` and `/privacy` are deliberately NOT listed. The application form links
// them at `siteUrl(...)` instead, so they open the customer site's versions in a
// new tab; serving them here would only mean rendering them without the chrome
// that makes them navigable.
const COURIER_HOST_ALLOWED_EXACT = [
  ...COURIER_REWRITES.keys(), // "/" and "/dashboard"
  "/become-courier", // the pitch, still reachable at its own path
];

const COURIER_HOST_ALLOWED_PREFIXES = [
  "/courier", // the application form, and the dashboard's real route
  "/login",
  "/reset-password",
  "/api",
  "/not-found",
  "/_next", // HMR + data requests; redirecting these breaks the dev server
];

function isCourierHostPathAllowed(pathname: string): boolean {
  if (COURIER_HOST_ALLOWED_EXACT.includes(pathname)) return true;

  if (
    COURIER_HOST_ALLOWED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return true;
  }

  // A file request (robots.txt, manifest.webmanifest, …) rather than a page.
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  return lastSegment.includes(".");
}

// The admin console's allow-list. The structural difference from the two hosts
// above is that there is nothing to rewrite: `/admin/*` keeps its own path on
// this host, so there is no ADMIN_REWRITES map and no EXACT list — every allowed
// path is a prefix.
//
// `/` is deliberately ABSENT. The console has no front door: a request for the
// host's root falls through to the closed-host block below and lands on `/admin`,
// which 404s for anyone who is not signed in as an admin. That is the intended
// greeting for a stranger who has found the hostname in a Certificate
// Transparency log.
const ADMIN_HOST_ALLOWED_PREFIXES = [
  "/admin", // all four console pages, matched by ROLE_REQUIRED["/admin"]
  "/login", // the customer lane — an admin signs in here like anyone else
  "/reset-password",
  "/api", // the console's own API routes; they self-check requireAdmin()
  "/not-found", // the rewrite target for every 404 on this host
  "/_next", // HMR + data requests; redirecting these breaks the dev server
];

function isAdminHostPathAllowed(pathname: string): boolean {
  if (
    ADMIN_HOST_ALLOWED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return true;
  }

  // A file request (robots.txt, manifest.webmanifest, …) rather than a page.
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  return lastSegment.includes(".");
}

// ── The gate ─────────────────────────────────────────────────────────────────
//
// A device door, not an IP door. It exists because the requirement behind it was
// "sometimes my IP or home network can change, which prevents my IP from reaching
// the panel" — and an IP allow-list is precisely the thing that breaks when a
// network changes. Nothing here consults an address.
//
// Two independent proofs guard the console, and neither subsumes the other:
//
//   Door A  the gate cookie  — this browser was granted access, long ago
//   Door B  the Supabase session + ROLE_REQUIRED["/admin"] — this session is an admin
//   Door C  the phone — that session was upgraded to `aal2` by a code from
//           Google Authenticator (see the end of the role check, and src/lib/mfa.ts)
//
// B and C do not last for ever: a console session must be under 12 hours old and
// used within the last hour, or it is signed out and asks for both again (the
// limits live in src/lib/mfa.ts). And opening the door link always ends whatever
// console session the browser held, so enrolling a browser always shows the form.
//
// Door B is the role check below. Off this host it is hideIfUnauthorized's 404;
// on this host, past door A, it sends the visitor to the sign-in form instead
// (signing a non-admin account out first) — a device that holds the key is the
// owner's, and a 404 there only made the console look broken. Door A is the
// cookie set by visiting /gate/<secret> once per device. Clearing the cookie
// locks an admin out; revoking the session is a separate act. Both must hold.
//
// An unset ADMIN_GATE_SECRET locks the console rather than opening it — the
// opposite of rateLimit() in src/lib/rate-limit.ts, which deliberately fails
// OPEN. The two must not be assumed to agree.
const ADMIN_GATE_COOKIE = "gp_admin_gate";
const ADMIN_GATE_PATH = "/gate";

// Exemptions are mechanical, not policy: Next's own asset/HMR requests must pass
// or dev breaks, and a file request is not a page.
function adminGateExempt(pathname: string): boolean {
  if (pathname.startsWith("/_next")) return true;
  const last = pathname.slice(pathname.lastIndexOf("/") + 1);
  return last.includes(".");
}

// Constant-time compare. A plain `===` leaks the secret one byte at a time to
// anyone willing to measure the response — and this comparison is reachable by
// the public, on a URL whose whole job is to be unguessable.
function gateSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// The cookie's value is an HMAC of a FIXED string keyed on the secret — never the
// secret itself. A leaked cookie therefore grants access without disclosing the
// URL that mints it, and rotating the secret invalidates every enrolled device at
// once. The version suffix is what makes a future change of scheme a rotation
// rather than a silent reinterpretation of existing cookies.
async function adminGateValue(secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode("gp-admin-gate-v1")
  );
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ── Foodstuff-only mode ──────────────────────────────────────────────────────
//
// While FOODSTUFF_ONLY is on (the launch configuration, src/lib/storefront-mode.ts)
// the marketplace is hidden, not deleted, and hiding links is not enough (build
// prompt §13.4): the routes themselves close.
//
// Pages redirect to /packages with a PERMANENT status, as the brief asks, so
// search engines transfer the old URLs. Two headers keep that reversible:
// `Cache-Control: no-store`, because browsers otherwise cache a 308 forever and a
// returning visitor would never see /browse again after the switch is turned off;
// and `X-Robots-Tag: noindex`, so nothing on the closed paths is indexed.
//
// The courier hub and the admin console are deliberately untouched: "Courier
// portal: no change", and the admin needs every category in reach.

/** Customer-host page paths that close, matched as exact paths or prefixes. */
const FOODSTUFF_CLOSED_PREFIXES = ["/browse", "/shop", "/sell", "/vendor", "/seller"];
/** `/foodstuff` itself closes; `/foodstuff/order/*` (past orders) stays open. */
const FOODSTUFF_CLOSED_EXACT = ["/foodstuff"];

function isFoodstuffClosedPath(pathname: string): boolean {
  if (FOODSTUFF_CLOSED_EXACT.includes(pathname)) return true;
  return FOODSTUFF_CLOSED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Marketplace and vendor APIs that refuse while the store is single-seller.
 * Reads of shops/products/services stay open — those routes apply the
 * category-visibility rule themselves — but every write, and everything a
 * vendor account does, is refused here.
 */
function isFoodstuffClosedApi(pathname: string, method: string): boolean {
  if (pathname.startsWith("/api/seller/") || pathname === "/api/seller") return true;
  if (pathname.startsWith("/api/vendor/") || pathname === "/api/vendor") return true;
  // The legacy market-run API (`/foodstuff`'s, closed above). Its tables were
  // never created in production, so it answered from demo data — including
  // demo phone numbers its status changes would text. The courier hub and the
  // admin console keep it (they are not closed), behind its own role check.
  if (pathname.startsWith("/api/foodstuff/") || pathname === "/api/foodstuff") return true;
  const marketplace = ["/api/shops", "/api/products", "/api/services"].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return marketplace && method !== "GET" && method !== "HEAD";
}

function isAssetRequest(pathname: string): boolean {
  if (pathname.startsWith("/_next")) return true;
  const last = pathname.slice(pathname.lastIndexOf("/") + 1);
  return last.includes(".");
}

function closedRedirect(target: string | URL): NextResponse {
  const response = NextResponse.redirect(target, 308);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

function closedApi(): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: "Green Pack Delight is the only seller for now, so vendor and marketplace changes are closed.",
    },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Read `host`, which Vercel normalises. Deliberately NOT `x-forwarded-host`:
  // clients can append to that header, which would let a request to the main
  // site claim to be the vendor host.
  const host = request.headers.get("host");
  const onVendorHost = isVendorHost(host);
  const onCourierHost = isCourierHost(host);
  const onAdminHost = isAdminHost(host);

  // Resolve the host's clean URLs onto the real routes BEFORE any auth matching
  // runs. Matching against the incoming path instead would let `/dashboard` slip
  // past ROLE_REQUIRED["/seller/dashboard"] (or "/courier/dashboard") and hand an
  // unauthenticated visitor the dashboard shell instead of a login redirect.
  //
  // Vendor is tested first. The two hostnames can never both match (different
  // first labels), but ordering it this way means a misconfigured
  // NEXT_PUBLIC_COURIER_URL pointing at the vendor host degrades to vendor
  // behaviour rather than to a host running both rule sets.
  const rewriteTo = onVendorHost
    ? VENDOR_REWRITES.get(pathname)
    : onCourierHost
      ? COURIER_REWRITES.get(pathname)
      : undefined;
  const effectivePathname = rewriteTo ?? pathname;
  const foodstuffOnly = isFoodstuffOnly();

  // ── Foodstuff-only closures (see the block comment above the function) ────
  // Placed before the Supabase client is even created: none of these answers
  // depends on who is asking, so they cost no auth round-trip.
  if (foodstuffOnly && onVendorHost && !isAssetRequest(pathname)) {
    // The vendor centre is closed to everyone: no sign-up, no sign-in, no pages.
    // Vendor records stay in the database, untouched, for the day it reopens.
    if (pathname.startsWith("/api")) return closedApi();
    return closedRedirect(siteUrl("/packages"));
  }
  if (foodstuffOnly && !onVendorHost && !onCourierHost && !onAdminHost) {
    if (pathname.startsWith("/api")) {
      if (isFoodstuffClosedApi(pathname, request.method)) return closedApi();
    } else if (isFoodstuffClosedPath(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/packages";
      url.search = "";
      return closedRedirect(url);
    } else if (
      (pathname === "/login" && request.nextUrl.searchParams.get("mode") === "vendor") ||
      (pathname === "/signup" && request.nextUrl.searchParams.get("role") === "vendor")
    ) {
      // The vendor lanes of the shared auth pages close too. A temporary
      // redirect: /login itself is very much open.
      const url = request.nextUrl.clone();
      url.searchParams.delete("mode");
      url.searchParams.delete("role");
      return NextResponse.redirect(url, 307);
    }
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  // getUser() may have refreshed the access token, in which case setAll wrote
  // NEW auth cookies onto `supabaseResponse`. Any response we return instead of
  // that object (every redirect/rewrite below) MUST carry those cookies over,
  // or the browser keeps the old (now-rotated) token and the very next request
  // looks logged-out — the intermittent "bounced to /login while signed in"
  // bug. This helper copies the refreshed cookies onto a redirect/rewrite.
  const withAuthCookies = (response: NextResponse) => {
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      response.cookies.set(cookie);
    });
    return response;
  };

  // The admin host, past the device gate: send the visitor to the console's own
  // sign-in form, signed out of this host. Used for a session that is not an
  // admin's (nothing on this host serves it — while it lived here every path
  // answered 404 and /login bounced away, so the wrong account was stuck), for an
  // admin session past the console's time limits, and on every visit to the door
  // link.
  //
  // The session is ended at the Auth server too — scope "local", this sign-in
  // only, never "global", which would sign the account out of every host — so a
  // forgotten console sign-in cannot be revived from a copy of its cookies. That
  // call is best-effort and bounded; the cookies are then expired outright
  // whatever it did, because `auth.signOut()` keeps them when its network call
  // fails, and a kept cookie here would loop straight back. Host-only cookies,
  // so the same account's storefront session is untouched.
  const signOutOfConsole = async (redirectPath: string, reason: "not_admin" | "expired" | null) => {
    if (user) {
      await Promise.race([
        supabase.auth.signOut({ scope: "local" }).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("redirect", redirectPath);
    if (reason) url.searchParams.set("error", reason);
    const response = withAuthCookies(NextResponse.redirect(url));
    const names = new Set([
      ...request.cookies.getAll().map((c) => c.name),
      ...supabaseResponse.cookies.getAll().map((c) => c.name),
    ]);
    for (const name of names) {
      if (name.startsWith("sb-") && name.includes("-auth-token")) {
        response.cookies.set(name, "", { path: "/", maxAge: 0 });
      }
    }
    response.cookies.set(ADMIN_SEEN_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  };

  // The vendor host has no landing page of its own. Serving one via rewrite would
  // make the vendor dashboard reachable at a path indistinguishable from the
  // customer homepage, which in turn would force the shared chrome component to
  // know which host it is on. Redirecting to the explicit clean path keeps every
  // vendor-host URL unambiguous instead.
  //
  // The courier hub has no equivalent block because it *does* have a landing page
  // — the pitch — so its `/` is rewritten rather than redirected. See
  // COURIER_REWRITES above.
  if (onVendorHost && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return withAuthCookies(NextResponse.redirect(url));
  }

  // Close the vendor host. Anything the storefront owns — /browse, /cart,
  // /wishlist, the customer /register and /signup — is not served here. Placed
  // after the `/` redirect so the homepage keeps its own explicit destination,
  // and before the auth checks so a blocked path never reaches them.
  if (onVendorHost && !isVendorHostPathAllowed(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return withAuthCookies(NextResponse.redirect(url));
  }

  // Close the courier hub the same way. `/dashboard` is the destination here too:
  // it is the one page on this host that produces a useful next step for whoever
  // arrives — a login form for a guest, the dashboard for a courier.
  //
  // Note this runs on the *incoming* pathname, not the rewritten one, so `/` on
  // this host is judged as `/` (allowed, then rewritten to the pitch below) and is
  // not swept up here.
  if (onCourierHost && !isCourierHostPathAllowed(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return withAuthCookies(NextResponse.redirect(url));
  }

  // ── The admin host ─────────────────────────────────────────────────────────
  //
  // The gate runs FIRST, ahead of the closed-host block below, so an ungated
  // visitor learns nothing about the host's shape — not even which paths redirect
  // where. Everything it refuses is answered with the same 404 rewrite
  // hideIfUnauthorized already uses, so "not allowed in" and "no such route" are
  // indistinguishable from outside.
  if (onAdminHost) {
    const secret = process.env.ADMIN_GATE_SECRET;

    // Enrolment. A correct secret mints the cookie; anything else — a wrong
    // secret, an empty one, a bare /gate — gets the ordinary 404. A distinct
    // error here would confirm the path exists and turn the secret into something
    // guessable by oracle, which is exactly what a shared secret must not be.
    if (pathname === ADMIN_GATE_PATH || pathname.startsWith(`${ADMIN_GATE_PATH}/`)) {
      const provided = pathname.slice(ADMIN_GATE_PATH.length + 1);
      if (secret && provided && gateSafeEqual(provided, secret)) {
        // Land on /login?redirect=/admin — always the form. Whatever console
        // session this browser still held ends here: the door link proves the
        // device, never the person, so it must not walk an old sign-in straight
        // back in (the owner saw exactly that from a profile signed in months
        // before). The person then signs in and enters the code.
        const res = await signOutOfConsole("/admin", null);
        // Set AFTER the sign-out's cookies so the two never contend for the response.
        res.cookies.set(ADMIN_GATE_COOKIE, await adminGateValue(secret), {
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 24 * 400, // the browser ceiling; the cookie is the door key
        });
        return res;
      }

      const url = request.nextUrl.clone();
      url.pathname = "/not-found";
      return withAuthCookies(NextResponse.rewrite(url, { status: 404 }));
    }

    // The gate itself. An unset secret yields expected === "", which no cookie
    // can equal, so the host serves 404s and nothing else — including /login.
    // Fail CLOSED: a missing env var must never be the thing that opens the door.
    if (!adminGateExempt(pathname)) {
      const expected = secret ? await adminGateValue(secret) : "";
      const presented = request.cookies.get(ADMIN_GATE_COOKIE)?.value ?? "";
      if (!expected || !gateSafeEqual(presented, expected)) {
        const url = request.nextUrl.clone();
        url.pathname = "/not-found";
        return withAuthCookies(NextResponse.rewrite(url, { status: 404 }));
      }
    }
  }

  // Close the admin host. There is no `/dashboard` equivalent to send people to —
  // `/admin` is the one destination that produces a useful next step: the console
  // for an admin, the sign-in form for anyone else who got past the gate.
  //
  // This runs on the *incoming* pathname, so `/` on this host is judged as `/`
  // (not allowed, no rewrite target) and is swept up here exactly like `/browse`.
  if (onAdminHost && !isAdminHostPathAllowed(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin";
    url.search = "";
    return withAuthCookies(NextResponse.redirect(url));
  }

  // The console used to live at greenpackdelight.com/admin. It does not any more,
  // and the old path hands over rather than 404s.
  //
  // It routes through the admin host's own /login rather than straight to the
  // path, because session cookies are host-only: someone signed in on the
  // customer host is a *guest* on the admin host, so a direct jump would show him
  // a 404 at the exact moment he asked for his console. Through /login it is
  // correct either way — already signed in there, /login forwards straight on;
  // not signed in, he signs in once.
  //
  // The three-host guard is explicit. Without it this would fire on a closed host
  // too and fight the blocks above for the same request.
  if (
    !onVendorHost &&
    !onCourierHost &&
    !onAdminHost &&
    pathname.startsWith("/admin")
  ) {
    const url = new URL(adminUrl(`/login?redirect=${pathname}`));
    return withAuthCookies(NextResponse.redirect(url));
  }

  // Redirect signed-in users away from guest-only auth pages.
  //
  // The closed hosts' `/login` is the one exception. That page is the front door
  // of a closed surface — every other route there redirects to `/dashboard` — so
  // bouncing a signed-in visitor off it leaves signing out as the only way to
  // reach it at all. In practice that makes an explicitly-labelled "Log in to
  // your dashboard" link on `/sell` (or `/become-courier`) silently enter
  // whichever account the cookie already holds, which reads as the site signing
  // you in by itself. Letting the form render is the honest outcome; the visitor
  // can still sign in as someone else, and `/dashboard` is one link away.
  //
  // The customer host keeps the conventional behaviour: a signed-in shopper is
  // sent on to the store rather than shown a login form.
  //
  // The admin host is deliberately NOT added to isClosedHostLoginPage. For the
  // vendor centre and the courier hub, /login *is* the front door and bouncing off
  // it would leave signing out as the only way back. The console's front door is
  // /admin, so /login can stay conventional — and that is load-bearing: it is what
  // lets the hand-off above auto-forward an admin who is already signed in on the
  // admin host. Adding the exemption later would silently reintroduce the "sign in
  // again" step, which is the bug the hand-off exists to remove.
  const isGuestOnlyPath = AUTH_ONLY_GUEST.some((route) => effectivePathname === route || effectivePathname.startsWith(`${route}/`));
  const isClosedHostLoginPage =
    (onVendorHost || onCourierHost) && effectivePathname === "/login";
  if (isGuestOnlyPath && user && !isClosedHostLoginPage) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    // The admin host is the only closed host /login is not exempted on. A signed-
    // in admin is forwarded to /admin below. Anyone else is signed out of this
    // host and shown the form again, told why — this used to send them to the
    // storefront instead, which left the wrong account stuck on the console: the
    // form unreachable, every other path a 404. Only a device past the gate gets
    // this far, so saying "not an admin" tells a stranger nothing.
    //
    // An admin whose session lives on the customer host is a guest on the admin
    // host, so he needs the host's own sign-in door — an absolute URL, for the
    // same reason rule 6 exists for vendors and couriers.
    if (onAdminHost && profile?.role !== "admin") {
      return signOutOfConsole("/admin", profile ? "not_admin" : null);
    }
    if (!onAdminHost && profile?.role === "admin") {
      return withAuthCookies(
        NextResponse.redirect(new URL(adminUrl("/login?redirect=/admin")))
      );
    }

    const url = request.nextUrl.clone();
    // On a closed host the dashboard lives at its clean URL, so send people there
    // rather than exposing the /seller or /courier prefix in the address bar.
    if (profile?.role === "vendor") url.pathname = onVendorHost ? "/dashboard" : "/seller/dashboard";
    else if (profile?.role === "courier") url.pathname = onCourierHost ? "/dashboard" : "/courier/dashboard";
    // Reachable now only on the admin host: the two early returns above take an
    // admin off every other host and take everyone else off this one.
    else if (profile?.role === "admin") url.pathname = "/admin";
    // A signed-in shopper goes to the store's front door. In Foodstuff-only
    // mode that is the packages homepage; /browse is closed.
    else url.pathname = foodstuffOnly ? "/" : "/browse";
    url.search = "";
    return withAuthCookies(NextResponse.redirect(url));
  }

  // Check auth-required routes
  const needsAuth = AUTH_REQUIRED.some((route) => effectivePathname.startsWith(route));
  if (needsAuth && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // Store the path the browser will actually re-request, not the rewritten
    // one, so a vendor-host visitor returns to its own clean URL.
    url.searchParams.set("redirect", pathname);
    // The login page already understands `mode=vendor`: it switches to the
    // vendor lane and offers vendor signup instead of customer registration.
    if (onVendorHost) url.searchParams.set("mode", "vendor");
    return withAuthCookies(NextResponse.redirect(url));
  }

  // Check role-required routes
  const matchedRoleRoute = Object.entries(ROLE_REQUIRED).find(([route]) =>
    effectivePathname.startsWith(route)
  );

  if (matchedRoleRoute) {
    const roleRoute = matchedRoleRoute[0];
    const hideIfUnauthorized = roleRoute.startsWith("/admin");

    if (!user) {
      // On the admin host the device gate has already been passed (it runs
      // before everything else there), so this is the owner's own browser,
      // signed out — a bookmarked /admin or an expired session. Show the sign-in
      // form rather than a 404 that reads as the console being broken.
      if (hideIfUnauthorized && onAdminHost) {
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        url.search = "";
        url.searchParams.set("redirect", pathname);
        return withAuthCookies(NextResponse.redirect(url));
      }
      if (hideIfUnauthorized) {
        const url = request.nextUrl.clone();
        url.pathname = "/not-found";
        return withAuthCookies(NextResponse.rewrite(url, { status: 404 }));
      }

      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("redirect", pathname);
      if (onVendorHost) url.searchParams.set("mode", "vendor");
      return withAuthCookies(NextResponse.redirect(url));
    }

    // Fetch role from profiles
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const allowedRoles = matchedRoleRoute[1];
    if (!profile || !allowedRoles.includes(profile.role)) {
      // Past the gate, as above: the wrong account on the owner's own device.
      if (hideIfUnauthorized && onAdminHost) {
        return signOutOfConsole(pathname, profile ? "not_admin" : null);
      }
      if (hideIfUnauthorized) {
        const url = request.nextUrl.clone();
        url.pathname = "/not-found";
        return withAuthCookies(NextResponse.rewrite(url, { status: 404 }));
      }

      // A signed-in user without the right role shouldn't silently land on a
      // dashboard that isn't theirs. Send seller-area visitors to vendor
      // registration (become a vendor) rather than the generic homepage, so
      // the path to *their own* seller account is obvious.
      if (roleRoute.startsWith("/seller")) {
        return withAuthCookies(NextResponse.redirect(new URL("/vendor/register", request.url)));
      }

      return withAuthCookies(NextResponse.redirect(new URL("/", request.url)));
    }

    // Door C, the phone. A console page needs the session upgraded to `aal2` by
    // a code from Google Authenticator — signed in is not enough, which is the
    // point of a second factor: a phished Google account or password stops
    // here. The one console page reachable before the code is the step itself,
    // which sets the app up on the first visit and asks for a code after that.
    // getUser() above accepted this session's token, so its `aal` claim is
    // trustworthy (see tokenClaims). /api/admin/* repeats this check for itself
    // in requireAdmin(), because /api is reachable on every host.
    //
    // Before the phone, the clock: a session signed in more than 12 hours ago, or
    // unused for an hour, is signed out here and asks for the form and the code
    // again (consoleSessionVerdict, src/lib/mfa.ts) — the verify page included,
    // so a stale sign-in cannot be topped up with a code alone.
    if (hideIfUnauthorized && profile.role === "admin") {
      const secret = process.env.ADMIN_GATE_SECRET;
      const claims = await sessionClaims(supabase);
      const verdict = await consoleSessionVerdict(claims, request.cookies.get(ADMIN_SEEN_COOKIE)?.value, secret);
      if (!verdict.fresh) {
        if (onAdminHost) return signOutOfConsole(pathname, "expired");
        // Unreachable today (the hand-off above takes /admin off every other
        // host), and kept closed if that ever changes.
        const url = request.nextUrl.clone();
        url.pathname = "/not-found";
        return withAuthCookies(NextResponse.rewrite(url, { status: 404 }));
      }

      // This request counts as use. Set on whichever response leaves below.
      const seen = await seenCookieValue(claims.sessionId, secret);
      const markUsed = (response: NextResponse) => {
        if (seen) response.cookies.set(ADMIN_SEEN_COOKIE, seen, ADMIN_SEEN_COOKIE_OPTIONS);
        return response;
      };

      const verified = claims.aal === "aal2";
      const onVerifyPage = effectivePathname === ADMIN_VERIFY_PATH;
      if (!verified && !onVerifyPage) {
        const url = request.nextUrl.clone();
        url.pathname = ADMIN_VERIFY_PATH;
        url.search = "";
        url.searchParams.set("redirect", pathname + request.nextUrl.search);
        return markUsed(withAuthCookies(NextResponse.redirect(url)));
      }
      if (verified && onVerifyPage) {
        const target = safeAdminRedirect(request.nextUrl.searchParams.get("redirect"));
        return markUsed(withAuthCookies(NextResponse.redirect(new URL(target, request.url))));
      }
      // Nothing after this block talks to Auth, so `supabaseResponse` — the
      // response every console page leaves through — is final here.
      markUsed(supabaseResponse);
    }
  }

  // On the vendor host, signing in means vendor sign-in. The login page already
  // has a vendor lane (it reads ?mode=vendor) but only knows to use it when the
  // URL says so — a vendor who types the address directly would otherwise get
  // the customer sign-in.
  //
  // This has to be a REDIRECT, not a rewrite. The login page is a Client
  // Component that reads the lane through useSearchParams(), which reflects the
  // *browser* URL. A rewrite injects the param into the server render only, so
  // the client hydrates against the bare /login and falls straight back to the
  // customer lane — the vendor copy briefly served by the server is thrown
  // away. A redirect puts `mode=vendor` in the address bar, where both the
  // server and the client read it. Only the query changes (the path stays
  // /login), so this adds no ambiguity for the chrome component the way a
  // clean-URL rewrite would.
  //
  // Deliberately after the guest-only check: an already signed-in visitor is
  // redirected away above and should not see a login page at all.
  //
  // There is no courier equivalent of this block, and that is the design rather
  // than an omission. Couriers have no split identity — their courier account is
  // their customer account, with `profiles.role` flipped to `courier` when an
  // admin approves the application — so the hub's `/login` is the ordinary
  // customer lane, already correct as-is.
  if (
    onVendorHost &&
    effectivePathname === "/login" &&
    request.nextUrl.searchParams.get("mode") !== "vendor"
  ) {
    const url = request.nextUrl.clone();
    url.searchParams.set("mode", "vendor");
    return withAuthCookies(NextResponse.redirect(url));
  }

  // Rewrite (not redirect) so the host's clean URL stays in the address bar while
  // the route underneath does the rendering.
  if (rewriteTo) {
    const url = request.nextUrl.clone();
    url.pathname = rewriteTo;
    return withAuthCookies(NextResponse.rewrite(url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logo.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
