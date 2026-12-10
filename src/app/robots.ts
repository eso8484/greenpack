import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/hosts";

/**
 * robots.txt — generated, replacing the old static `Allow: /`.
 *
 * The closed marketplace paths (/browse, /shop, /sell, …) are deliberately NOT
 * disallowed: a crawler has to be able to fetch them to see their permanent
 * redirect to /packages and their `X-Robots-Tag: noindex`, which is how they
 * leave the index (build prompt §13.3). Disallowing them would freeze the stale
 * entries in place instead. Only private and transactional paths are excluded.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/cart",
          "/checkout",
          "/profile",
          "/wishlist",
          "/search",
          "/login",
          "/signup",
          "/register",
          "/reset-password",
          "/foodstuff/order/",
        ],
      },
    ],
    sitemap: siteUrl("/sitemap.xml"),
  };
}
