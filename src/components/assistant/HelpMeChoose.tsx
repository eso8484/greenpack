"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ChatTurn, ChooseResponse, ListMatchResponse } from "@/lib/ai/types";
import PickCard from "./PickCard";
import {
  IconCamera,
  IconClose,
  IconList,
  IconMinus,
  IconPlus,
  IconSparkle,
  IconSpinner,
  IconUser,
} from "@/components/packages/icons";
import { btnPrimary, inputBase } from "@/components/packages/styles";

export type AssistantTab = "describe" | "list";
type Who = "student" | "household" | "gift";

/** Long edge, in pixels, a list photo is shrunk to before it is sent. */
const PHOTO_EDGE = 1600;

/** Shrink a phone photo to a JPEG the server and the model can handle. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("unreadable"));
      el.src = url;
    });
    const scale = Math.min(1, PHOTO_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("unreadable"))), "image/jpeg", 0.85)
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as { success?: boolean; error?: string; data?: T } | null;
  if (!res.ok || !json?.success || !json.data) throw new Error(json?.error || "Something went wrong. Please try again.");
  return json.data;
}

/**
 * "Help me choose" — the shopping assistant, in one dialog with two ways in:
 * describe your home in a few taps and your own words, or bring the list you
 * already wrote (typed, or a photo). Both end in one priced box you can add to
 * the cart or open to look over. Bottom sheet on phones, centred on desktop.
 */
export default function HelpMeChoose({
  open,
  initialTab = "describe",
  occasions,
  onClose,
}: {
  open: boolean;
  initialTab?: AssistantTab;
  occasions: string[];
  onClose: () => void;
}) {
  const [tab, setTab] = useState<AssistantTab>(initialTab);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  // Focus in, Escape out, page behind doesn't scroll, focus returns on close.
  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      lastFocus.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  // Portalled to <body>: the hero animates with a transform, and a transformed
  // ancestor would trap a `fixed` dialog inside it (clipped, no backdrop).
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center md:items-center md:p-6">
      <div aria-hidden className="absolute inset-0 bg-forest-950/55 backdrop-blur-[2px] animate-fade" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-ivory shadow-lift animate-rise dark:bg-forest-950 md:max-h-[86vh] md:max-w-2xl md:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 bg-forest px-5 pb-4 pt-5 text-ivory md:px-6">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              <IconSparkle className="h-4 w-4" /> Shopping assistant
            </p>
            <h2 id={titleId} className="mt-1.5 font-display text-2xl leading-tight md:text-[1.75rem]">
              Let&apos;s find your box
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-ivory/80 hover:bg-white/10 hover:text-ivory"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>
        <div aria-hidden className="h-px bg-gradient-to-r from-transparent via-gold to-transparent" />

        {/* Tabs */}
        <div role="tablist" aria-label="How would you like to start?" className="grid grid-cols-2 gap-1 border-b border-forest/10 bg-ivory px-3 pt-3 dark:border-white/10 dark:bg-forest-950">
          {(
            [
              ["describe", "Describe your home", "Your home", IconUser],
              ["list", "Use my list", "Your list", IconList],
            ] as const
          ).map(([key, label, short, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`${titleId}-tab-${key}`}
              aria-selected={tab === key}
              aria-controls={`${titleId}-panel-${key}`}
              onClick={() => setTab(key)}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-t-lg border-b-2 px-3 text-sm font-semibold transition-colors ${
                tab === key
                  ? "border-gold-600 text-forest dark:border-gold dark:text-ivory"
                  : "border-transparent text-ink-muted hover:text-forest dark:text-ivory/60 dark:hover:text-ivory"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 md:px-6">
          <div role="tabpanel" id={`${titleId}-panel-describe`} aria-labelledby={`${titleId}-tab-describe`} hidden={tab !== "describe"}>
            <DescribePanel occasions={occasions} onDone={onClose} />
          </div>
          <div role="tabpanel" id={`${titleId}-panel-list`} aria-labelledby={`${titleId}-tab-list`} hidden={tab !== "list"}>
            <ListPanel onDone={onClose} />
          </div>
        </div>

        <p className="border-t border-forest/10 px-5 py-3 text-[11px] leading-relaxed text-ink-muted dark:border-white/10 dark:text-ivory/50 md:px-6">
          Suggestions are made by AI from our real packages. Prices and contents always come from our store — please
          look them over before you buy.
        </p>
      </div>
    </div>,
    document.body
  );
}

function Counter({
  label,
  value,
  min = 1,
  max = 20,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-sm font-semibold text-forest dark:text-ivory">{label}</span>
      <div role="group" aria-label={label} className="inline-flex items-center rounded-full ring-1 ring-forest/15 dark:ring-white/15">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label="Fewer"
          className="grid h-11 w-11 place-items-center rounded-full text-forest disabled:opacity-35 dark:text-ivory"
        >
          <IconMinus className="h-4 w-4" />
        </button>
        <span className="w-8 text-center text-sm font-semibold tabular-nums text-forest dark:text-ivory" aria-live="polite">
          {value === 0 ? "—" : value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label="More"
          className="grid h-11 w-11 place-items-center rounded-full text-forest disabled:opacity-35 dark:text-ivory"
        >
          <IconPlus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function DescribePanel({ occasions, onDone }: { occasions: string[]; onDone: () => void }) {
  const [who, setWho] = useState<Who | null>(null);
  const [people, setPeople] = useState(4);
  const [occasion, setOccasion] = useState<string | null>(null);
  const [budget, setBudget] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ChooseResponse | null>(null);
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [answer, setAnswer] = useState("");

  const ask = async (nextHistory: ChatTurn[]) => {
    setBusy(true);
    setError(null);
    try {
      const data = await postJson<ChooseResponse>("/api/assistant/choose", {
        who,
        people: who === "gift" ? null : people,
        occasion: who === "gift" ? occasion : null,
        budget: Number(budget.replace(/[^\d]/g, "")) || null,
        notes,
        history: nextHistory,
      });
      setResult(data);
      setHistory(nextHistory);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const followUp = async () => {
    if (!result || !answer.trim()) return;
    const turns: ChatTurn[] = [
      ...history,
      { role: "assistant" as const, text: [result.reply, result.followUp].filter(Boolean).join(" ") },
      { role: "user" as const, text: answer.trim() },
    ].slice(-8);
    setAnswer("");
    await ask(turns);
  };

  const choices: { key: Who; title: string; hint: string }[] = [
    { key: "student", title: "For me — I'm a student", hint: "Living alone or sharing" },
    { key: "household", title: "For my household", hint: "Family or flatmates, for the month" },
    { key: "gift", title: "A gift", hint: "Birthday, wedding, festive, thank you" },
  ];

  return (
    <div className="space-y-6">
      {!result && (
        <>
          <fieldset>
            <legend className="mb-3 text-sm font-semibold text-forest dark:text-ivory">Who is it for?</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {choices.map((c, i) => (
                <label
                  key={c.key}
                  className={`flex min-h-[64px] cursor-pointer flex-col justify-center rounded-xl px-4 py-3 ring-1 transition-colors focus-within:ring-2 focus-within:ring-gold ${
                    who === c.key
                      ? "bg-forest text-ivory ring-forest dark:bg-ivory dark:text-forest-950 dark:ring-ivory"
                      : "bg-white text-forest ring-forest/15 hover:ring-forest/35 dark:bg-forest-900 dark:text-ivory dark:ring-white/15"
                  }`}
                >
                  <input
                    type="radio"
                    name="who"
                    value={c.key}
                    checked={who === c.key}
                    onChange={() => {
                      setWho(c.key);
                      if (c.key === "student") setPeople(1);
                      if (c.key === "household") setPeople(4);
                    }}
                    className="sr-only"
                    data-autofocus={i === 0 ? true : undefined}
                  />
                  <span className="text-sm font-semibold">{c.title}</span>
                  <span className={`text-xs ${who === c.key ? "opacity-80" : "text-ink-muted dark:text-ivory/55"}`}>{c.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {who === "student" && (
            <Counter label="How many students share it?" value={people} max={6} onChange={setPeople} />
          )}
          {who === "household" && <Counter label="How many people eat at home?" value={people} max={20} onChange={setPeople} />}
          {who === "gift" && occasions.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-forest dark:text-ivory">What&apos;s the occasion?</legend>
              <div className="flex flex-wrap gap-2">
                {occasions.map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={occasion === o}
                    onClick={() => setOccasion(o)}
                    className={`min-h-[40px] rounded-full px-4 text-sm font-medium ring-1 transition-colors ${
                      occasion === o
                        ? "bg-forest text-ivory ring-forest dark:bg-ivory dark:text-forest-950"
                        : "text-forest ring-forest/20 hover:ring-forest/40 dark:text-ivory dark:ring-white/20"
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[12rem_1fr]">
            <div>
              <label htmlFor="assistant-budget" className="mb-1.5 block text-sm font-semibold text-forest dark:text-ivory">
                Budget <span className="font-normal text-ink-muted dark:text-ivory/55">(optional)</span>
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-muted">₦</span>
                <input
                  id="assistant-budget"
                  inputMode="numeric"
                  value={budget}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, "").slice(0, 8);
                    setBudget(digits ? Number(digits).toLocaleString("en-NG") : "");
                  }}
                  placeholder="60,000"
                  className={`${inputBase} pl-8`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="assistant-notes" className="mb-1.5 block text-sm font-semibold text-forest dark:text-ivory">
                Anything else?
              </label>
              <textarea
                id="assistant-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value.slice(0, 400))}
                rows={2}
                placeholder="e.g. We don't eat beans, and we cook a lot of rice."
                className={`${inputBase} min-h-[44px] resize-none py-2.5`}
              />
            </div>
          </div>

          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</p>}

          <button
            type="button"
            onClick={() => ask([])}
            disabled={busy || (!who && !notes.trim())}
            className={`${btnPrimary} w-full min-h-[52px] text-base`}
          >
            {busy ? (
              <>
                <IconSpinner className="h-4 w-4" /> Thinking…
              </>
            ) : (
              <>
                <IconSparkle className="h-4 w-4" /> Find my box
              </>
            )}
          </button>
        </>
      )}

      {result && (
        <div className="space-y-4" aria-live="polite">
          <div className="flex gap-3">
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-forest text-gold">
              <IconSparkle className="h-4 w-4" />
            </span>
            <div className="rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-[15px] leading-relaxed text-ink-soft ring-1 ring-forest/10 dark:bg-forest-900 dark:text-ivory/85 dark:ring-white/10">
              <p>{result.reply}</p>
              {result.followUp && <p className="mt-2 font-medium text-forest dark:text-ivory">{result.followUp}</p>}
            </div>
          </div>

          {result.pick && <PickCard pick={result.pick} requestId={result.requestId} onDone={onDone} />}

          <div className="rounded-xl bg-white p-3 ring-1 ring-forest/10 dark:bg-forest-900 dark:ring-white/10">
            <label htmlFor="assistant-reply" className="mb-1.5 block text-sm font-semibold text-forest dark:text-ivory">
              {result.followUp ? "Your answer" : "Want to change something?"}
            </label>
            <div className="flex gap-2">
              <input
                id="assistant-reply"
                value={answer}
                onChange={(e) => setAnswer(e.target.value.slice(0, 600))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void followUp();
                  }
                }}
                placeholder={result.followUp ? "Type your answer" : "e.g. Make it cheaper, or no fish please"}
                className={inputBase}
              />
              <button type="button" onClick={followUp} disabled={busy || !answer.trim()} className={`${btnPrimary} shrink-0 px-5`}>
                {busy ? <IconSpinner className="h-4 w-4" /> : "Send"}
              </button>
            </div>
            {error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
          </div>

          <button
            type="button"
            onClick={() => {
              setResult(null);
              setHistory([]);
              setError(null);
            }}
            className="text-sm font-medium text-ink-muted underline-offset-4 hover:text-forest hover:underline dark:text-ivory/60"
          >
            Start over
          </button>
        </div>
      )}
    </div>
  );
}

function ListPanel({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null);
  const [people, setPeople] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ListMatchResponse | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => (photo ? URL.revokeObjectURL(photo.preview) : undefined), [photo]);

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const blob = await shrinkPhoto(file);
      setPhoto({ blob, preview: URL.createObjectURL(blob) });
    } catch {
      setError("We couldn't open that photo. Try another one, or type your list.");
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      if (text.trim()) form.set("text", text.trim());
      if (photo) form.set("photo", photo.blob, "list.jpg");
      if (people) form.set("people", String(people));
      const res = await fetch("/api/assistant/list", { method: "POST", body: form });
      const json = (await res.json().catch(() => null)) as { success?: boolean; error?: string; data?: ListMatchResponse } | null;
      if (!res.ok || !json?.success || !json.data) throw new Error(json?.error || "We couldn't read that list.");
      setResult(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't read that list.");
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="space-y-4" aria-live="polite">
        <p className="text-[15px] leading-relaxed text-ink-soft dark:text-ivory/85">{result.summary}</p>
        {result.pick && <PickCard pick={result.pick} requestId={result.requestId} onDone={onDone} />}
        <ListGroup title="Already in the box" items={result.covered} />
        <ListGroup title="Added for you" items={result.added} />
        <ListGroup title="We stock these, prices coming soon" items={result.comingSoon} muted />
        <ListGroup title="Not in our range yet" items={result.notStocked} muted />
        {result.alternatives.length > 0 && (
          <p className="text-sm text-ink-muted dark:text-ivory/60">
            Also close:{" "}
            {result.alternatives
              .map((a) => `${a.name}${a.multiSize ? ` (${a.optionLabel})` : ""} — ${a.covered} of your items`)
              .join(" · ")}
          </p>
        )}
        <button
          type="button"
          onClick={() => setResult(null)}
          className="text-sm font-medium text-ink-muted underline-offset-4 hover:text-forest hover:underline dark:text-ivory/60"
        >
          Try another list
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="assistant-list" className="mb-1.5 block text-sm font-semibold text-forest dark:text-ivory">
          Type or paste your list
        </label>
        <textarea
          id="assistant-list"
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 3000))}
          rows={6}
          placeholder={"e.g.\nrice 25kg\n2 paint garri\nororo 3 litres\nIndomie 1 carton\ntomatoes, pepper, onions"}
          className={`${inputBase} resize-y py-3 leading-relaxed`}
          data-autofocus
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          id="assistant-photo"
          onChange={(e) => void pickPhoto(e.target.files?.[0])}
        />
        <label
          htmlFor="assistant-photo"
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-forest/20 px-5 text-sm font-semibold text-forest hover:bg-forest/[0.04] dark:border-ivory/25 dark:text-ivory"
        >
          <IconCamera className="h-4 w-4" /> {photo ? "Change photo" : "Add a photo of your list"}
        </label>
        {photo && (
          <span className="inline-flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.preview} alt="Your list" className="h-12 w-12 rounded-md object-cover ring-1 ring-forest/15" />
            <button
              type="button"
              onClick={() => {
                setPhoto(null);
                if (fileRef.current) fileRef.current.value = "";
              }}
              className="text-sm text-ink-muted underline-offset-4 hover:underline"
            >
              Remove
            </button>
          </span>
        )}
      </div>

      <Counter label="How many people? (optional)" value={people ?? 0} min={0} max={20} onChange={(n) => setPeople(n || null)} />

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</p>}

      <button
        type="button"
        onClick={submit}
        disabled={busy || (!text.trim() && !photo)}
        className={`${btnPrimary} w-full min-h-[52px] text-base`}
      >
        {busy ? (
          <>
            <IconSpinner className="h-4 w-4" /> Reading your list…
          </>
        ) : (
          <>
            <IconSparkle className="h-4 w-4" /> Match my list
          </>
        )}
      </button>
      <p className="text-xs text-ink-muted dark:text-ivory/55">
        Your photo is read once to find the items and is not stored.
      </p>
    </div>
  );
}

function ListGroup({ title, items, muted = false }: { title: string; items: string[]; muted?: boolean }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted dark:text-ivory/55">
        {title} · {items.length}
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((name) => (
          <li
            key={name}
            className={`rounded-full px-3 py-1 text-xs ${
              muted
                ? "bg-ink/[0.04] text-ink-muted dark:bg-white/[0.05] dark:text-ivory/55"
                : "bg-forest/[0.07] text-forest dark:bg-ivory/[0.08] dark:text-ivory"
            }`}
          >
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}
