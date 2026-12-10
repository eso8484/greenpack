/**
 * The hand-over from the assistant to a package page: "Look over this box"
 * leaves the suggested size and changes in sessionStorage and opens
 * /packages/<slug>?draft=1, which picks them up once. Client-safe; a tiny module
 * on purpose, so neither side has to import the other.
 */
export const ASSISTANT_DRAFT_KEY = "gpd:assistant-draft";

export interface AssistantDraft {
  packageId: string;
  optionId: string;
  changes: { itemId: string; units: number }[];
  aiRequestId?: string;
}
