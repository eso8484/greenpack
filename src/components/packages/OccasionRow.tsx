"use client";

import { useState } from "react";
import type { CardPackage } from "@/lib/package-utils";
import PackageCard from "./PackageCard";
import { IconGift } from "./icons";
import { eyebrow } from "./styles";

/**
 * The Occasional row (build prompt §2–§3): one full-width band under the core
 * row, the occasions as a single row of chips, and one package card for the
 * chip that is selected. One package per occasion, no builder.
 *
 * The chips are toggle buttons (`aria-pressed`), not tabs — the brief rules
 * out tabs on this page, and semantically this is "pick one", not a tabpanel.
 */
export default function OccasionRow({ packages }: { packages: CardPackage[] }) {
  const [selectedId, setSelectedId] = useState(packages[0]?.id ?? "");
  const selected = packages.find((p) => p.id === selectedId) ?? packages[0];

  if (!selected) return null;

  return (
    <section
      id="occasions"
      aria-labelledby="occasions-heading"
      className="scroll-mt-24 border-y border-forest/[0.06] bg-ivory-200/60 dark:border-white/[0.06] dark:bg-forest-900/50"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-6 px-4 py-9 md:grid-cols-[1fr_1.05fr] md:gap-14 md:px-6 md:py-20">
        <div className="min-w-0">
          <p className={`${eyebrow} flex items-center gap-2`}>
            <IconGift className="h-4 w-4" strokeWidth={1.8} />
            Occasional
          </p>
          <h2
            id="occasions-heading"
            className="mt-3 font-display text-3xl leading-tight text-forest dark:text-ivory md:text-[2.6rem]"
          >
            Gifts for every occasion
          </h2>
          <p className="mt-3 max-w-md leading-relaxed text-ink-muted text-pretty dark:text-ivory/70">
            Gift-wrapped with ribbon and a handwritten card. Pick the occasion, write your message,
            and we deliver it for you.
          </p>

          <div
            className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar md:mx-0 md:flex-wrap md:px-0"
            aria-label="Choose an occasion"
            role="group"
          >
            {packages.map((pkg) => {
              const active = pkg.id === selected.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedId(pkg.id)}
                  className={`min-h-[44px] shrink-0 rounded-full border px-5 text-sm font-medium transition-colors duration-200 ${
                    active
                      ? "border-forest bg-forest text-ivory dark:border-ivory dark:bg-ivory dark:text-forest-950"
                      : "border-forest/15 bg-ivory-50 text-forest hover:border-forest/40 dark:border-ivory/20 dark:bg-transparent dark:text-ivory/80 dark:hover:border-ivory/50"
                  }`}
                >
                  {pkg.occasion ?? pkg.name}
                </button>
              );
            })}
          </div>
        </div>

        <div key={selected.id} className="min-w-0 animate-fade">
          <PackageCard pkg={selected} />
        </div>
      </div>
    </section>
  );
}
