"use client";

import { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import { useSearchParams } from "next/navigation";
import CategoryCard from "@/components/help/CategoryCard";
import FAQAccordion from "@/components/help/FAQAccordion";
import EmptyState from "@/components/ui/EmptyState";
import Link from "next/link";
import { faqCategories as packageFaqCategories, faqItems as packageFaqItems } from "@/lib/data/faqs";
import { marketplaceFaqCategories, marketplaceFaqItems } from "@/lib/data/faqs-marketplace";
import { SUPPORT_EMAIL, WHATSAPP_DISPLAY, whatsappUrl } from "@/lib/constants";
import { FAQCategory } from "@/types";
import { useStorefrontMode } from "@/components/providers/StorefrontModeProvider";

// Only actions the site can actually do. (This page used to offer "Manage
// returns", which has no feature behind it.)
type QuickAction =
  | { title: string; description: string; href: string }
  | { title: string; description: string; category: string }
  | { title: string; description: string; openChat: true };

const quickActions: QuickAction[] = [
  {
    title: "Track my order",
    description: "See every order, its packages, sizes and status in your account.",
    href: "/profile",
  },
  {
    title: "Delivery & fees",
    description: "Abuja only, priced by distance from our hub — see exactly how it works.",
    category: "delivery",
  },
  {
    title: "Talk to a person",
    description: "Chat, email or WhatsApp — a real person picks it up.",
    openChat: true,
  },
];

const supportChannels = [
  { label: "Live chat", value: "Average wait: 2 minutes", href: undefined, external: false },
  { label: "Email", value: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}`, external: false },
  // `external` because a wa.me link is a different origin: opening it in this
  // tab would navigate away from the Help Center mid-read.
  {
    label: "WhatsApp",
    value: WHATSAPP_DISPLAY,
    href: whatsappUrl("Hi Green Pack Delight, I need help."),
    external: true,
  },
];

export default function HelpCenterPage() {
  const searchParams = useSearchParams();
  // Package FAQs for the food store; the marketplace's own set when it is back.
  const { foodstuffOnly } = useStorefrontMode();
  const faqCategories = foodstuffOnly ? packageFaqCategories : marketplaceFaqCategories;
  const faqItems = foodstuffOnly ? packageFaqItems : marketplaceFaqItems;
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<FAQCategory | null>(
    null
  );
  // Deep-link support: /help?chat=1 opens the global support widget.
  useEffect(() => {
    if (searchParams.get("chat") === "1") {
      window.dispatchEvent(new Event("greenpack:open-support"));
    }
  }, [searchParams]);

  // Filter FAQs based on search query and selected category
  const filteredFAQs = useMemo(() => {
    let filtered = faqItems;

    // Filter by category
    if (selectedCategory) {
      filtered = filtered.filter(
        (faq) => faq.categoryId === selectedCategory.id
      );
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (faq) =>
          faq.question.toLowerCase().includes(query) ||
          faq.answer.toLowerCase().includes(query) ||
          faq.keywords.some((keyword) => keyword.toLowerCase().includes(query))
      );
    }

    return filtered;
  }, [searchQuery, selectedCategory, faqItems]);

  const handleCategoryClick = (category: FAQCategory) => {
    setSelectedCategory(category);
    setSearchQuery("");
  };

  const handleBack = () => {
    setSelectedCategory(null);
    setSearchQuery("");
  };

  return (
    <div className="min-h-screen bg-ivory dark:bg-forest-950">
      {/* Hero Section */}
      <div className="relative overflow-hidden bg-forest text-ivory">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(55% 75% at 85% 15%, rgba(201,162,75,0.16), transparent 60%), radial-gradient(45% 60% at 5% 95%, rgba(85,150,121,0.28), transparent 65%)",
          }}
        />
        <div className="relative max-w-5xl mx-auto px-4 py-12 md:py-16 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
              Green Pack Delight help
            </p>
            <h1 className="mt-4 font-display text-4xl md:text-5xl text-ivory mb-4">
              How can we help?
            </h1>
            <p className="text-ivory/80 mb-8 text-lg max-w-2xl mx-auto">
              Packages, delivery, payment and gifts — answered. Or talk to us directly.
            </p>

            {/* Search Bar */}
            <div className="relative max-w-3xl mx-auto">
              <svg
                className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Try: delivery fee, gift note, what's in the Family package"
                className="w-full pl-12 pr-4 py-4 rounded-full border-0 bg-ivory-50 text-ink placeholder:text-ink-muted/70 focus:outline-none focus:ring-2 focus:ring-gold/60 shadow-lift text-base md:text-lg dark:bg-forest-900 dark:text-ivory"
              />
            </div>
          </motion.div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 py-12">
        {!searchQuery && !selectedCategory && (
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="mb-10"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {quickActions.map((action) => {
                const body = (
                  <>
                    <h3 className="font-display text-xl text-forest dark:text-ivory mb-2">
                      {action.title}
                    </h3>
                    <p className="text-sm text-ink-muted dark:text-ivory/65 leading-relaxed">
                      {action.description}
                    </p>
                  </>
                );
                const cardClass =
                  "block w-full text-left rounded-xl bg-ivory-50 p-5 shadow-soft ring-1 ring-forest/[0.06] transition hover:-translate-y-0.5 hover:shadow-lift dark:bg-forest-900 dark:ring-white/[0.06]";
                if ("href" in action) {
                  return (
                    <Link key={action.title} href={action.href} className={cardClass}>
                      {body}
                    </Link>
                  );
                }
                return (
                  <button
                    key={action.title}
                    type="button"
                    className={cardClass}
                    onClick={() => {
                      if ("openChat" in action) {
                        window.dispatchEvent(new Event("greenpack:open-support"));
                      } else {
                        const category = faqCategories.find((c) => c.id === action.category);
                        if (category) handleCategoryClick(category);
                      }
                    }}
                  >
                    {body}
                  </button>
                );
              })}
            </div>
          </motion.section>
        )}

        {/* Back Button (when category is selected) */}
        {selectedCategory && (
          <motion.button
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            onClick={handleBack}
            className="flex items-center gap-2 text-forest dark:text-ivory hover:underline underline-offset-4 mb-6 font-medium transition-colors"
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
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back to all categories
          </motion.button>
        )}

        {/* Category Selection (when no search and no category selected) */}
        {!searchQuery && !selectedCategory && (
          <div>
            <h2 className="font-display text-3xl text-forest dark:text-ivory mb-6">
              Browse by topic
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {faqCategories.map((category) => (
                <CategoryCard
                  key={category.id}
                  category={category}
                  onClick={() => handleCategoryClick(category)}
                />
              ))}
            </div>
          </div>
        )}

        {/* FAQ Results */}
        {(searchQuery || selectedCategory) && (
          <div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              {selectedCategory
                ? selectedCategory.name
                : `Search results for "${searchQuery}"`}
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              {filteredFAQs.length === 1
                ? "1 article found"
                : `${filteredFAQs.length} articles found`}
            </p>

            {filteredFAQs.length > 0 ? (
              <FAQAccordion items={filteredFAQs} />
            ) : (
              <EmptyState
                title="No results found"
                description="Try adjusting your search or browse our categories above"
                actionLabel="Clear search"
                actionHref="#"
              />
            )}
          </div>
        )}

        {/* Popular Questions (when no search and no category) */}
        {!searchQuery && !selectedCategory && (
          <div className="mt-12">
            <h2 className="font-display text-3xl text-forest dark:text-ivory mb-6">
              Popular questions
            </h2>
            <FAQAccordion items={faqItems.slice(0, 8)} />

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4">
              {supportChannels.map((channel) => (
                <div
                  key={channel.label}
                  className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5"
                >
                  <p className="text-sm uppercase tracking-wide text-green-700 dark:text-green-400 font-semibold">
                    {channel.label}
                  </p>
                  {channel.href ? (
                    <a
                      href={channel.href}
                      target={channel.external ? "_blank" : undefined}
                      rel={channel.external ? "noreferrer" : undefined}
                      className="mt-1 block text-gray-800 dark:text-gray-200 font-medium hover:text-green-600 dark:hover:text-green-400 transition-colors"
                    >
                      {channel.value}
                    </a>
                  ) : (
                    <p className="mt-1 text-gray-800 dark:text-gray-200 font-medium">
                      {channel.value}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Contact Support CTA */}
      <div className="bg-gradient-to-b from-white to-green-50 dark:from-gray-900 dark:to-green-950/20 border-t border-gray-200 dark:border-gray-800">
        <div className="max-w-4xl mx-auto px-4 py-12 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
              Still need help?
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Our support team is ready to assist you
            </p>
            <button
              onClick={() => window.dispatchEvent(new Event("greenpack:open-support"))}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-forest px-8 text-ivory font-semibold shadow-sm transition-colors hover:bg-forest-700 dark:bg-ivory dark:text-forest-950"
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
                  d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                />
              </svg>
              Contact Support
            </button>
          </motion.div>
        </div>
      </div>

    </div>
  );
}
