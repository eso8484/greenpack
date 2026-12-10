import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import AppChrome from "@/components/layout/AppChrome";
import { CartProvider } from "@/context/CartContext";
import { AuthProvider } from "@/context/AuthContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import Toaster from "@/components/ui/Toaster";
import InactivityWatch from "@/components/auth/InactivityWatch";
import { isAdminHost, isCourierHost, isVendorHost, SITE_ORIGIN } from "@/lib/hosts";
import { isFoodstuffOnly } from "@/lib/storefront-mode";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// Headings (build prompt §4). Self-hosted by next/font at build time, so no
// request to Google at runtime and nothing for the CSP to allow.
const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  style: ["normal", "italic"],
});

const FOODSTUFF_TITLE = "Green Pack Delight: Fresh Foodstuff Packages";
const FOODSTUFF_DESCRIPTION =
  "Monthly foodstuff packages for students, families and large households, plus gift boxes for every occasion — checked, carefully packed and delivered across Abuja by Green Pack Delight.";

/**
 * Title and description follow the storefront mode (build prompt §13.3): in
 * Foodstuff-only mode the site is "Green Pack Delight: Fresh Foodstuff
 * Packages"; with the marketplace back on, the old marketplace copy returns.
 */
export async function generateMetadata(): Promise<Metadata> {
  const base: Metadata = {
    metadataBase: new URL(SITE_ORIGIN),
    applicationName: "Green Pack Delight",
  };
  if (!isFoodstuffOnly()) {
    return {
      ...base,
      title: "GreenPack - Discover Local Shops & Services",
      description:
        "Connect with local shops and service providers near you. Browse, discover, and reach out to trusted businesses.",
    };
  }
  return {
    ...base,
    title: { default: FOODSTUFF_TITLE, template: "%s · Green Pack Delight" },
    description: FOODSTUFF_DESCRIPTION,
    openGraph: {
      type: "website",
      siteName: "Green Pack Delight",
      title: FOODSTUFF_TITLE,
      description: FOODSTUFF_DESCRIPTION,
      locale: "en_NG",
      images: [{ url: "/logo.png", width: 1024, height: 1024, alt: "Green Pack Delight" }],
    },
    twitter: { card: "summary", title: FOODSTUFF_TITLE, description: FOODSTUFF_DESCRIPTION },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF6EC" },
    { media: "(prefers-color-scheme: dark)", color: "#061C15" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Which host are we rendering for? The vendor centre, the courier hub, the
  // admin console, and the storefront are the same deployment, and the storefront
  // Header must not appear on any of the three subdomains — but a client-side
  // hostname check would flash it before hydration, so the host is resolved here
  // on the server and handed to AppChrome as a prop.
  //
  // This costs nothing: the app is already fully dynamic (db.ts reaches
  // supabase/server.ts, which awaits cookies()), so reading headers() adds no
  // rendering-mode change.
  const host = (await headers()).get("host");
  const onVendorHost = isVendorHost(host);
  const onCourierHost = isCourierHost(host);
  const onAdminHost = isAdminHost(host);
  // The storefront mode, read once on the server and handed down — the env var
  // is server-only, so client components learn it from AppChrome's provider.
  const foodstuffOnly = isFoodstuffOnly();

  // The 4 MB Material Symbols font is deliberately NOT preloaded any more. The
  // storefront's critical path draws its icons as inline SVG, so the font now
  // loads only on the pages that still use it (admin, courier, account forms).
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${playfair.variable} font-sans antialiased`}>
        <ThemeProvider>
          <AuthProvider>
            <WishlistProvider>
              <CartProvider>
                <AppChrome
                  onVendorHost={onVendorHost}
                  onCourierHost={onCourierHost}
                  onAdminHost={onAdminHost}
                  foodstuffOnly={foodstuffOnly}
                >
                  {children}
                </AppChrome>
                <Toaster />
                <InactivityWatch />
              </CartProvider>
            </WishlistProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
