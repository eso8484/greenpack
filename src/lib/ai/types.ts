/**
 * What the assistant's routes return — client-safe types only. The browser
 * renders these; every price in them was read from the database by the server.
 */
import type { PackageCategory, PackageCustomisation } from "@/types/packages";
import type { ItemPhoto } from "@/lib/package-utils";

/** One recommended box, fully resolved and priced by the server. */
export interface AssistantPick {
  packageId: string;
  slug: string;
  name: string;
  category: PackageCategory;
  imageUrl: string | null;
  /** Photos of what the size holds (migration 029) — the card's picture until the box has a photo. */
  photos: ItemPhoto[];
  /** Lines in the size's "What's inside" — the picture's "+N more". */
  itemCount: number;
  optionId: string;
  optionLabel: string;
  multiSize: boolean;
  serves: string | null;
  boxes: number;
  /** Can it be bought right now (priced)? */
  purchasable: boolean;
  basePriceNgn: number | null;
  /** One box with the changes. */
  boxPriceNgn: number | null;
  /** boxPriceNgn × boxes. */
  totalNgn: number | null;
  reasons: string[];
  customisation: PackageCustomisation | null;
  /** Changes we couldn't make — "Honey isn't priced yet". */
  notApplied: string[];
  budgetNote: string | null;
}

export interface ChooseResponse {
  requestId: string | null;
  reply: string;
  followUp: string | null;
  pick: AssistantPick | null;
  usedFallback: boolean;
}

export interface ListMatchResponse {
  requestId: string | null;
  usedFallback: boolean;
  /** How many list lines were read. */
  readCount: number;
  summary: string;
  pick: AssistantPick | null;
  /** List items the recommended box already holds. */
  covered: string[];
  /** List items added to the box (priced, stocked). */
  added: string[];
  /** List items we stock but can't add yet (not priced). */
  comingSoon: string[];
  /** List items we don't stock. */
  notStocked: string[];
  alternatives: { slug: string; name: string; optionLabel: string; multiSize: boolean; covered: number }[];
}

export type GiftTone = "warm" | "formal" | "playful" | "prayerful";

export interface GiftNoteResponse {
  requestId: string | null;
  usedFallback: boolean;
  notes: string[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}
