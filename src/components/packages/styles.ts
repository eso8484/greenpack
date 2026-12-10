/**
 * Shared class strings for the storefront. Plain strings (no `cn()` import) so
 * the client components that use them do not drag src/lib/utils.ts — and the
 * mock marketplace data it imports — into the storefront bundle.
 *
 * Every interactive control is at least 44px tall (build prompt §4).
 */
export const btnPrimary =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-ivory shadow-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-forest-700 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-forest dark:bg-ivory dark:text-forest-950 dark:hover:bg-white";

export const btnSecondary =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-forest/20 px-6 text-sm font-semibold text-forest transition-colors duration-200 hover:border-forest/40 hover:bg-forest/[0.04] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-ivory/25 dark:text-ivory dark:hover:border-ivory/50 dark:hover:bg-ivory/5";

/** For deep-green grounds (hero, header band, footer). */
export const btnOnDark =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-ivory px-6 text-sm font-semibold text-forest transition-[background-color,transform] duration-200 hover:bg-white active:scale-[0.98]";

export const btnGhostOnDark =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-ivory/25 px-6 text-sm font-semibold text-ivory transition-colors duration-200 hover:border-gold/70 hover:text-white active:scale-[0.98]";

export const eyebrow =
  "text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-700 dark:text-gold";

export const eyebrowOnDark = "text-[11px] font-semibold uppercase tracking-[0.22em] text-gold";

/** The card surface: 12px corners, soft shadow, hairline ring (§4). */
export const cardSurface =
  "rounded-xl bg-ivory-50 shadow-soft ring-1 ring-forest/[0.06] dark:bg-forest-900 dark:ring-white/[0.06] dark:shadow-none";

export const inputBase =
  "w-full min-h-[44px] rounded-lg border border-forest/15 bg-white px-3.5 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:border-forest/40 focus:outline-none focus:ring-2 focus:ring-gold/40 dark:border-ivory/15 dark:bg-forest-900 dark:text-ivory dark:placeholder:text-ivory/40";
