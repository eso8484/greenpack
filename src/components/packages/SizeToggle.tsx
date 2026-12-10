"use client";

import { useRef } from "react";
import type { PackageOption } from "@/types";

/**
 * The size selector — a radio group styled as a segmented control. Only shown
 * when a package has more than one size (today, Student: Single / Student).
 *
 * Real radio semantics: arrow keys move the selection, the group is one tab
 * stop, and each segment is a 44px-tall target.
 */
export default function SizeToggle({
  options,
  value,
  onChange,
  label = "Choose a size",
  size = "md",
  showServes = false,
}: {
  options: PackageOption[];
  value: string;
  onChange: (optionId: string) => void;
  label?: string;
  size?: "sm" | "md";
  showServes?: boolean;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (from: number, delta: number) => {
    const next = (from + delta + options.length) % options.length;
    onChange(options[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-grid w-full rounded-full bg-forest/[0.06] p-1 dark:bg-ivory/[0.07]"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option, index) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.id)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                move(index, 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                move(index, -1);
              }
            }}
            className={`flex min-h-[44px] flex-col items-center justify-center rounded-full px-3 text-center transition-[background-color,color,box-shadow] duration-200 ${
              size === "sm" ? "text-[13px]" : "text-sm"
            } ${
              selected
                ? "bg-ivory-50 font-semibold text-forest shadow-sm ring-1 ring-forest/10 dark:bg-forest-700 dark:text-ivory dark:ring-white/10"
                : "font-medium text-ink-muted hover:text-forest dark:text-ivory/60 dark:hover:text-ivory"
            }`}
          >
            <span>{option.label}</span>
            {showServes && option.serves && (
              <span className="mt-0.5 text-[11px] font-normal leading-tight opacity-75">
                {option.serves.split("·")[0].trim()}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
