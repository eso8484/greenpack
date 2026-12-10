import { courierUrl, vendorUrl } from "@/lib/hosts";

export interface NavItem {
  href: string;
  label: string;
  external?: boolean;
}

/**
 * The main menu (build prompt §13.3): Home, Packages, Help — then Cart and
 * Account as the header's two actions. No Browse, no category links, and no
 * "Become a vendor": Green Pack Delight is the only seller.
 *
 * With FOODSTUFF_ONLY off the marketplace links return exactly as they were.
 */
export function navItems(foodstuffOnly: boolean): NavItem[] {
  const items: NavItem[] = [
    { href: "/", label: "Home" },
    { href: "/packages", label: "Packages" },
  ];
  if (!foodstuffOnly) {
    items.push(
      { href: "/browse", label: "Browse" },
      { href: vendorUrl("/sell"), label: "Become a Vendor", external: true },
      { href: courierUrl("/"), label: "Become a Courier", external: true }
    );
  }
  items.push({ href: "/help", label: "Help" });
  return items;
}

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function displayNameOf(
  profile: { full_name?: string | null } | null,
  user: { email?: string | null; user_metadata?: Record<string, unknown> } | null
): string {
  const meta = user?.user_metadata?.full_name;
  return profile?.full_name || (typeof meta === "string" ? meta : null) || user?.email || "Account";
}
