"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { IconCamera, IconList, IconMic, IconSparkle } from "@/components/packages/icons";
import { btnPrimary, btnSecondary } from "@/components/packages/styles";
import type { AssistantTab } from "./HelpMeChoose";
import { takeResumeVoice } from "./resume-voice";
import { useCanRecordVoice } from "./use-can-record-voice";

// The dialog (and everything it imports) loads on first use, never with the page.
const HelpMeChoose = dynamic(() => import("./HelpMeChoose"), { ssr: false });

/** Fetch the dialog's code as soon as the shopper reaches for the box, so it opens without a wait. */
function preloadDialog() {
  void import("./HelpMeChoose");
}

/** One tap asks the assistant straight away. Written the way shoppers write, Pidgin included. */
const EXAMPLES: { label: string; prompt: string }[] = [
  { label: "Student living alone", prompt: "I'm a student living alone." },
  { label: "Family of 5, no beans", prompt: "We're five at home and we don't eat beans." },
  { label: "Birthday gift", prompt: "A birthday gift for my sister." },
  { label: "Na 8 of us for house", prompt: "Na 8 of us for house." },
];

type Session = { id: number; tab: AssistantTab; prompt?: string; photo?: File; voice?: boolean };


/**
 * The homepage's ask box — the shopping assistant as the first thing a visitor
 * sees. Type who you're feeding, say it (while voice is on), snap a market
 * list, or tap an example: each opens the assistant already working on it.
 * Rendered only while the assistant is on (see `AssistantHomeHero`).
 */
export default function HeroAssistant({ occasions, voice = false }: { occasions: string[]; voice?: boolean }) {
  const canSpeak = useCanRecordVoice() && voice;
  const [text, setText] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const sessions = useRef(0);
  const ids = useId();

  const start = (next: Omit<Session, "id">) => {
    sessions.current += 1;
    setSession({ ...next, id: sessions.current });
  };
  const close = useCallback(() => setSession(null), []);

  // Back from signing in to keep talking (?ask=voice): open the voice panel again.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !canSpeak || !takeResumeVoice()) return;
    resumed.current = true;
    start({ tab: "describe", voice: true });
  }, [canSpeak]);

  // Nothing typed opens the guided questions instead of doing nothing.
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const prompt = text.trim();
    start(prompt ? { tab: "describe", prompt } : { tab: "describe" });
  };

  const pill =
    "inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold text-forest transition-colors hover:bg-forest/[0.06] dark:text-ivory dark:hover:bg-white/[0.06]";

  return (
    <div
      onPointerEnter={preloadDialog}
      onFocusCapture={preloadDialog}
      onTouchStart={preloadDialog}
      className="w-full max-w-xl rounded-2xl bg-ivory-50 p-2.5 text-ink shadow-lift ring-1 ring-gold/50 sm:p-3 dark:bg-forest-900 dark:text-ivory dark:ring-gold/30"
    >
      <form
        onSubmit={submit}
        className="rounded-xl bg-white ring-1 ring-forest/15 transition-shadow focus-within:ring-2 focus-within:ring-gold/70 dark:bg-forest-950 dark:ring-white/15"
      >
        <label
          htmlFor={`${ids}-ask`}
          className="flex items-center gap-2 px-3.5 pt-3 text-[13px] font-semibold text-forest dark:text-ivory"
        >
          <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-forest text-gold">
            <IconSparkle className="h-3.5 w-3.5" />
          </span>
          Ask our AI what to get
        </label>
        <textarea
          id={`${ids}-ask`}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 400))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          enterKeyHint="send"
          placeholder="Tell us who you're feeding, e.g. “We're five at home and we don't eat beans”"
          className="block max-h-40 min-h-[3.5rem] w-full resize-none bg-transparent px-3.5 pb-1 pt-2 text-[15px] leading-relaxed text-ink placeholder:text-ink-muted/75 [field-sizing:content] focus:outline-none dark:text-ivory dark:placeholder:text-ivory/45"
        />
        <div className="flex flex-wrap items-center gap-1 px-1.5 pb-1.5 sm:gap-2">
          <input
            id={`${ids}-photo`}
            type="file"
            accept="image/*"
            className="peer sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) start({ tab: "list", photo: file });
            }}
          />
          <label htmlFor={`${ids}-photo`} className={`${pill} peer-focus-visible:ring-2 peer-focus-visible:ring-gold`}>
            <IconCamera className="h-4 w-4 text-gold-700 dark:text-gold" /> Snap your list
          </label>
          <button type="button" onClick={() => start({ tab: "list" })} className={pill}>
            <IconList className="h-4 w-4 text-gold-700 dark:text-gold" /> Paste a list
          </button>
          {/* The two ways to ask: say it, or send what's typed. */}
          <div className="mt-1 flex w-full gap-2 sm:ml-auto sm:mt-0 sm:w-auto">
            {canSpeak && (
              <button
                type="button"
                onClick={() => start({ tab: "describe", voice: true })}
                className={`${btnSecondary} shrink-0 px-5`}
              >
                <IconMic className="h-4 w-4 text-gold-700 dark:text-gold" /> Say it
              </button>
            )}
            <button type="submit" className={`${btnPrimary} flex-1 sm:flex-none`}>
              <IconSparkle className="h-4 w-4 text-gold" /> Find my box
            </button>
          </div>
        </div>
      </form>

      <div className="px-1.5 pb-1 pt-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted dark:text-ivory/55">Or try one</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <li key={ex.label}>
              <button
                type="button"
                onClick={() => {
                  setText(ex.prompt);
                  start({ tab: "describe", prompt: ex.prompt });
                }}
                className="inline-flex min-h-[44px] items-center rounded-full bg-forest/[0.06] px-4 text-[13px] font-medium text-forest ring-1 ring-forest/10 transition-colors hover:bg-forest/[0.1] hover:ring-forest/25 dark:bg-white/[0.06] dark:text-ivory dark:ring-white/10 dark:hover:bg-white/[0.1]"
              >
                {ex.label}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {session && (
        <HelpMeChoose
          key={session.id}
          open
          initialTab={session.tab}
          initialPrompt={session.prompt}
          initialPhoto={session.photo}
          voice={voice}
          startWithVoice={session.voice}
          occasions={occasions}
          onClose={close}
        />
      )}
    </div>
  );
}
