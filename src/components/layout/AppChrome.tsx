"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { StorefrontModeProvider } from "@/components/providers/StorefrontModeProvider";

// The support widget is ~1,250 lines plus framer-motion, on every storefront
// page. Loading it after the page is interactive keeps it off the critical path
// (build prompt §9: under three seconds on a typical mobile connection); the
// launcher simply appears a beat later.
const SupportWidget = dynamic(() => import("@/components/support/SupportWidget"), {
  ssr: false,
});

// Which routes wear the storefront Header/Footer.
//
// The primary gate is the host, not the path: everything on the vendor host, the
// courier hub, and the admin console renders bare (see the `onVendorHost` /
// `onCourierHost` / `onAdminHost` props below), which is what makes each feel like
// its own product. The path lists underneath are for the *customer* host, where
// the /seller/*, /courier/*, and /admin/* routes still resolve directly and must
// not be wrapped in storefront chrome there either.
//
// Paths that render their own chrome and must not inherit the storefront
// Header/Footer on the *customer* host.
const STANDALONE_PREFIXES = ["/seller", "/courier", "/admin"];

// `/seller/*`, `/courier/*`, and `/admin/*` still resolve directly on the customer
// host (every internal link depends on that), so the prefix list above covers all
// three. `/admin` is listed as the whole console rather than its one originally
// chrome-less page: the console now carries a shell of its own on all five pages,
// so the invariant is "the admin console never wears storefront chrome" regardless
// of host. On the customer host `/admin*` never reaches a render anyway — the
// middleware hands it to the admin host — so this is the belt to the host gate's
// braces, and it costs nothing.
//
// `/vendor/register` is the one exact path here. It is not rewritten and renders
// at its own path, so it can be reached on either host — including by someone
// typing it on the customer site. It is a full-screen form with its own logo and
// background, and the storefront Header sitting above it is actively misleading:
// on the vendor host it advertised "Become a Vendor" and "Sign Up" to someone
// already registering. It brings its own branding, so suppressing chrome here is
// safe on the main site too.
//
// `/courier/register` needs no entry for the same reason it needs none on the
// vendor host — it is under the `/courier` prefix above. It is likewise a
// full-screen form with its own logo, and the courier layout renders it bare.
//
// The clean host URLs (/dashboard, /shop, …) are deliberately NOT listed. They
// only exist through a host's rewrite, and everything on those hosts renders bare
// via the props below — so listing them would be dead configuration that looks
// load-bearing. They fail together with host detection too: if the host is ever
// misread, middleware stops rewriting /dashboard as well, and the path never
// renders at all.
const STANDALONE_EXACT = ["/vendor/register"];

export default function AppChrome({
  children,
  onVendorHost = false,
  onCourierHost = false,
  onAdminHost = false,
  foodstuffOnly = true,
}: {
  children: React.ReactNode;
  /**
   * Resolved on the server in src/app/layout.tsx from the request's `host`.
   * Default to false so the component still behaves if rendered without them.
   */
  onVendorHost?: boolean;
  onCourierHost?: boolean;
  onAdminHost?: boolean;
  /** FOODSTUFF_ONLY, read on the server (src/lib/storefront-mode.ts). */
  foodstuffOnly?: boolean;
}) {
  const pathname = usePathname() || "";
  const isStandalone =
    // Each subdomain is a different product, not a corner of the storefront.
    // Nothing on them should wear the customer Header — which advertised "Become
    // a Vendor" and "Become a Courier" to people who were already vendors and
    // couriers — and they render their own navigation instead (the seller
    // sidebar, the courier shell, the admin shell).
    onVendorHost ||
    onCourierHost ||
    onAdminHost ||
    STANDALONE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    STANDALONE_EXACT.includes(pathname);

  if (isStandalone) {
    return <StorefrontModeProvider foodstuffOnly={foodstuffOnly}>{children}</StorefrontModeProvider>;
  }

  return (
    <StorefrontModeProvider foodstuffOnly={foodstuffOnly}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-forest focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-ivory"
      >
        Skip to content
      </a>
      <Header />
      <main id="main" className="min-h-screen bg-ivory dark:bg-forest-950">
        {children}
      </main>
      <Footer />
      {/* Global floating support launcher — hides itself on dashboard routes. */}
      <SupportWidget />
    </StorefrontModeProvider>
  );
}
