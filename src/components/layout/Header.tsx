"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import MobileNav from "./MobileNav";
import SearchDialog from "./SearchDialog";
import { BrandLockup } from "@/components/brand/BrandLogo";
import { useCart } from "@/hooks/useCart";
import { useAuth } from "@/hooks/useAuth";
import { useStorefrontMode } from "@/components/providers/StorefrontModeProvider";
import { courierUrl, vendorUrl } from "@/lib/hosts";
import { displayNameOf, isActivePath, navItems } from "./nav";
import { IconBag, IconMenu, IconSearch, IconUser } from "@/components/packages/icons";

export default function Header() {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { itemCount, hydrated } = useCart();
  const { user, profile, signOut } = useAuth();
  const { foodstuffOnly } = useStorefrontMode();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const items = navItems(foodstuffOnly);
  const name = displayNameOf(profile, user);
  const firstName = name.split(/[\s@]/)[0];

  // "/" opens search from anywhere that isn't a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close the account menu on outside click / Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const handleLogout = async () => {
    const { error } = await signOut();
    setMenuOpen(false);
    if (error) console.error("Logout failed:", error);
    // Land on /login so re-entry needs explicit credentials — logging out must
    // never silently re-authenticate.
    router.replace("/login");
    router.refresh();
  };

  const count = hydrated ? itemCount : 0;

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-forest/[0.07] bg-ivory/85 backdrop-blur-xl dark:border-white/[0.06] dark:bg-forest-950/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:h-20 md:px-6">
          <Link href="/" aria-label="Green Pack Delight — home" className="shrink-0 rounded-full">
            <span className="hidden sm:inline-flex">
              <BrandLockup />
            </span>
            <span className="inline-flex sm:hidden">
              <BrandLockup compact />
            </span>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {items.map((item) => {
              const active = !item.external && isActivePath(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  target={item.external ? "_blank" : undefined}
                  rel={item.external ? "noopener noreferrer" : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`relative px-3.5 py-2 text-sm font-medium transition-colors lg:px-4 ${
                    active
                      ? "text-forest dark:text-ivory"
                      : "text-ink-muted hover:text-forest dark:text-ivory/65 dark:hover:text-ivory"
                  }`}
                >
                  {item.label}
                  {item.external && <span aria-hidden> ↗</span>}
                  {active && (
                    <span
                      aria-hidden
                      className="absolute inset-x-3.5 -bottom-[1px] h-px bg-gold lg:inset-x-4"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search packages"
              title="Search ( / )"
              className="grid h-11 w-11 place-items-center rounded-full text-forest transition-colors hover:bg-forest/[0.06] dark:text-ivory dark:hover:bg-white/[0.06]"
            >
              <IconSearch className="h-[21px] w-[21px]" />
            </button>

            <Link
              href="/cart"
              aria-label={count > 0 ? `Cart, ${count} ${count === 1 ? "item" : "items"}` : "Cart"}
              className="relative inline-flex h-11 items-center gap-2 rounded-full px-3 text-forest transition-colors hover:bg-forest/[0.06] dark:text-ivory dark:hover:bg-white/[0.06]"
            >
              <IconBag className="h-[21px] w-[21px]" />
              <span className="hidden text-sm font-medium lg:inline">Cart</span>
              {count > 0 && (
                <span
                  key={count}
                  className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-forest px-1 text-[10px] font-bold tabular-nums text-ivory ring-2 ring-ivory animate-rise dark:bg-ivory dark:text-forest-950 dark:ring-forest-950 lg:static lg:ring-0"
                >
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </Link>

            {/* Account (desktop) */}
            <div className="relative hidden md:block" ref={menuRef}>
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className="inline-flex h-11 items-center gap-2 rounded-full pl-1.5 pr-3.5 text-sm font-medium text-forest transition-colors hover:bg-forest/[0.06] dark:text-ivory dark:hover:bg-white/[0.06]"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-forest font-display text-sm text-ivory ring-1 ring-gold/50 dark:bg-ivory dark:text-forest-950">
                      {firstName.charAt(0).toUpperCase()}
                    </span>
                    <span className="max-w-[8rem] truncate">{firstName}</span>
                  </button>
                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl bg-ivory-50 py-2 shadow-lift ring-1 ring-forest/10 animate-fade dark:bg-forest-900 dark:ring-white/10"
                    >
                      <p className="truncate px-4 pb-2 pt-1 text-xs text-ink-muted dark:text-ivory/60">
                        Signed in as <span className="font-medium text-forest dark:text-ivory">{name}</span>
                      </p>
                      <div className="mx-4 mb-1 h-px bg-forest/10 dark:bg-white/10" />
                      {[
                        { href: "/profile", label: "My orders & account" },
                        { href: "/wishlist", label: "Saved packages" },
                        { href: "/help", label: "Help centre" },
                      ].map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="block px-4 py-2.5 text-sm text-ink-soft hover:bg-forest/[0.05] dark:text-ivory/85 dark:hover:bg-white/[0.05]"
                        >
                          {link.label}
                        </Link>
                      ))}
                      {(profile?.role === "courier" || profile?.role === "admin") && (
                        <a
                          href={courierUrl("/dashboard")}
                          target="_blank"
                          rel="noopener noreferrer"
                          role="menuitem"
                          className="block px-4 py-2.5 text-sm text-ink-soft hover:bg-forest/[0.05] dark:text-ivory/85 dark:hover:bg-white/[0.05]"
                        >
                          Courier hub ↗
                        </a>
                      )}
                      {!foodstuffOnly && profile?.role === "vendor" && (
                        <a
                          href={vendorUrl("/dashboard")}
                          target="_blank"
                          rel="noopener noreferrer"
                          role="menuitem"
                          className="block px-4 py-2.5 text-sm text-ink-soft hover:bg-forest/[0.05] dark:text-ivory/85 dark:hover:bg-white/[0.05]"
                        >
                          Seller dashboard ↗
                        </a>
                      )}
                      <div className="mx-4 my-1 h-px bg-forest/10 dark:bg-white/10" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="block w-full px-4 py-2.5 text-left text-sm text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
                      >
                        Sign out
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-forest transition-colors hover:bg-forest/[0.06] dark:text-ivory dark:hover:bg-white/[0.06]"
                >
                  <IconUser className="h-[21px] w-[21px]" />
                  Account
                </Link>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              aria-expanded={mobileOpen}
              className="grid h-11 w-11 place-items-center rounded-full text-forest transition-colors hover:bg-forest/[0.06] dark:text-ivory dark:hover:bg-white/[0.06] md:hidden"
            >
              <IconMenu className="h-6 w-6" />
            </button>
          </div>
        </div>
      </header>

      <MobileNav
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        items={items}
        onLogout={handleLogout}
        onSearch={() => {
          setMobileOpen(false);
          setSearchOpen(true);
        }}
      />
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
