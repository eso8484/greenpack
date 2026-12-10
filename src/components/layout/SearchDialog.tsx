"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSearchSuggestions } from "@/hooks/useSearchSuggestions";
import type { Suggestion } from "@/app/api/search/suggest/route";
import { IconArrowRight, IconBox, IconClose, IconSearch, IconSpinner } from "@/components/packages/icons";

/**
 * Search as a dialog: one tap (or "/") opens it, results arrive as you type.
 * In Foodstuff-only mode /api/search/suggest returns packages only, matched on
 * the name, the promise, the occasion and every item inside — so "semovita"
 * finds the packages that contain it (build prompt §13.3: "Search returns
 * packages only").
 */
export default function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const { suggestions, isLoading } = useSearchSuggestions(query, { minLength: 2 });

  const [tracked, setTracked] = useState(suggestions);
  if (tracked !== suggestions) {
    setTracked(suggestions);
    setActive(-1);
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const id = window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, onClose]);

  const go = (href: string) => {
    onClose();
    setQuery("");
    router.push(href);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (active >= 0 && suggestions[active]) return go(suggestions[active].href);
    if (query.trim()) go(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  if (!open) return null;

  const trimmed = query.trim();

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Search packages">
      <button
        type="button"
        aria-label="Close search"
        onClick={onClose}
        className="absolute inset-0 bg-forest-950/45 backdrop-blur-sm animate-fade"
      />
      <div className="relative mx-auto mt-[9vh] w-[min(40rem,calc(100%-2rem))] overflow-hidden rounded-2xl bg-ivory-50 shadow-lift ring-1 ring-forest/10 animate-rise dark:bg-forest-900 dark:ring-white/10">
        <form onSubmit={submit} className="flex items-center gap-3 border-b border-forest/10 px-4 dark:border-white/10">
          <IconSearch className="h-5 w-5 shrink-0 text-forest/60 dark:text-ivory/60" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(suggestions.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(-1, i - 1));
              }
            }}
            placeholder="Search packages or what's inside — rice, eggs, birthday…"
            aria-label="Search"
            aria-autocomplete="list"
            autoComplete="off"
            className="h-16 w-full bg-transparent text-base text-ink outline-none placeholder:text-ink-muted/70 dark:text-ivory dark:placeholder:text-ivory/40"
          />
          {isLoading && <IconSpinner className="h-4 w-4 text-forest/50 dark:text-ivory/50" />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-forest/5 dark:text-ivory/60 dark:hover:bg-white/5"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </form>

        <div className="max-h-[60vh] overflow-y-auto">
          {trimmed.length < 2 ? (
            <div className="px-5 py-6 text-sm text-ink-muted dark:text-ivory/60">
              <p className="font-medium text-forest dark:text-ivory">Try searching for</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {["Student", "Family", "Birthday", "Rice", "Eggs", "Festive"].map((hint) => (
                  <button
                    key={hint}
                    type="button"
                    onClick={() => setQuery(hint)}
                    className="min-h-[36px] rounded-full border border-forest/15 px-3.5 text-sm text-forest hover:border-forest/40 dark:border-ivory/20 dark:text-ivory/80"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            </div>
          ) : !isLoading && suggestions.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-muted dark:text-ivory/60">
              Nothing matches &ldquo;{trimmed}&rdquo;. Try a package name or a food item.
            </p>
          ) : (
            <ul role="listbox" aria-label="Results" className="py-2">
              {suggestions.map((s: Suggestion, i) => (
                <li key={`${s.href}-${i}`} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(s.href)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                      i === active ? "bg-forest/[0.06] dark:bg-white/[0.06]" : ""
                    }`}
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-ivory-200 text-forest dark:bg-forest-800 dark:text-ivory">
                      <IconBox className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-forest dark:text-ivory">{s.label}</span>
                      {s.sublabel && (
                        <span className="block truncate text-xs text-ink-muted dark:text-ivory/60">{s.sublabel}</span>
                      )}
                    </span>
                    <IconArrowRight className="h-4 w-4 shrink-0 text-ink-muted dark:text-ivory/50" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {trimmed.length >= 2 && (
          <button
            type="button"
            onClick={() => go(`/search?q=${encodeURIComponent(trimmed)}`)}
            className="flex w-full items-center justify-between border-t border-forest/10 px-5 py-3.5 text-sm font-semibold text-forest hover:bg-forest/[0.04] dark:border-white/10 dark:text-ivory dark:hover:bg-white/[0.04]"
          >
            See all results for &ldquo;{trimmed}&rdquo;
            <IconArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
