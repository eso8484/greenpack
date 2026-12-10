"use client";

import Link from "next/link";
import { courierUrl, vendorUrl } from "@/lib/hosts";
import { SUPPORT_EMAIL, WHATSAPP_DISPLAY, whatsappUrl } from "@/lib/constants";
import { BrandLockup } from "@/components/brand/BrandLogo";
import { useStorefrontMode } from "@/components/providers/StorefrontModeProvider";
import ThemeSwitch from "./ThemeSwitch";

interface FooterLink {
  href: string;
  label: string;
  external?: boolean;
}

/**
 * The footer keeps its old structure (brand, link columns, bottom bar) in the
 * new palette. Every "Sell on GreenPack" / vendor link is gone while
 * FOODSTUFF_ONLY is on (build prompt §13.5) and returns when it is off. The
 * courier link stays: the courier portal is unchanged.
 */
export default function Footer() {
  const { foodstuffOnly } = useStorefrontMode();

  const columns: { title: string; links: FooterLink[] }[] = [
    {
      title: "Packages",
      links: [
        { href: "/packages/student", label: "Student" },
        { href: "/packages/family", label: "Family" },
        { href: "/packages/large-family", label: "Large Family" },
        { href: "/packages#occasions", label: "Gifts for occasions" },
      ],
    },
    {
      title: "Help",
      links: [
        { href: "/help", label: "Help centre" },
        { href: "/help?chat=1", label: "Contact support" },
        { href: "/profile", label: "Track my order" },
        { href: whatsappUrl("Hi Green Pack Delight, I have a question about a package."), label: "WhatsApp us", external: true },
      ],
    },
    {
      title: "Company",
      links: [
        ...(foodstuffOnly
          ? []
          : [
              { href: "/browse", label: "Browse shops" },
              { href: vendorUrl("/sell"), label: "Sell on GreenPack", external: true },
            ]),
        { href: courierUrl("/"), label: "Deliver with us", external: true },
        { href: "/terms", label: "Terms of service" },
        { href: "/privacy", label: "Privacy policy" },
      ],
    },
  ];

  return (
    <footer className="relative bg-forest text-ivory">
      <div aria-hidden className="h-px bg-gradient-to-r from-transparent via-gold to-transparent" />
      <div className="mx-auto max-w-6xl px-4 pb-10 pt-14 md:px-6 md:pt-20">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" aria-label="Green Pack Delight — home" className="inline-block">
              <BrandLockup tone="plain" inverted />
            </Link>
            <p className="mt-6 max-w-xs text-sm leading-relaxed text-ivory/70">
              Pure food, simply packed. Monthly foodstuff packages and gift boxes, packed by our own
              team and delivered across Abuja.
            </p>
            <div className="mt-6 flex gap-3">
              <a
                href="https://x.com/greenpackdeligh?s=21"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Green Pack Delight on X"
                className="grid h-11 w-11 place-items-center rounded-full ring-1 ring-ivory/20 transition-colors hover:bg-ivory/10 hover:ring-gold/60"
              >
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden>
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                href="https://www.instagram.com/greenpackdelight_laundry?igsh=MTI4dDd1aXpsb3UxOA%3D%3D&utm_source=qr"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Green Pack Delight on Instagram"
                className="grid h-11 w-11 place-items-center rounded-full ring-1 ring-ivory/20 transition-colors hover:bg-ivory/10 hover:ring-gold/60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                  <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
                  <circle cx="12" cy="12" r="3.8" />
                  <circle cx="17.3" cy="6.7" r="0.9" fill="currentColor" stroke="none" />
                </svg>
              </a>
            </div>
          </div>

          {columns.map((column) => (
            <div key={column.title}>
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">{column.title}</h2>
              <ul className="mt-5 space-y-1">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      target={link.external ? "_blank" : undefined}
                      rel={link.external ? "noopener noreferrer" : undefined}
                      className="inline-flex min-h-[36px] items-center text-sm text-ivory/75 transition-colors hover:text-ivory"
                    >
                      {link.label}
                      {link.external && <span aria-hidden className="ml-1 text-ivory/40">↗</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col gap-5 border-t border-ivory/10 pt-8 text-xs text-ivory/55 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <p>© {new Date().getFullYear()} Green Pack Delight. All rights reserved.</p>
            <p>
              Abuja, Nigeria · Prices in naira (₦) ·{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="underline-offset-4 hover:text-ivory hover:underline">
                {SUPPORT_EMAIL}
              </a>{" "}
              · {WHATSAPP_DISPLAY}
            </p>
          </div>
          <ThemeSwitch tone="dark" />
        </div>
      </div>
    </footer>
  );
}
