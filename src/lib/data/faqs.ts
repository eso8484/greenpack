import { FAQCategory, FAQItem } from "@/types";
import {
  DELIVERY_BASE_FEE,
  DELIVERY_MAX_FEE,
  DELIVERY_RATE_PER_KM,
  SUPPORT_EMAIL,
  WHATSAPP_DISPLAY,
} from "@/lib/constants";

/**
 * Help Centre content for the package store (build prompt §13.9: help pages
 * reworded to mention only food). Also searched by the support widget and the
 * support assistant (src/lib/support-chat.ts), so answers stay factual: every
 * statement here matches what the site actually does today — online payment
 * only, Abuja-only delivery, the real fee formula, gift notes on the card.
 *
 * The marketplace's FAQs are kept in ./faqs-marketplace.ts.
 */

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

export const faqCategories: FAQCategory[] = [
  { id: "packages", name: "Our packages", description: "What's inside and which size to choose", icon: "🧺", slug: "packages" },
  { id: "ordering", name: "Ordering", description: "From choosing a package to paying", icon: "🛒", slug: "ordering" },
  { id: "delivery", name: "Delivery", description: "Where we deliver and what it costs", icon: "🚚", slug: "delivery" },
  { id: "payment", name: "Payment", description: "How to pay, and keeping it secure", icon: "💳", slug: "payment" },
  { id: "gifts", name: "Gifts & occasions", description: "Gift boxes, notes and sending to others", icon: "🎁", slug: "gifts" },
  { id: "account", name: "Account & orders", description: "Your account, orders and support", icon: "👤", slug: "account" },
];

export const faqItems: FAQItem[] = [
  // ── Our packages ──────────────────────────────────────────────────────────
  {
    id: "pkg-1",
    categoryId: "packages",
    question: "What is Green Pack Delight?",
    answer:
      "Green Pack Delight sells foodstuff packages: a month of everyday staples, proteins, cooking essentials and breakfast items, checked and packed by our own team and delivered across Abuja. We also make gift boxes for birthdays, the festive season, weddings and namings, and to say thank you.",
    keywords: ["about", "what is", "green pack delight", "greenpack", "foodstuff", "packages"],
  },
  {
    id: "pkg-2",
    categoryId: "packages",
    question: "Which package should I choose?",
    answer:
      "Student is for one student (Single) or a shared room or flat (Student). Family is for a household of four to five people, and Large Family for eight to ten. Each package is built from what one person eats in a day, for 30 days. Every package page lists exactly what's inside for the size you pick.",
    keywords: ["choose", "which", "size", "student", "family", "large family", "single", "shared", "household"],
  },
  {
    id: "pkg-3",
    categoryId: "packages",
    question: "What's inside a package?",
    answer:
      "Open any package and scroll to \"What's inside\": every item and its quantity, grouped under Grains and staples, Proteins, Cooking essentials, and Breakfast and drinks. Switching the size on the Student package updates the list. You can also search for a food — such as rice, eggs or semovita — to see which packages contain it.",
    keywords: ["inside", "contents", "items", "list", "quantity", "rice", "beans", "garri", "eggs"],
  },
  {
    id: "pkg-4",
    categoryId: "packages",
    question: "Can I swap items or build my own package?",
    answer:
      "Not at the moment — each package comes as listed so we can pack it quickly and price it fairly. If you have a special requirement, message us before you order and we'll tell you what we can do.",
    keywords: ["swap", "change", "custom", "build", "replace", "remove item"],
  },
  {
    id: "pkg-5",
    categoryId: "packages",
    question: "How fresh are the items?",
    answer:
      "Every item is sealed and checked before it goes in the box, and best-before dates are printed on each pack. Fresh produce such as tomatoes, pepper and onions should be used first.",
    keywords: ["fresh", "freshness", "expiry", "best before", "quality", "checked"],
  },

  // ── Ordering ──────────────────────────────────────────────────────────────
  {
    id: "ord-1",
    categoryId: "ordering",
    question: "How do I place an order?",
    answer:
      "Choose a package and tap View package, pick a size if it has one, then Add to cart. Go to checkout, choose your delivery address from the suggestions, and pay securely. You'll get an email confirming your order straight away.",
    keywords: ["order", "how", "buy", "place order", "checkout", "add to cart"],
  },
  {
    id: "ord-2",
    categoryId: "ordering",
    question: "Do I need an account to order?",
    answer:
      "Yes — you sign in at checkout so we can send your receipt and you can follow your order from your account. Creating an account only takes a minute.",
    keywords: ["account", "sign in", "login", "guest", "register"],
  },
  {
    id: "ord-3",
    categoryId: "ordering",
    question: "Can I order more than one package?",
    answer:
      "Yes. Add as many packages and sizes as you need — they arrive together on one order. You can change quantities in your cart before you pay.",
    keywords: ["multiple", "more than one", "several", "quantity", "two"],
  },
  {
    id: "ord-4",
    categoryId: "ordering",
    question: "Why can't I add a package to my cart?",
    answer:
      "A package shows \"Price coming soon\" while its price is still being set, and can be ordered as soon as it's priced. If something in your cart is no longer available, we remove it and tell you why.",
    keywords: ["can't add", "coming soon", "unavailable", "price", "cart", "removed"],
  },

  // ── Delivery ──────────────────────────────────────────────────────────────
  {
    id: "del-1",
    categoryId: "delivery",
    question: "Where do you deliver?",
    answer:
      "We deliver within Abuja (FCT) only for now. Choose your address from the suggestions at checkout and we'll confirm whether it's inside our delivery area before you pay.",
    keywords: ["where", "area", "abuja", "fct", "location", "deliver to", "lagos", "outside"],
  },
  {
    id: "del-2",
    categoryId: "delivery",
    question: "How much is delivery?",
    answer: `Delivery is worked out from the distance between our packing hub and your address: ${naira(DELIVERY_BASE_FEE)}, plus ${naira(DELIVERY_RATE_PER_KM)} per kilometre, and never more than ${naira(DELIVERY_MAX_FEE)}. You see the exact fee at checkout before you pay.`,
    keywords: ["delivery fee", "cost", "how much", "shipping", "charge", "price"],
  },
  {
    id: "del-3",
    categoryId: "delivery",
    question: "What happens after I pay?",
    answer:
      "We check every item, pack your box and dispatch it with a rider to the address you chose. Add a delivery note at checkout — a gate code, a landmark, or the best time to call — so the rider finds you easily.",
    keywords: ["after", "next", "dispatch", "rider", "when", "arrive"],
  },

  // ── Payment ───────────────────────────────────────────────────────────────
  {
    id: "pay-1",
    categoryId: "payment",
    question: "How can I pay?",
    answer:
      "You pay online at checkout on Flutterwave's secure page, by card, bank transfer or USSD. Payment on delivery isn't available yet.",
    keywords: ["pay", "payment", "card", "transfer", "ussd", "flutterwave", "cash", "pay on delivery"],
  },
  {
    id: "pay-2",
    categoryId: "payment",
    question: "Is my payment secure?",
    answer:
      "Yes. Payment happens on Flutterwave's secure checkout, so your card details never reach our servers. Tapping Pay twice by accident won't create a second order — it takes you back to the same payment.",
    keywords: ["secure", "safe", "card details", "fraud", "double", "charged twice"],
  },
  {
    id: "pay-3",
    categoryId: "payment",
    question: "Are prices final?",
    answer:
      "Yes. The price on each package is what you pay for it, in naira. The only addition is delivery, which you see at checkout before paying.",
    keywords: ["price", "final", "hidden fees", "extra", "naira", "cost"],
  },

  // ── Gifts & occasions ─────────────────────────────────────────────────────
  {
    id: "gift-1",
    categoryId: "gifts",
    question: "Which occasions do you make gift boxes for?",
    answer:
      "Birthday, Festive Season, Wedding and Naming, and Thank You. Each gift box is wrapped with ribbon and comes with a handwritten card.",
    keywords: ["gift", "occasion", "birthday", "festive", "christmas", "sallah", "wedding", "naming", "thank you", "hamper"],
  },
  {
    id: "gift-2",
    categoryId: "gifts",
    question: "Can I add a gift note?",
    answer:
      "Yes. Gift boxes always have a gift note box, and you can add one to any monthly package too. Your message (up to 300 characters) is written on the card in the box, and you can still edit it in your cart before you pay.",
    keywords: ["gift note", "message", "card", "note", "personal message"],
  },
  {
    id: "gift-3",
    categoryId: "gifts",
    question: "Can I send a package to someone else?",
    answer:
      "Yes. At checkout, choose their address as the delivery address and add their name and phone number in the delivery note, so the rider can reach them.",
    keywords: ["someone else", "send to", "recipient", "another address", "gift for"],
  },

  // ── Account & orders ──────────────────────────────────────────────────────
  {
    id: "acc-1",
    categoryId: "account",
    question: "Where can I see my order?",
    answer:
      "Sign in and open My orders & account from the menu. Each order shows its packages, sizes, gift notes, delivery fee and status. Your confirmation email has the same details.",
    keywords: ["track", "order", "status", "my orders", "history", "receipt"],
  },
  {
    id: "acc-2",
    categoryId: "account",
    question: "Can I cancel or change my order?",
    answer: `Contact us as soon as possible — on WhatsApp at ${WHATSAPP_DISPLAY} or by email at ${SUPPORT_EMAIL} — with your order number, and we'll help before your box is dispatched.`,
    keywords: ["cancel", "change", "modify", "refund", "mistake"],
  },
  {
    id: "acc-3",
    categoryId: "account",
    question: "I forgot my password. How do I reset it?",
    answer:
      'Tap Sign in, then "Forgot password". Enter your email and we\'ll send you a reset link. Use the most recent email only — reset links expire quickly.',
    keywords: ["password", "forgot", "reset", "login", "access"],
  },
  {
    id: "acc-4",
    categoryId: "account",
    question: "How do I contact Green Pack Delight?",
    answer: `Chat with us using the chat button on any page, email ${SUPPORT_EMAIL}, or message us on WhatsApp at ${WHATSAPP_DISPLAY}.`,
    keywords: ["contact", "support", "help", "customer service", "whatsapp", "email", "phone"],
  },
];
