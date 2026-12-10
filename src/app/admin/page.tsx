import Link from "next/link";
import { isFoodstuffOnly } from "@/lib/storefront-mode";

// /admin is a chooser: every screen one click from the door, and a home for the
// admin section to grow into. A Server Component with no data fetching on
// purpose: each screen fetches its own rows client-side, so this page cannot be
// stale and cannot fail.

const STORE = [
  {
    href: "/admin/orders",
    icon: "inventory_2",
    title: "Orders & packing slips",
    description:
      "Paid orders waiting to be packed, with each package, its size and the gift note. Print a packing slip and move orders through to delivered.",
  },
  {
    href: "/admin/packages",
    icon: "redeem",
    title: "Packages",
    description:
      "Add, edit and hide packages. Set the sizes and naira prices, the photo, and the item list for each size.",
  },
  {
    href: "/admin/items",
    icon: "sell",
    title: "Items & prices",
    description:
      "Price each item per unit so customers can change what's in a package — and switch customising on or off.",
  },
  {
    href: "/admin/assistant",
    icon: "auto_awesome",
    title: "Shopping assistant",
    description:
      "Turn “Help me choose” on or off, and see how many shoppers it helped, how many bought, and what they asked for that we don't stock.",
  },
  {
    href: "/admin/categories",
    icon: "toggle_on",
    title: "Categories",
    description:
      "Switch each marketplace category on or off. Only Foodstuff is on at launch; every change is written to the audit log.",
  },
  {
    href: "/admin/couriers",
    icon: "local_shipping",
    title: "Courier applications",
    description:
      "People applying to run deliveries. Approving flips their account to the courier role and they can take jobs immediately.",
  },
];

const MARKETPLACE = [
  {
    href: "/admin/foodstuff",
    icon: "shopping_basket",
    title: "Market runs (legacy)",
    description: "The earlier market-shopping orders, paper receipt checks and price variance audits.",
  },
  {
    href: "/admin/vendors",
    icon: "workspace_premium",
    title: "Elite applications",
    description:
      "Shops asking for homepage placement. Approving sets the Elite Partner flag on the shop — it is never sold.",
  },
  {
    href: "/admin/outreach",
    icon: "mail",
    title: "Image outreach",
    description: "Email vendors whose shops are missing images, so they can finish and go live.",
  },
];

export default function AdminIndexPage() {
  const foodstuffOnly = isFoodstuffOnly();
  const queues = foodstuffOnly ? STORE : [...STORE, ...MARKETPLACE];

  return (
    <div className="min-h-screen bg-[#f9fafb] dark:bg-gray-900 pb-16">
      <div className="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="max-w-5xl mx-auto px-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-3xl text-forest dark:text-white">Admin</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                {foodstuffOnly
                  ? "Foodstuff-only mode — Green Pack Delight is the only seller."
                  : "Marketplace mode — vendors and every category are open."}
              </p>
            </div>
            <Link href="/admin/support" className="text-sm text-forest dark:text-gold hover:underline">
              Support Console →
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 grid gap-3 sm:grid-cols-2">
        {queues.map((queue) => (
          <Link
            key={queue.href}
            href={queue.href}
            className="flex flex-col gap-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 hover:border-forest/40 dark:hover:border-gold/50 transition-colors"
          >
            <span className="w-10 h-10 rounded-full bg-forest/[0.07] dark:bg-gold/10 flex items-center justify-center">
              <span className="material-symbols-outlined text-forest dark:text-gold text-[22px]">{queue.icon}</span>
            </span>
            <span className="text-base font-semibold text-gray-900 dark:text-white">{queue.title}</span>
            <span className="text-sm text-gray-500 dark:text-gray-400">{queue.description}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
