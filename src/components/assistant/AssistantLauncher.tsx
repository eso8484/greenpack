"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { IconList, IconSparkle } from "@/components/packages/icons";
import { btnGhostOnDark } from "@/components/packages/styles";
import type { AssistantTab } from "./HelpMeChoose";

// The dialog (and everything it imports) loads on the first tap, never with the page.
const HelpMeChoose = dynamic(() => import("./HelpMeChoose"), { ssr: false });

/**
 * The way into the shopping assistant. Rendered only when the server says the
 * assistant is on, so a switched-off assistant leaves no trace on the page.
 *
 *   hero — one button beside the hero's calls to action (deep green ground)
 *   band — "Not sure which box?" with both ways in (deep green ground)
 */
export default function AssistantLauncher({
  variant,
  occasions,
}: {
  variant: "hero" | "band";
  occasions: string[];
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<AssistantTab>("describe");
  const close = useCallback(() => setOpen(false), []);
  const start = (which: AssistantTab) => {
    setTab(which);
    setOpen(true);
  };

  return (
    <>
      {variant === "hero" ? (
        <button type="button" onClick={() => start("describe")} className={btnGhostOnDark}>
          <IconSparkle className="h-4 w-4 text-gold" /> Help me choose
        </button>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="text-sm text-ivory/75">Not sure which box?</p>
          <button type="button" onClick={() => start("describe")} className={`${btnGhostOnDark} min-h-[42px] px-5`}>
            <IconSparkle className="h-4 w-4 text-gold" /> Help me choose
          </button>
          <button type="button" onClick={() => start("list")} className={`${btnGhostOnDark} min-h-[42px] px-5`}>
            <IconList className="h-4 w-4 text-gold" /> Use my list
          </button>
        </div>
      )}
      {open && <HelpMeChoose open={open} initialTab={tab} occasions={occasions} onClose={close} />}
    </>
  );
}
