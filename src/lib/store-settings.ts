/**
 * The owner's storefront switches (table `store_settings`, migration 027) —
 * server-only.
 *
 *   customisation_enabled  customers may change what is in a package
 *   assistant_enabled      the shopping assistant ("Help me choose", "Use my
 *                          list", gift notes) is offered — and only when a
 *                          model is also configured (src/lib/ai/config.ts)
 *
 * Same two properties as the category switch (src/lib/catalog-visibility.ts):
 * it **fails closed** — an unreadable table turns both features off rather than
 * on — and answers are cached per instance for 30 s, cleared on the instance
 * that served an admin change, so a flip lands everywhere within a minute.
 */
import { createPublicClient, SUPABASE_CONFIGURED } from "@/lib/supabase/public";

export interface StoreSettings {
  customisationEnabled: boolean;
  assistantEnabled: boolean;
}

export type StoreSettingKey = "customisation_enabled" | "assistant_enabled";

const KEY_TO_FIELD: Record<StoreSettingKey, keyof StoreSettings> = {
  customisation_enabled: "customisationEnabled",
  assistant_enabled: "assistantEnabled",
};

/** The seeded defaults — what a fresh database says. */
export const SETTING_DEFAULTS: StoreSettings = { customisationEnabled: true, assistantEnabled: false };
/** Unreadable table (migration 027 not applied, Supabase down): both off. */
const FAIL_CLOSED: StoreSettings = { customisationEnabled: false, assistantEnabled: false };

const TTL_MS = 30_000;
let cache: { value: StoreSettings; at: number } | null = null;

export async function getStoreSettings(): Promise<StoreSettings> {
  if (!SUPABASE_CONFIGURED) return SETTING_DEFAULTS;
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;

  let value: StoreSettings;
  try {
    const { data, error } = await createPublicClient().from("store_settings").select("key, value");
    if (error) throw error;
    value = { ...SETTING_DEFAULTS };
    for (const row of (data ?? []) as { key: string; value: unknown }[]) {
      const field = KEY_TO_FIELD[row.key as StoreSettingKey];
      if (field) value[field] = row.value === true;
    }
  } catch (err) {
    console.error(
      "[store-settings] store_settings unreadable — customisation and the assistant are off. Is migration 027 applied?",
      err
    );
    value = FAIL_CLOSED;
  }
  cache = { value, at: Date.now() };
  return value;
}

/** Drop this instance's cached answer — called after an admin change. */
export function invalidateStoreSettings(): void {
  cache = null;
}

export function isStoreSettingKey(key: string): key is StoreSettingKey {
  return key in KEY_TO_FIELD;
}
