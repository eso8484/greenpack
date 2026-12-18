"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconList, IconMic, IconSparkle } from "@/components/packages/icons";
import { btnGhostOnDark } from "@/components/packages/styles";
import type { AssistantTab } from "./HelpMeChoose";
import { takeResumeVoice } from "./resume-voice";
import { useCanRecordVoice } from "./use-can-record-voice";

// The dialog (and everything it imports) loads on the first tap, never with the page.
const HelpMeChoose = dynamic(() => import("./HelpMeChoose"), { ssr: false });

/**
 * The way into the shopping assistant on /packages: "Not sure which box?" with
 * both ways in, on the header band's deep green. Rendered only when the server
 * says the assistant is on, so a switched-off assistant leaves no trace. (The
 * homepage has its own, larger way in: `HeroAssistant`.)
 */
export default function AssistantLauncher({ occasions, voice = false }: { occasions: string[]; voice?: boolean }) {
  const canSpeak = useCanRecordVoice() && voice;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<AssistantTab>("describe");
  const [byVoice, setByVoice] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const start = (which: AssistantTab, spoken = false) => {
    setTab(which);
    setByVoice(spoken);
    setOpen(true);
  };

  // Back from signing in to keep talking (?ask=voice): open the voice panel again.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !canSpeak || !takeResumeVoice()) return;
    resumed.current = true;
    start("describe", true);
  }, [canSpeak]);

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="text-sm text-ivory/75">Not sure which box?</p>
        <button type="button" onClick={() => start("describe")} className={`${btnGhostOnDark} min-h-[42px] px-5`}>
          <IconSparkle className="h-4 w-4 text-gold" /> Help me choose
        </button>
        <button type="button" onClick={() => start("list")} className={`${btnGhostOnDark} min-h-[42px] px-5`}>
          <IconList className="h-4 w-4 text-gold" /> Use my list
        </button>
        {canSpeak && (
          <button type="button" onClick={() => start("describe", true)} className={`${btnGhostOnDark} min-h-[42px] px-5`}>
            <IconMic className="h-4 w-4 text-gold" /> Say it
          </button>
        )}
      </div>
      {open && (
        <HelpMeChoose
          open={open}
          initialTab={tab}
          voice={voice}
          startWithVoice={byVoice}
          occasions={occasions}
          onClose={close}
        />
      )}
    </>
  );
}
