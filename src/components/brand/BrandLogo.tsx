import Image from "next/image";

/**
 * The GPD monogram, cut from public/logo.png as a white-on-transparent mark
 * (public/brand/gpd-mark-128.png, ~7 KB). The full logo is a 312 KB 1024px PNG
 * with curved lettering that is illegible at header size, and it used to be
 * downloaded at full weight for a 28px slot.
 *
 * `badge` sits the white mark on a deep-green disc for light grounds; `plain`
 * is the bare mark for grounds that are already deep green.
 */
export function BrandMark({
  size = 40,
  tone = "badge",
  className = "",
}: {
  size?: number;
  tone?: "badge" | "plain";
  className?: string;
}) {
  const inner = tone === "badge" ? Math.round(size * 0.78) : size;
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${
        tone === "badge" ? "bg-forest ring-1 ring-gold/40" : ""
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/brand/gpd-mark-128.png"
        alt=""
        width={inner}
        height={inner}
        unoptimized
        priority
      />
    </span>
  );
}

/** Mark + wordmark. The wordmark is real text, so it stays sharp and readable. */
export function BrandLockup({
  tone = "badge",
  compact = false,
  inverted = false,
}: {
  tone?: "badge" | "plain";
  compact?: boolean;
  /** Ivory wordmark, for deep-green grounds. */
  inverted?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-3">
      <BrandMark size={compact ? 34 : 40} tone={tone} />
      <span className="flex flex-col leading-none">
        <span
          className={`font-display text-[1.05rem] sm:text-xl font-semibold tracking-tight ${
            inverted ? "text-ivory" : "text-forest dark:text-ivory"
          }`}
        >
          Green Pack Delight
        </span>
        {!compact && (
          <span
            className={`mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] ${
              inverted ? "text-gold" : "text-gold-700 dark:text-gold"
            }`}
          >
            Fresh foodstuff packages
          </span>
        )}
      </span>
    </span>
  );
}
