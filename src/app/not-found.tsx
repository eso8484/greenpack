import Link from "next/link";
import { headers } from "next/headers";
import { btnPrimary, btnSecondary, eyebrow } from "@/components/packages/styles";
import { isAdminHost, siteUrl } from "@/lib/hosts";

export default async function NotFound() {
  // On the admin console's host, /packages and / are not pages: the host sends
  // them straight back to this 404, so relative links here looked like buttons
  // that did nothing. Point them at the storefront itself.
  const onAdminHost = isAdminHost((await headers()).get("host"));
  const packagesHref = onAdminHost ? siteUrl("/packages") : "/packages";
  const homeHref = onAdminHost ? siteUrl("/") : "/";

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-20 text-center">
      <p className={eyebrow}>Page not found</p>
      <h1 className="mt-4 font-display text-4xl text-forest dark:text-ivory md:text-5xl">
        This page isn&apos;t in the box
      </h1>
      <p className="mt-4 max-w-md leading-relaxed text-ink-muted dark:text-ivory/70">
        It may have moved, or it may no longer be available. Our packages are just a tap away.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href={packagesHref} className={btnPrimary}>
          See our packages
        </Link>
        <Link href={homeHref} className={btnSecondary}>
          Back to home
        </Link>
      </div>
    </div>
  );
}
