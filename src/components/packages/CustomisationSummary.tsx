import type { PackageCustomisation } from "@/types";
import { changeKind, describeChange } from "@/lib/customisation";
import { formatNaira } from "@/lib/package-utils";

const MARK: Record<ReturnType<typeof changeKind>, string> = {
  added: "+",
  more: "+",
  less: "−",
  removed: "−",
};

/**
 * What a customer changed in a box, as a short list — the cart, checkout and
 * order history all show the same thing the packing slip and the emails do,
 * because they all read the same server-priced snapshot.
 */
export default function CustomisationSummary({
  customisation,
  showPrice = false,
  className = "",
}: {
  customisation: PackageCustomisation | null | undefined;
  /** Show "+₦X for your changes" under the list. */
  showPrice?: boolean;
  className?: string;
}) {
  if (!customisation || customisation.changes.length === 0) return null;
  return (
    <div className={className}>
      <ul className="space-y-0.5 text-[13px] leading-snug text-ink-muted dark:text-ivory/65">
        {customisation.changes.map((c) => (
          <li key={c.itemId} className="flex gap-1.5">
            <span aria-hidden className="w-3 shrink-0 text-center font-semibold text-forest dark:text-gold">
              {MARK[changeKind(c)]}
            </span>
            <span>{describeChange(c)}</span>
          </li>
        ))}
      </ul>
      {showPrice && (
        <p className="mt-1 text-[13px] text-ink-muted dark:text-ivory/60">
          {customisation.surchargeNgn > 0
            ? `${formatNaira(customisation.surchargeNgn)} added for your changes`
            : "Your changes cost nothing extra"}
        </p>
      )}
    </div>
  );
}
