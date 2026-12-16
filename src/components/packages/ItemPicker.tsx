"use client";

import Image from "next/image";
import { useId, useMemo, useRef, useState } from "react";
import type { CatalogueItem } from "@/types";
import { formatNaira, PACKAGE_GROUP_ORDER } from "@/lib/package-utils";
import { IconLeaf, IconList, IconPlus, IconSearch } from "./icons";
import { inputBase } from "./styles";

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Every term must appear in the name or one of the other names ("ororo"). */
export function searchCatalogue(items: CatalogueItem[], query: string): CatalogueItem[] {
  const terms = normalise(query).split(" ").filter(Boolean);
  if (terms.length === 0) return items;
  const scored: { item: CatalogueItem; score: number }[] = [];
  for (const item of items) {
    const name = normalise(item.name);
    const aliases = item.aliases.map(normalise);
    const haystack = [name, ...aliases].join(" | ");
    if (!terms.every((t) => haystack.includes(t))) continue;
    const first = terms[0];
    const score =
      (name.startsWith(first) ? 3 : 0) + (aliases.some((a) => a.startsWith(first)) ? 2 : 0) + (name.includes(first) ? 1 : 0);
    scored.push({ item, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.item.sortOrder - b.item.sortOrder).map((s) => s.item);
}

function groupRank(label: string | null): number {
  const i = PACKAGE_GROUP_ORDER.indexOf(label ?? "");
  return i === -1 ? PACKAGE_GROUP_ORDER.length : i;
}

/**
 * "Add an item": a search box with a dropdown of everything a customer can add,
 * grouped under the same headings as "What's inside" — type to narrow it
 * ("rice", "ororo", "Indomie"), or open the list to browse. An ARIA combobox:
 * arrow keys move, Enter adds, Escape closes. It stays open after a pick so a
 * shopper can add several things in a row.
 */
export default function ItemPicker({
  items,
  unitsInBox,
  onPick,
}: {
  /** Priced, addable items only. */
  items: CatalogueItem[];
  /** Units of an item already in the box (0 if none). */
  unitsInBox: (itemId: string) => number;
  onPick: (item: CatalogueItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const listId = `${uid}-list`;
  const optionId = (id: string) => `${uid}-opt-${id}`;
  // Item photos (migration 029): once any item has one, every row gets the slot.
  const anyPhoto = useMemo(() => items.some((i) => i.imageUrl), [items]);

  const results = useMemo(() => {
    const found = searchCatalogue(items, query);
    // Browsing (no query): in "What's inside" order, heading by heading.
    return query.trim()
      ? found.slice(0, 40)
      : [...found].sort((a, b) => groupRank(a.groupLabel) - groupRank(b.groupLabel) || a.sortOrder - b.sortOrder);
  }, [items, query]);

  const groups = useMemo(() => {
    if (query.trim()) return [{ label: null as string | null, items: results }];
    const map = new Map<string, CatalogueItem[]>();
    for (const item of results) {
      const label = item.groupLabel || "More items";
      map.set(label, [...(map.get(label) ?? []), item]);
    }
    return [...map.entries()].map(([label, list]) => ({ label, items: list }));
  }, [query, results]);

  const pick = (item: CatalogueItem) => {
    onPick(item);
    setQuery("");
    setActive(0);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      if (open && results[active]) {
        e.preventDefault();
        pick(results[active]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
      }
    }
  };

  if (items.length === 0) return null;
  const activeItem = open ? results[active] : undefined;

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <label htmlFor={`${uid}-input`} className="mb-2 block text-sm font-semibold text-forest dark:text-ivory">
        Add an item
      </label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted dark:text-ivory/50" />
          <input
            ref={inputRef}
            id={`${uid}-input`}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeItem ? optionId(activeItem.id) : undefined}
            autoComplete="off"
            value={query}
            placeholder="Search — rice, ororo, Indomie…"
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className={`${inputBase} pl-10`}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setOpen((o) => !o);
            inputRef.current?.focus();
          }}
          aria-label="Browse all items"
          aria-expanded={open}
          aria-controls={listId}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg border border-forest/15 px-3.5 text-sm font-semibold text-forest transition-colors hover:bg-forest/[0.04] dark:border-ivory/15 dark:text-ivory dark:hover:bg-ivory/5"
        >
          <IconList className="h-4 w-4" />
          <span className="hidden sm:inline">Browse</span>
        </button>
      </div>

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label="Items you can add"
          className="absolute inset-x-0 z-30 mt-2 max-h-[22rem] overflow-y-auto overscroll-contain rounded-xl bg-white p-1.5 shadow-lift ring-1 ring-forest/10 dark:bg-forest-900 dark:ring-white/10"
        >
          {results.length === 0 ? (
            <p className="px-3 py-4 text-sm text-ink-muted dark:text-ivory/60">
              No match for &ldquo;{query.trim()}&rdquo;. We may not stock it yet.
            </p>
          ) : (
            groups.map((group, gi) => (
              <div key={group.label ?? `g${gi}`} role="group" aria-label={group.label ?? "Matches"}>
                {group.label && (
                  <p role="presentation" className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-700 dark:text-gold">
                    {group.label}
                  </p>
                )}
                {group.items.map((item) => {
                  const index = results.indexOf(item);
                  const isActive = index === active;
                  const inBox = unitsInBox(item.id);
                  return (
                    <div
                      key={item.id}
                      id={optionId(item.id)}
                      role="option"
                      aria-selected={isActive}
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      // eslint-disable-next-line react-hooks/refs -- pick() reads inputRef in the click handler, not during render
                      onClick={() => pick(item)}
                      className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                        isActive ? "bg-forest/[0.06] dark:bg-ivory/[0.07]" : ""
                      }`}
                    >
                      {anyPhoto &&
                        (item.imageUrl ? (
                          <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-forest/10 dark:ring-white/10">
                            <Image src={item.imageUrl} alt="" fill sizes="36px" unoptimized className="object-cover" />
                          </span>
                        ) : (
                          <span
                            aria-hidden
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-forest/[0.04] text-forest/30 dark:bg-ivory/[0.05] dark:text-ivory/25"
                          >
                            <IconLeaf className="h-3.5 w-3.5" />
                          </span>
                        ))}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-forest dark:text-ivory">{item.name}</span>
                        <span className="block truncate text-xs text-ink-muted dark:text-ivory/55">
                          {item.unitLabel ? `per ${item.unitLabel}` : "each"}
                          {inBox > 0 ? " · already in your box" : ""}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-ink-soft dark:text-ivory/80">
                        {formatNaira(item.priceNgn ?? 0)}
                      </span>
                      <IconPlus className="h-4 w-4 shrink-0 text-forest dark:text-gold" />
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
