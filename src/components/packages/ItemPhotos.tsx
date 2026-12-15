"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import type { ItemPhoto } from "@/lib/package-utils";
import { IconClose, IconLeaf } from "./icons";

/**
 * An item's photo beside its line in "What's inside" (migration 029). Tapping
 * it opens the photo large (`PhotoViewer`). While some items have photos and
 * others don't, an item without one keeps an empty slot with a leaf in it, so
 * the list stays aligned. 44 px: a tap target.
 */
export function ItemThumb({
  photo,
  name,
  onOpen,
}: {
  photo?: ItemPhoto;
  /** The line's name, as the list shows it. */
  name: string;
  onOpen: (photo: ItemPhoto) => void;
}) {
  if (!photo) {
    return (
      <span
        aria-hidden
        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-forest/[0.04] text-forest/30 ring-1 ring-forest/[0.06] dark:bg-ivory/[0.05] dark:text-ivory/25 dark:ring-white/[0.06]"
      >
        <IconLeaf className="h-4 w-4" />
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen({ url: photo.url, name })}
      aria-label={`See a photo of ${name}`}
      className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-forest/10 transition-shadow hover:ring-2 hover:ring-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold dark:ring-white/10"
    >
      <Image src={photo.url} alt="" fill sizes="44px" unoptimized className="object-cover" />
    </button>
  );
}

/**
 * One item's photo, large, over the page. Escape, the close button or a tap
 * outside the photo closes it, and focus goes back to the thumbnail that
 * opened it. `onClose` must be stable (useCallback).
 */
export function PhotoViewer({ photo, onClose }: { photo: ItemPhoto; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // The close button is the only control: keep focus on it.
      if (e.key === "Tab") {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.name}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-forest-950/80 p-4 backdrop-blur-sm animate-fade"
    >
      <figure className="relative w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white shadow-lift">
          <Image
            src={photo.url}
            alt={photo.name}
            fill
            sizes="(min-width: 640px) 32rem, 100vw"
            unoptimized
            className="object-contain"
          />
        </div>
        <figcaption className="mt-3 text-center font-display text-xl text-ivory">{photo.name}</figcaption>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close the photo"
          className="absolute -right-2 -top-2 grid h-11 w-11 place-items-center rounded-full bg-ivory text-forest shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          <IconClose className="h-5 w-5" />
        </button>
      </figure>
    </div>
  );
}
