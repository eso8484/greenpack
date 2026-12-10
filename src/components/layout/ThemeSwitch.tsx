"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { IconMoon, IconSun } from "@/components/packages/icons";

const subscribe = () => () => {};

/** Light / Dark as a two-segment switch. Renders a neutral shell until hydrated. */
export default function ThemeSwitch({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { resolvedTheme, setTheme } = useTheme();
  // true only on the client — avoids a server/client mismatch on the theme.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const isDark = mounted && resolvedTheme === "dark";

  const base =
    tone === "dark"
      ? "bg-white/[0.06] ring-1 ring-white/10"
      : "bg-forest/[0.05] ring-1 ring-forest/10 dark:bg-white/[0.06] dark:ring-white/10";
  const on =
    tone === "dark"
      ? "bg-ivory text-forest"
      : "bg-ivory-50 text-forest shadow-sm dark:bg-forest-700 dark:text-ivory";
  const off = tone === "dark" ? "text-ivory/70 hover:text-ivory" : "text-ink-muted hover:text-forest dark:text-ivory/60";

  return (
    <div role="group" aria-label="Appearance" className={`inline-flex rounded-full p-1 ${base}`}>
      <button
        type="button"
        aria-pressed={mounted ? !isDark : undefined}
        onClick={() => setTheme("light")}
        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
          mounted && !isDark ? on : off
        }`}
      >
        <IconSun className="h-4 w-4" /> Light
      </button>
      <button
        type="button"
        aria-pressed={mounted ? isDark : undefined}
        onClick={() => setTheme("dark")}
        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
          isDark ? on : off
        }`}
      >
        <IconMoon className="h-4 w-4" /> Dark
      </button>
    </div>
  );
}
