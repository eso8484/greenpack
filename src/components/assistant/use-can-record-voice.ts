"use client";

import { useSyncExternalStore } from "react";
import { canRecordVoice } from "@/lib/record-voice";

const subscribe = () => () => {};

/**
 * Can this browser record a voice clip? Assumed yes on the server and during
 * hydration, so the "Say it" button is in the page from the first paint rather
 * than popping in afterwards and pushing its neighbours along; nearly every
 * browser can. The rare one that can't (no MediaRecorder, or not https) drops
 * the button once the page is live.
 */
export function useCanRecordVoice(): boolean {
  return useSyncExternalStore(subscribe, canRecordVoice, () => true);
}
