"use client";

import { useState } from "react";
import type { GiftNoteResponse, GiftTone } from "@/lib/ai/types";
import { IconSparkle, IconSpinner } from "@/components/packages/icons";
import { inputBase } from "@/components/packages/styles";

const TONES: { key: GiftTone; label: string }[] = [
  { key: "warm", label: "Warm" },
  { key: "formal", label: "Formal" },
  { key: "playful", label: "Playful" },
  { key: "prayerful", label: "Prayerful" },
];

/**
 * "Help me write it" under the gift note: who it's for, from whom, a tone, and a
 * detail or two → three short options to pick from. The chosen one drops into
 * the note, where the shopper can still edit it before it goes on the card.
 */
export default function GiftNoteHelper({
  packageId,
  occasion,
  onUse,
}: {
  packageId: string;
  occasion: string | null;
  onUse: (note: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [from, setFrom] = useState("");
  const [tone, setTone] = useState<GiftTone>("warm");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);

  const write = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/assistant/gift-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId, occasion: occasion ?? "", recipient, from, tone, details }),
      });
      const json = (await res.json().catch(() => null)) as { success?: boolean; error?: string; data?: GiftNoteResponse } | null;
      if (!res.ok || !json?.success || !json.data) throw new Error(json?.error || "We couldn't write that just now.");
      setNotes(json.data.notes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't write that just now.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-semibold text-forest underline-offset-4 hover:underline dark:text-gold"
      >
        <IconSparkle className="h-4 w-4" /> Help me write it
      </button>
    );
  }

  return (
    <div className="mt-2 w-full space-y-3 rounded-lg bg-white p-3 ring-1 ring-forest/10 dark:bg-forest-950 dark:ring-white/10">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input value={recipient} onChange={(e) => setRecipient(e.target.value.slice(0, 60))} placeholder="Who is it for? e.g. Aunty Ngozi" aria-label="Who is it for?" className={inputBase} />
        <input value={from} onChange={(e) => setFrom(e.target.value.slice(0, 40))} placeholder="From (optional)" aria-label="From" className={inputBase} />
      </div>
      <div role="radiogroup" aria-label="Tone" className="flex flex-wrap gap-1.5">
        {TONES.map((t) => (
          <button
            key={t.key}
            type="button"
            role="radio"
            aria-checked={tone === t.key}
            onClick={() => setTone(t.key)}
            className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold ring-1 ${
              tone === t.key
                ? "bg-forest text-ivory ring-forest dark:bg-ivory dark:text-forest-950"
                : "text-forest ring-forest/20 dark:text-ivory dark:ring-white/20"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <input
        value={details}
        onChange={(e) => setDetails(e.target.value.slice(0, 200))}
        placeholder="A detail to include (optional) — e.g. her 60th, loves gardening"
        aria-label="A detail to include"
        className={inputBase}
      />
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={write}
          disabled={busy || !recipient.trim()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-forest px-4 text-sm font-semibold text-ivory disabled:opacity-50 dark:bg-ivory dark:text-forest-950"
        >
          {busy ? <IconSpinner className="h-4 w-4" /> : <IconSparkle className="h-4 w-4" />}
          {notes.length ? "Write new options" : "Write options"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-ink-muted hover:underline dark:text-ivory/60">
          Close
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      {notes.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {notes.map((n) => (
            <li key={n} className="rounded-lg bg-ivory-50 p-3 text-sm leading-relaxed text-ink-soft ring-1 ring-forest/10 dark:bg-forest-900 dark:text-ivory/85 dark:ring-white/10">
              <p className="whitespace-pre-line">{n}</p>
              <button
                type="button"
                onClick={() => {
                  onUse(n);
                  setOpen(false);
                }}
                className="mt-2 text-sm font-semibold text-forest underline-offset-4 hover:underline dark:text-gold"
              >
                Use this
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
