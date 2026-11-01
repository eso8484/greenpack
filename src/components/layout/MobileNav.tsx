"use client";

import Link from "next/link";
import SearchBar from "./SearchBar";
import { categoriesInGroup, categoryGroups } from "@/lib/data/categories";
import { useAuth } from "@/hooks/useAuth";
import { courierUrl, vendorUrl } from "@/lib/hosts";
import { useRouter } from "next/navigation";

interface MobileNavProps {
  open: boolean;
  onClose: () => void;
}

export default function MobileNav({ open, onClose }: MobileNavProps) {
  const router = useRouter();
  const { user, profile, signOut } = useAuth();
  const displayName =
    profile?.full_name ||
    (typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null) ||
    user?.email ||
    "User";
  const roleLabel = profile?.role || "customer";

  const handleLogout = async () => {
    const { error } = await signOut();
    if (error) {
      console.error("Logout failed:", error);
    }
    onClose();
    // Force /login so a signed-out user cannot stay on an authenticated page.
    router.replace("/login");
    router.refresh();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="absolute top-0 left-0 w-80 max-w-[85vw] h-full bg-white dark:bg-gray-900 shadow-xl overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <span className="text-lg font-bold text-gray-900 dark:text-white">
            Green<span className="text-green-500">Pack</span>
          </span>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 cursor-pointer"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Auth Section */}
        {user ? (
          <div className="p-4 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-full bg-green-500 flex items-center justify-center text-white font-bold text-lg">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">
                  {displayName}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">
                  {roleLabel}
                </p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full py-2.5 text-sm font-bold rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
            >
              Logout
            </button>
          </div>
        ) : (
          <div className="p-4 flex gap-3 border-b border-gray-100 dark:border-gray-800">
            <Link
              href="/login"
              onClick={onClose}
              className="flex-1 text-center py-2.5 text-sm font-bold rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              Login
            </Link>
            <Link
              href="/signup"
              onClick={onClose}
              className="flex-1 text-center py-2.5 text-sm font-bold rounded-lg bg-green-500 text-white shadow-sm hover:bg-green-600 transition-colors"
            >
              Sign Up
            </Link>
          </div>
        )}

        {/* Search */}
        <div className="p-4">
          <SearchBar />
        </div>

        {/* Nav Links */}
        <nav className="px-4 pb-4 space-y-1">
          <Link
            href="/"
            onClick={onClose}
            className="block px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors"
          >
            Home
          </Link>
          <Link
            href="/browse"
            onClick={onClose}
            className="block px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors"
          >
            Browse All
          </Link>
          <Link
            href="/foodstuff"
            onClick={onClose}
            className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-green-700 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 rounded-lg transition-colors"
          >
            <span>🥬</span>
            Fresh Foodstuff & Market
          </Link>
          <Link
            href="/help"
            onClick={onClose}
            className="block px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors"
          >
            Help Center
          </Link>
          <Link
            href="/wishlist"
            onClick={onClose}
            className="block px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors"
          >
            Wishlist
          </Link>
          <Link
            href="/cart"
            onClick={onClose}
            className="block px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors"
          >
            Cart
          </Link>
          <Link
            href="/profile"
            onClick={onClose}
            className="block px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors"
          >
            My Profile
          </Link>
        </nav>

        {/* Become a Vendor / Courier CTAs */}
        <div className="px-4 pb-4 space-y-2">
          <Link
            href={vendorUrl("/sell")}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="flex items-center gap-3 px-4 py-3 bg-green-50 dark:bg-green-900/20 border border-green-500/20 text-green-700 dark:text-green-400 rounded-xl font-semibold text-sm hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">
              storefront
            </span>
            Become a Vendor ↗
          </Link>
          <Link
            href={courierUrl("/")}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="flex items-center gap-3 px-4 py-3 bg-green-50 dark:bg-green-900/20 border border-green-500/20 text-green-700 dark:text-green-400 rounded-xl font-semibold text-sm hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">
              local_shipping
            </span>
            Become a Courier ↗
          </Link>
        </div>

        {/* Categories — grouped, and collapsed by default.

            The flat list ran to 45 rows here, which buried everything below it
            in the drawer. Nine native `<details>` keep it short, and the group
            header is itself a link to `/browse?group=<slug>` so the group is
            reachable without expanding. No state: the browser owns open/closed,
            and the links inside still close the drawer on tap. */}
        <div className="px-4 pb-6">
          <h3 className="px-3 text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
            Categories
          </h3>
          <div className="space-y-0.5">
            {categoryGroups.map((group) => (
              <details key={group.id} className="group">
                <summary className="flex items-center gap-3 px-3 py-2 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="text-lg">{group.icon}</span>
                  <span className="flex-1 leading-tight">{group.name}</span>
                  <span className="material-symbols-outlined text-[18px] text-gray-400 transition-transform group-open:rotate-180">
                    expand_more
                  </span>
                </summary>

                <div className="mt-0.5 ml-4 space-y-0.5 border-l border-gray-100 dark:border-gray-700/60 pl-2">
                  <Link
                    href={`/browse?group=${group.slug}`}
                    onClick={onClose}
                    className="flex items-center gap-3 px-3 py-2 text-xs text-gray-500 dark:text-gray-400 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors"
                  >
                    <span className="text-base">↳</span>
                    <span>All in this group</span>
                  </Link>
                  {categoriesInGroup(group.id).map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/browse?category=${cat.slug}`}
                      onClick={onClose}
                      className="flex items-center gap-3 px-3 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:hover:text-green-400 rounded-lg transition-colors"
                    >
                      <span className="text-lg">{cat.icon}</span>
                      <span className="line-clamp-1">{cat.name}</span>
                    </Link>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
