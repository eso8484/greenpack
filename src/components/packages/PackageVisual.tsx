import Image from "next/image";
import type { FoodPackage } from "@/types";
import { MIN_PICTURE_PHOTOS, PICTURE_PHOTOS, type ItemPhoto } from "@/lib/package-utils";
import PackageArt from "./PackageArt";

const LABEL_WORD: Record<string, string> = {
  student: "Student",
  family: "Family",
  large_family: "Large Family",
  soup: "Soup",
};

/**
 * The package's picture, in order of preference:
 *
 *  1. the owner's photo of the packed box (`imageUrl`, set in the package editor);
 *  2. for every package but a gift box: photos of what is in it, tiled, once
 *     at least `MIN_PICTURE_PHOTOS` of its items have one (migration 029);
 *  3. the illustrated box.
 *
 * Gift boxes skip step 2 on purpose: the owner asked for real food on the
 * everyday packages, while a gift box still reads best as a gift box until
 * the owner uploads a photo of one.
 *
 * Always fills its (positioned) parent, which owns the size and the ivory or
 * deep-green ground.
 */
export default function PackageVisual({
  pkg,
  photos = [],
  itemCount = 0,
  ground = "ivory",
  sizes = "(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw",
  priority = false,
  className = "",
}: {
  pkg: Pick<FoodPackage, "name" | "category" | "occasion" | "imageUrl">;
  /** Photos of what is in it, in "What's inside" order (`packagePhotos`). */
  photos?: ItemPhoto[];
  /** How many lines the box lists — for the "+N more" on the item photos. */
  itemCount?: number;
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
  if (pkg.category !== "occasional" && photos.length >= MIN_PICTURE_PHOTOS) {
    return (
      <ItemCollage
        name={pkg.name}
        photos={photos.slice(0, PICTURE_PHOTOS)}
        itemCount={itemCount}
        priority={priority}
        className={className}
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

/**
 * A package pictured by its items: four photos in a square grid, or three with
 * the first one tall. "+N more" says the box holds more than the photos show.
 */
function ItemCollage({
  name,
  photos,
  itemCount,
  priority,
  className,
}: {
  name: string;
  photos: ItemPhoto[];
  itemCount: number;
  priority: boolean;
  className: string;
}) {
  const more = Math.max(0, itemCount - photos.length);
  const label = `${name}: ${photos.map((p) => p.name).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
  return (
    <div
      role="img"
      aria-label={label}
      className={`absolute inset-0 grid grid-cols-2 grid-rows-2 gap-[3px] ${
        photos.length === 3 ? "[&>*:first-child]:row-span-2" : ""
      } ${className}`}
    >
      {photos.map((photo, i) => (
        <div key={photo.url} className="relative overflow-hidden bg-white">
          <Image
            src={photo.url}
            alt=""
            fill
            sizes="(min-width: 768px) 17vw, 20vw"
            priority={priority && i === 0}
            unoptimized
            className="object-cover"
          />
        </div>
      ))}
      {more > 0 && (
        <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-forest-950/80 px-2.5 py-1 text-[11px] font-semibold leading-none text-ivory shadow-sm">
          +{more} more
        </span>
      )}
    </div>
  );
}
