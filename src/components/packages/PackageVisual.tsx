import Image from "next/image";
import type { FoodPackage } from "@/types";
import PackageArt from "./PackageArt";

const LABEL_WORD: Record<string, string> = {
  student: "Student",
  family: "Family",
  large_family: "Large Family",
  soup: "Soup",
};

/**
 * The package's picture: the owner's photo when there is one, otherwise the
 * illustrated box. Always fills its (positioned) parent, which owns the size
 * and the ivory or deep-green ground.
 */
export default function PackageVisual({
  pkg,
  ground = "ivory",
  sizes = "(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw",
  priority = false,
  className = "",
}: {
  pkg: Pick<FoodPackage, "name" | "category" | "occasion" | "imageUrl">;
  ground?: "ivory" | "forest";
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  if (pkg.imageUrl) {
    return (
      <Image
        src={pkg.imageUrl}
        alt={`${pkg.name}, packed and ready`}
        fill
        sizes={sizes}
        priority={priority}
        unoptimized
        className={`object-cover ${className}`}
      />
    );
  }
  return (
    <PackageArt
      kind={pkg.category}
      occasion={pkg.occasion}
      word={LABEL_WORD[pkg.category]}
      ground={ground}
      title={`${pkg.name}, illustrated`}
      className={`absolute inset-0 h-full w-full ${className}`}
    />
  );
}
