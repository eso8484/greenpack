"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/hooks/useCart";
import { BrandLockup } from "@/components/brand/BrandLogo";
import ThemeSwitch from "./ThemeSwitch";
import { displayNameOf, isActivePath, type NavItem } from "./nav";
import { IconArrowRight, IconClose, IconSearch } from "@/components/packages/icons";
import { btnPrimary, btnSecondary } from "@/components/packages/styles";

interface MobileNavProps {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
  onLogout: () => void;
  onSearch: () => void;
}

/**
 * The phone menu — the same Home, Packages, Help, Cart and Account as the
 * desktop header, in a sheet. No category tree any more: in Foodstuff-only mode
 * there is nothing to browse but packages.
 */
export default function MobileNav({ open, onClose, items, onLogout, onSearch }: MobileNavProps) {
  const pathname = usePathname() || "/";
  const { user, profile } = useAuth();
  const { itemCount, hydrated } = useCart();
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const count = hydrated ? itemCount : 0;
  const links: NavItem[] = [
    ...items,
    { href: "/cart", label: count > 0 ? `Cart (${count})` : "Cart" },
    { href: user ? "/profile" : "/login", label: user ? "My orders & account" : "Sign in" },
  ];
  if (user) links.push({ href: "/wishlist", label: "Saved packages" });

  return (
    <div className="fixed inset-0 z-[70] md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <button
        type="button"
        aria-label="Close menu"
        onClick={onClose}
        className="absolute inset-0 bg-forest-950/50 backdrop-blur-[2px] animate-fade"
      />
      <div className="absolute inset-y-0 right-0 flex w-[min(22rem,88vw)] flex-col bg-ivory shadow-lift animate-fade dark:bg-forest-950">
        <div className="flex h-16 items-center justify-between border-b border-forest/10 px-4 dark:border-white/10">
          <BrandLockup compact />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="grid h-11 w-11 place-items-center rounded-full text-forest hover:bg-forest/[0.06] dark:text-ivory dark:hover:bg-white/[0.06]"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5">
          <button
            type="button"
            onClick={onSearch}
            className="flex h-12 w-full items-center gap-3 rounded-full border border-forest/15 bg-ivory-50 px-4 text-left text-sm text-ink-muted dark:border-white/10 dark:bg-forest-900 dark:text-ivory/60"
          >
            <IconSearch className="h-5 w-5" /> Search packages or items
          </button>

          <nav aria-label="Main" className="mt-5">
            <ul className="divide-y divide-forest/[0.07] dark:divide-white/[0.06]">
              {links.map((item) => {
                const active = !item.external && isActivePath(pathname, item.href);
                return (
                  <li key={`${item.href}-${item.label}`}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      target={item.external ? "_blank" : undefined}
                      rel={item.external ? "noopener noreferrer" : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-[56px] items-center justify-between font-display text-xl ${
                        active ? "text-forest dark:text-ivory" : "text-ink-soft dark:text-ivory/80"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        {active && <span aria-hidden className="h-5 w-px bg-gold" />}
                        {item.label}
                        {item.external && <span aria-hidden className="text-sm">↗</span>}
                      </span>
                      <IconArrowRight className="h-4 w-4 text-ink-muted/60 dark:text-ivory/40" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="space-y-4 border-t border-forest/10 px-4 py-5 pb-[max(env(safe-area-inset-bottom),20px)] dark:border-white/10">
          {user ? (
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-sm text-ink-muted dark:text-ivory/60">
                Signed in as{" "}
                <span className="font-medium text-forest dark:text-ivory">{displayNameOf(profile, user)}</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className={`${btnSecondary} min-h-[40px] shrink-0 px-4`}
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Link href="/login" onClick={onClose} className={btnSecondary}>
                Sign in
              </Link>
              <Link href="/signup" onClick={onClose} className={btnPrimary}>
                Create account
              </Link>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-ink-muted dark:text-ivory/50">
              Appearance
            </span>
            <ThemeSwitch />
          </div>
        </div>
      </div>
    </div>
  );
}
