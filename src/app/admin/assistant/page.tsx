"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import Switch from "@/components/admin/Switch";

interface TaskFigures {
  asked: number;
  fallback: number;
  errors: number;
  added: number;
  bought: number;
  medianMs: number | null;
}

interface Figures {
  days: number;
  choose: TaskFigures;
  list: TaskFigures;
  giftNote: TaskFigures;
  /** Absent from a server deployed before voice. */
  voice?: TaskFigures & { spoken: number; seconds: number; languages: Record<string, number> };
  tokens: { input: number; output: number };
  notStocked: { name: string; count: number }[];
  recommended: { slug: string; count: number }[];
}

interface Settings {
  assistantEnabled: boolean;
  assistantConfigured: boolean;
  model: { provider: string; text: string; vision: string } | null;
  limits: { perPersonPerDay: number; storePerDay: number } | null;
  voice?: { provider: string; storePerDay: number } | null;
}

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "—");

/**
 * /admin/assistant — the shopping assistant's switch and its figures: how many
 * shoppers asked, how many added the suggestion to a cart, how many bought it,
 * and what people listed that we don't stock. The conversion numbers are the
 * honest test of whether the assistant earns its cost.
 */
export default function AdminAssistantPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [figures, setFigures] = useState<Figures | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(30);

  const load = useCallback(async () => {
    try {
      const [s, f] = await Promise.all([
        fetch("/api/admin/settings", { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/admin/assistant?days=${days}`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (!s.success) throw new Error(s.error || "Failed to load settings");
      setSettings(s.data);
      if (f.success) setFigures(f.data);
      else setError(f.error || "Failed to load the figures");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const flip = async (next: boolean) => {
    setSettings((s) => (s ? { ...s, assistantEnabled: next } : s));
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assistant_enabled: next }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      setSettings((s) => (s ? { ...s, assistantEnabled: !next } : s));
      return toast.error(json?.error || "Couldn't change that");
    }
    toast.success(next ? "The assistant is on" : "The assistant is off");
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Shopping assistant</h1>
      <p className="mt-1 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
        &ldquo;Help me choose&rdquo; (typed or spoken), &ldquo;Use my list&rdquo; and the gift-note writer. The assistant only
        recommends real packages, and every price a shopper sees comes from the store, never from the AI.
      </p>

      {settings && (
        <section className="mt-6 space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-gray-900 dark:text-white">Offer the assistant to shoppers</p>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {!settings.assistantConfigured
                  ? "No AI model is set up yet, so it stays hidden even when this is on."
                  : settings.assistantEnabled
                    ? "On — shoppers see “Help me choose” on the home and Packages pages."
                    : "Off — nothing on the shop mentions it."}
              </p>
            </div>
            <Switch checked={settings.assistantEnabled} onChange={flip} label="Offer the assistant to shoppers" />
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {settings.voice
              ? `Voice: on, through ${settings.voice.provider} — shoppers can say what they need in English, Pidgin, Hausa, Yorùbá or Igbo, and hear the answer. Up to ${settings.voice.storePerDay} voice requests a day for the whole store.`
              : "Voice: off. To let shoppers speak to the assistant, add SPITCH_API_KEY (from spitch.app) to the site's environment variables in Vercel, then redeploy."}
          </p>
          {settings.model ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Model: {settings.model.text} via {settings.model.provider}
              {settings.model.vision !== settings.model.text ? ` · photos: ${settings.model.vision}` : ""}
              {settings.limits
                ? ` · up to ${settings.limits.perPersonPerDay} questions per person per day, ${settings.limits.storePerDay} for the whole store`
                : ""}
            </p>
          ) : (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              To set it up, add <code>AI_MODEL</code> and <code>AI_API_KEY</code> (OpenRouter) — or <code>AI_PROVIDER=gateway</code> —
              to the site&apos;s environment variables in Vercel, then redeploy.
            </p>
          )}
        </section>
      )}

      {error && <p className="mt-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}

      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Last {days} days</h2>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          aria-label="Period"
          className="min-h-[40px] rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-white"
        >
          {[7, 30, 90].map((d) => (
            <option key={d} value={d}>
              Last {d} days
            </option>
          ))}
        </select>
      </div>

      {figures ? (
        <>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {(
              [
                ["Help me choose", figures.choose],
                ["Use my list", figures.list],
                ["Gift notes", figures.giftNote],
              ] as const
            ).map(([title, t]) => (
              <div key={title} className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
                <p className="text-sm font-semibold text-gray-900 dark:text-white">{title}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <dt className="text-xs text-gray-500">Asked</dt>
                    <dd className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{t.asked}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Added</dt>
                    <dd className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{t.added}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Bought</dt>
                    <dd className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{t.bought}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                  {title === "Gift notes"
                    ? `${t.fallback} answered by templates`
                    : `${pct(t.added, t.asked)} added to cart · ${pct(t.bought, t.asked)} bought · ${t.fallback} rule-based`}
                  {t.medianMs ? ` · ${(t.medianMs / 1000).toFixed(1)} s typical` : ""}
                </p>
              </div>
            ))}
          </div>

          {figures.voice && (figures.voice.asked > 0 || settings?.voice) && (
            <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">Voice</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div>
                  <dt className="text-xs text-gray-500">Spoken questions</dt>
                  <dd className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{figures.voice.asked}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Answers read out</dt>
                  <dd className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{figures.voice.spoken}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Minutes heard</dt>
                  <dd className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
                    {(figures.voice.seconds / 60).toFixed(1)}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                English or Pidgin {figures.voice.languages.en ?? 0} · Hausa {figures.voice.languages.ha ?? 0} · Yorùbá{" "}
                {figures.voice.languages.yo ?? 0} · Igbo {figures.voice.languages.ig ?? 0}
                {` · ${figures.voice.errors} not understood`}
                {figures.voice.medianMs ? ` · ${(figures.voice.medianMs / 1000).toFixed(1)} s typical` : ""}
              </p>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">Asked for, but we don&apos;t stock</p>
              <p className="text-xs text-gray-500">From shoppers&apos; lists — worth considering for the item list.</p>
              {figures.notStocked.length ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {figures.notStocked.map((n) => (
                    <li key={n.name} className="flex justify-between gap-3">
                      <span className="capitalize text-gray-800 dark:text-gray-200">{n.name}</span>
                      <span className="tabular-nums text-gray-500">{n.count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-gray-500">Nothing yet.</p>
              )}
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">Most recommended</p>
              {figures.recommended.length ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {figures.recommended.map((r) => (
                    <li key={r.slug} className="flex justify-between gap-3">
                      <span className="text-gray-800 dark:text-gray-200">{r.slug}</span>
                      <span className="tabular-nums text-gray-500">{r.count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-gray-500">Nothing yet.</p>
              )}
              <p className="mt-4 text-xs text-gray-500">
                Tokens used: {figures.tokens.input.toLocaleString()} in · {figures.tokens.output.toLocaleString()} out
              </p>
            </div>
          </div>
        </>
      ) : (
        !error && <p className="mt-4 text-sm text-gray-500">Loading…</p>
      )}
    </div>
  );
}
