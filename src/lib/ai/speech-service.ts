/**
 * Who does the listening and speaking: Spitch, or our own voice server
 * (`voice-server/`, which answers the same calls). Decided by SPITCH_BASE_URL
 * alone, so the privacy page always names the service the store really uses.
 * Server-only (reads the environment); no imports, so pages can use it cheaply.
 */
export type SpeechService = "spitch" | "own";

export function speechService(): SpeechService {
  const raw = process.env.SPITCH_BASE_URL?.trim();
  if (!raw) return "spitch";
  try {
    return new URL(raw).hostname.endsWith("spitch.app") ? "spitch" : "own";
  } catch {
    return "spitch";
  }
}
