/**
 * The languages a shopper can speak to the assistant in — client-safe.
 *
 * The codes are the ISO 639-1 codes Spitch takes. Nigerian Pidgin goes in as
 * English: its words are English words, and the assistant already reads and
 * answers Pidgin (see the Pidgin scenario in scripts/assistant-evals.mjs).
 * Hausa, Yorùbá and Igbo are translated into English for the assistant, and
 * its spoken reply is translated back.
 */
export const VOICE_LANGUAGES = [
  { code: "en", label: "English or Pidgin", short: "English" },
  { code: "ha", label: "Hausa", short: "Hausa" },
  { code: "yo", label: "Yorùbá", short: "Yorùbá" },
  { code: "ig", label: "Igbo", short: "Igbo" },
] as const;

export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]["code"];

export const VOICE_LANGUAGE_CODES = VOICE_LANGUAGES.map((l) => l.code) as [VoiceLanguage, ...VoiceLanguage[]];

export function isVoiceLanguage(value: unknown): value is VoiceLanguage {
  return typeof value === "string" && (VOICE_LANGUAGE_CODES as string[]).includes(value);
}

export function voiceLanguageLabel(code: VoiceLanguage): string {
  return VOICE_LANGUAGES.find((l) => l.code === code)?.label ?? code;
}

/** The longest clip a shopper can record. The browser stops at this; the server allows a little over. */
export const VOICE_MAX_SECONDS = 30;
