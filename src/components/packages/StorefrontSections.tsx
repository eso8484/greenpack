import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { PICTURE_PHOTOS, type CardPackage, type ItemPhoto } from "@/lib/package-utils";
import PackageCard from "./PackageCard";
import { PackageLineupArt } from "./PackageArt";
import { IconArrowRight, IconBox, IconCheckBadge, IconLock, IconSparkle, IconTruck } from "./icons";
import { btnGhostOnDark, btnOnDark, eyebrow, eyebrowOnDark } from "./styles";

const TAGLINE =
  "Monthly foodstuff packages for students, families and big households — checked, carefully packed and delivered across Abuja.";

/** Soft light on the deep green — two radial glows, no image request. */
function ForestGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          "radial-gradient(55% 75% at 85% 15%, rgba(201,162,75,0.16), transparent 60%), radial-gradient(45% 60% at 5% 95%, rgba(85,150,121,0.28), transparent 65%)",
      }}
    />
  );
}

function GoldLine() {
  return <div aria-hidden className="h-px bg-gradient-to-r from-transparent via-gold to-transparent" />;
}

/**
 * The hero's picture: photos of what the packages hold once at least four
 * items have one (migration 029), otherwise the illustrated lineup.
 * Decoration either way: the photos carry no alt text.
 */
function HeroPicture({ photos = [] }: { photos?: ItemPhoto[] }) {
  if (photos.length < PICTURE_PHOTOS) return <PackageLineupArt className="mx-auto w-full max-w-[34rem]" />;
  return (
    <div className="mx-auto grid aspect-square w-full max-w-[28rem] grid-cols-2 gap-3 pb-6">
      {photos.slice(0, PICTURE_PHOTOS).map((photo, i) => (
        <div
          key={photo.url}
          className={`relative overflow-hidden rounded-2xl bg-white shadow-lift ring-1 ring-white/10 ${i % 2 === 1 ? "translate-y-6" : ""}`}
        >
          <Image src={photo.url} alt="" fill sizes="(min-width: 768px) 14rem, 45vw" unoptimized className="object-cover" />
        </div>
      ))}
    </div>
  );
}

/**
 * The homepage's package hero: the headline, the promise, and the lineup.
 * Shown while the shopping assistant is off; while it is on, the homepage
 * leads with `AssistantHomeHero` instead.
 */
export function HomeHero({ photos }: { photos?: ItemPhoto[] } = {}) {
  return (
    <section className="relative overflow-hidden bg-forest text-ivory">
      <ForestGlow />
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-6 px-4 pb-10 pt-10 md:grid-cols-[1.05fr_1fr] md:gap-10 md:px-6 md:pb-20 md:pt-20">
        <div className="animate-rise">
          <p className={eyebrowOnDark}>Green Pack Delight · Abuja</p>
          <h1 className="mt-4 font-display text-[2.6rem] leading-[1.04] tracking-tight sm:text-5xl md:text-[4.1rem]">
            Pure food,
            <br />
            <span className="italic text-gold-200">simply packed.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-ivory/80 text-pretty md:text-lg">
            {TAGLINE}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="#packages" className={btnOnDark}>
              Choose your package
            </Link>
            <Link href="#occasions" className={btnGhostOnDark}>
              Gifts for occasions
            </Link>
          </div>
        </div>
        <div className="animate-rise [animation-delay:120ms]">
          <HeroPicture photos={photos} />
        </div>
      </div>
      <GoldLine />
    </section>
  );
}

/**
 * The homepage hero while the shopping assistant is on. The assistant is the
 * store's core feature, so it is the first thing a visitor sees: the headline
 * says so, and `assistant` — the ask box (`HeroAssistant`) — sits where the
 * buttons were. Browsing is one link away. On wider screens the picture (the
 * items' photos, or the lineup art until there are four) carries a short example
 * conversation (decoration; hidden from screen readers).
 */
export function AssistantHomeHero({
  assistant,
  photos,
  voice = false,
}: {
  assistant: ReactNode;
  photos?: ItemPhoto[];
  /** Voice is on: say so, it's the headline feature for a shopper who'd rather talk. */
  voice?: boolean;
}) {
  const browse =
    "inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-ivory underline-offset-4 transition-colors hover:text-gold-200 hover:underline";
  return (
    <section className="relative overflow-hidden bg-forest text-ivory">
      <ForestGlow />
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 pb-8 pt-7 md:grid-cols-[1.08fr_1fr] md:gap-10 md:px-6 md:pb-16 md:pt-14">
        <div className="animate-rise">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/[0.07] py-1 pl-1 pr-3.5 text-xs font-semibold text-ivory ring-1 ring-gold/45">
            <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-forest-950">
              New
            </span>
            <IconSparkle className="h-3.5 w-3.5 text-gold" />
            AI shopping assistant
          </p>
          <h1 className="mt-4 font-display text-[2.5rem] leading-[1.04] tracking-tight sm:text-5xl md:text-[3.7rem]">
            Your month of food,
            <br />
            <span className="italic text-gold-200">planned by AI.</span>
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ivory/80 text-pretty md:text-lg">
            {voice ? (
              <>
                Monthly foodstuff packages, delivered across Abuja. Tell our AI who you&apos;re feeding, snap your
                market list, or just say it in English, Pidgin, Hausa, Yorùbá or Igbo, and get your box, priced, in
                seconds.
              </>
            ) : (
              <>
                Monthly foodstuff packages, delivered across Abuja. Tell our AI who you&apos;re feeding, or snap
                your market list, and get your box, priced, in seconds.
              </>
            )}
          </p>
          <div className="mt-6">{assistant}</div>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 text-sm text-ivory/70">
            <span>Rather browse?</span>
            <Link href="#packages" className={browse}>
              See all packages <IconArrowRight className="h-4 w-4" />
            </Link>
            <Link href="#occasions" className={browse}>
              Gifts for occasions <IconArrowRight className="h-4 w-4" />
            </Link>
          </p>
        </div>
        <div aria-hidden className="relative hidden animate-rise [animation-delay:120ms] md:block">
          <HeroPicture photos={photos} />
          <div className="absolute right-0 top-0 max-w-[15rem] rounded-2xl rounded-br-sm bg-ivory px-4 py-2.5 text-sm leading-snug text-forest shadow-lift animate-rise [animation-delay:500ms]">
            We&apos;re five at home. No beans, please.
          </div>
          <div className="absolute -bottom-2 left-0 flex max-w-[18rem] items-start gap-2.5 rounded-2xl rounded-tl-sm bg-forest-900 px-3.5 py-3 text-sm leading-snug text-ivory shadow-lift ring-1 ring-gold/40 animate-rise [animation-delay:1100ms]">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold text-forest-950">
              <IconSparkle className="h-3.5 w-3.5" />
            </span>
            <span>The Family Package fits five for a month. I&apos;ve taken the beans out. Add it to your cart?</span>
          </div>
        </div>
      </div>
      <GoldLine />
    </section>
  );
}

/** /packages' header band (§3.1): deep green, a gold line, the headline. */
export function PackagesHeaderBand({ assistant }: { assistant?: ReactNode } = {}) {
  return (
    <section className="relative overflow-hidden bg-forest text-ivory">
      <ForestGlow />
      <div className="relative mx-auto max-w-6xl px-4 py-9 md:px-6 md:py-16">
        <p className={eyebrowOnDark}>Our packages</p>
        <h1 className="mt-3 font-display text-4xl leading-tight tracking-tight md:text-[3.4rem]">
          Pure food, <span className="italic text-gold-200">simply packed.</span>
        </h1>
        <p className="mt-4 max-w-xl leading-relaxed text-ivory/80 text-pretty md:text-lg">{TAGLINE}</p>
        {assistant}
      </div>
      <GoldLine />
    </section>
  );
}

/** The core row (§3.2): Student, Family, Large Family — fixed order, three up. */
export function CoreRow({ packages, headingLevel = 2 }: { packages: CardPackage[]; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  if (packages.length === 0) {
    return (
      <section id="packages" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 text-center md:px-6">
        <p className={eyebrow}>Monthly packages</p>
        <Heading className="mt-3 font-display text-3xl text-forest dark:text-ivory">
          We&apos;re restocking
        </Heading>
        <p className="mx-auto mt-3 max-w-md text-ink-muted dark:text-ivory/70">
          Our packages are being prepared. Please check back soon, or message us on WhatsApp and
          we&apos;ll let you know the moment they&apos;re ready.
        </p>
      </section>
    );
  }
  return (
    <section
      id="packages"
      aria-labelledby="packages-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-10 pt-8 md:px-6 md:py-20"
    >
      <div className="mb-5 flex flex-col gap-3 md:mb-12 md:flex-row md:items-end md:justify-between">
        <div>
          <p className={eyebrow}>Monthly packages</p>
          <Heading
            id="packages-heading"
            className="mt-3 font-display text-3xl leading-tight text-forest dark:text-ivory md:text-[2.6rem]"
          >
            A month of good food, sized for you
          </Heading>
        </div>
        <p className="hidden max-w-sm text-sm leading-relaxed text-ink-muted text-pretty dark:text-ivory/70 md:block md:text-right">
          Each package is built from what one person eats in a day, for 30 days — then packed for
          your household.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
        {packages.map((pkg, i) => (
          <PackageCard key={pkg.id} pkg={pkg} headingLevel={headingLevel === 2 ? 3 : 2} priority={i === 0} />
        ))}
      </div>
    </section>
  );
}

const TRUST = [
  { icon: IconCheckBadge, title: "Checked", body: "Every item inspected before it goes in the box." },
  { icon: IconBox, title: "Carefully packed", body: "Sealed, labelled and boxed by our own team." },
  { icon: IconTruck, title: "Fast delivery", body: "Dispatched to your door across Abuja." },
  { icon: IconLock, title: "Pay securely online", body: "Card, bank transfer or USSD at checkout." },
];

/** The trust strip (§3.4): four icons, four promises. */
export function TrustStrip() {
  return (
    <section aria-label="Why Green Pack Delight" className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <ul className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
        {TRUST.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex flex-col items-start gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-forest/[0.06] text-forest ring-1 ring-gold/40 dark:bg-ivory/[0.06] dark:text-ivory">
              <Icon className="h-[22px] w-[22px]" />
            </span>
            <div>
              <p className="font-display text-lg text-forest dark:text-ivory">{title}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted dark:text-ivory/70">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
