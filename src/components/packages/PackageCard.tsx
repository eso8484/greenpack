"use client";

import Link from "next/link";
import { useState } from "react";
import type { CardPackage } from "@/lib/package-utils";
import { formatNaira, sizeParam } from "@/lib/package-utils";
import PackageVisual from "./PackageVisual";
import SizeToggle from "./SizeToggle";
import { IconArrowRight } from "./icons";
import { btnPrimary, cardSurface, eyebrow } from "./styles";

/**
 * The package card (build prompt §3): picture, name in Playfair, one line of
 * promise, "From ₦…", and View package. Every card is the same shape; Student
 * alone adds its Single / Student toggle, which also carries through to the
 * detail page as `?size=`.
 *
 * Horizontal on phones, vertical from `md` — the phone layout is what keeps all
 * packages within two scrolls of the top (§3).
 *
 * The one gold line the brief allows sits between the picture and the text.
 */
export default function PackageCard({
  pkg,
  ground = "ivory",
  headingLevel = 3,
  priority = false,
}: {
  pkg: CardPackage;
  ground?: "ivory" | "forest";
  headingLevel?: 2 | 3;
  priority?: boolean;
}) {
  const options = [...pkg.options].sort((a, b) => a.sortOrder - b.sortOrder);
  const initial = options.find((o) => o.isDefault) ?? options[0];
  const [optionId, setOptionId] = useState(initial?.id ?? "");
  const option = options.find((o) => o.id === optionId) ?? initial;
  const multi = options.length > 1;

  const priced = options
    .map((o) => o.priceNgn)
    .filter((p): p is number => typeof p === "number" && p > 0);
  // Multi-size: the price follows the toggle. Single size: the brief's "From".
  const price = multi ? option?.priceNgn ?? null : priced.length ? Math.min(...priced) : null;

  const href =
    multi && option ? `/packages/${pkg.slug}?size=${sizeParam(option.label)}` : `/packages/${pkg.slug}`;
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <article
      className={`group relative flex overflow-hidden ${cardSurface} transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-lift md:flex-col`}
    >
      <div
        className={`relative w-[38%] shrink-0 sm:w-[40%] md:aspect-[4/3] md:w-full ${
          ground === "forest" ? "bg-forest" : "bg-ivory-200 dark:bg-forest-800 dark:bg-[radial-gradient(60%_70%_at_50%_45%,rgba(250,246,236,0.13),transparent_72%)]"
        }`}
      >
        <PackageVisual
          pkg={pkg}
          photos={pkg.photos}
          itemCount={pkg.itemCount}
          ground={ground === "forest" ? "forest" : "ivory"}
          priority={priority}
          sizes="(min-width: 768px) 33vw, 40vw"
          className="transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>

      {/* The card's single gold line: vertical on phones, horizontal above. */}
      <div aria-hidden className="w-px shrink-0 bg-gradient-to-b from-transparent via-gold to-transparent md:hidden" />
      <div aria-hidden className="gold-rule hidden md:block" />

      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5 md:p-6">
        {option?.serves && <p className={`${eyebrow} truncate`}>{option.serves}</p>}
        <Heading className="mt-1.5 font-display text-[1.3rem] leading-tight text-forest dark:text-ivory md:text-2xl">
          {pkg.name}
        </Heading>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-muted text-pretty dark:text-ivory/70">
          {pkg.shortPromise}
        </p>

        {multi && (
          <div className="relative z-10 mt-3 max-w-[16rem]">
            <SizeToggle
              options={options}
              value={optionId}
              onChange={setOptionId}
              size="sm"
              label={`${pkg.name} size`}
            />
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-4">
          <p className="leading-none" aria-live="polite">
            {price ? (
              <>
                <span className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted dark:text-ivory/60">
                  From
                </span>
                <span className="mt-1 block text-xl font-semibold tabular-nums text-forest dark:text-ivory">
                  {formatNaira(price)}
                </span>
              </>
            ) : (
              <span className="block text-sm italic text-ink-muted dark:text-ivory/60">Price coming soon</span>
            )}
          </p>
          {/* Stretched link: the whole card opens the package, while the size
              toggle above (z-10) stays clickable. */}
          <Link
            href={href}
            className={`${btnPrimary} min-h-[42px] px-5 after:absolute after:inset-0 after:content-['']`}
            aria-label={`View ${pkg.name}${multi && option ? `, ${option.label} size` : ""}`}
          >
            View package
            <IconArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
