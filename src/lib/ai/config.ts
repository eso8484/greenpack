/**
 * The shopping assistant's model configuration — server-only.
 *
 * One AI layer for every assistant feature, provider-neutral by design so the
 * credits the business wins (a cloud's startup programme, a model provider's)
 * plug in as configuration rather than code:
 *
 *   AI_PROVIDER         "openrouter" (default) — any OpenAI-compatible API at
 *                       AI_BASE_URL with AI_API_KEY; or "gateway" — the Vercel
 *                       AI Gateway (AI_GATEWAY_API_KEY, or the deployment's
 *                       OIDC token on Vercel).
 *   AI_MODEL            the model id for text tasks. **No default**: a wrong
 *                       guess either fails or bills at a rate nobody chose (the
 *                       lesson of the dormant shop-image feature).
 *   AI_VISION_MODEL     for reading photographed lists; defaults to AI_MODEL.
 *   AI_JSON_SCHEMA      "off" for models that only do plain JSON mode.
 *   AI_TIMEOUT_MS       how long a shopper waits for the model before the
 *                       rule-based answer steps in (default 35000; photos get
 *                       half as long again).
 *   AI_DAILY_LIMIT      calls per person per task per 24 h (default 20).
 *   AI_GLOBAL_DAILY_LIMIT  all calls per 24 h (default 2000) — the cost ceiling.
 *
 * The assistant is *available* only when it is configured here AND the owner's
 * switch (store_settings.assistant_enabled) is on — see `assistantAvailable()`.
 */
import { getStoreSettings } from "@/lib/store-settings";

export type AiProviderName = "openrouter" | "gateway";

export interface AiConfig {
  provider: AiProviderName;
  model: string;
  visionModel: string;
  apiKey: string | null;
  baseUrl: string;
  jsonSchema: boolean;
  timeoutMs: number;
  dailyLimit: number;
  globalDailyLimit: number;
}

function intEnv(name: string, fallback: number, max: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}

/** The configuration, or `null` when the assistant cannot run at all. */
export function aiConfig(): AiConfig | null {
  const provider: AiProviderName = process.env.AI_PROVIDER?.trim().toLowerCase() === "gateway" ? "gateway" : "openrouter";
  const model = process.env.AI_MODEL?.trim();
  if (!model) return null;

  const apiKey = process.env.AI_API_KEY?.trim() || null;
  if (provider === "openrouter" && !apiKey) return null;
  if (provider === "gateway" && !process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) return null;

  return {
    provider,
    model,
    visionModel: process.env.AI_VISION_MODEL?.trim() || model,
    apiKey,
    baseUrl: process.env.AI_BASE_URL?.trim() || "https://openrouter.ai/api/v1",
    jsonSchema: process.env.AI_JSON_SCHEMA?.trim().toLowerCase() !== "off",
    timeoutMs: intEnv("AI_TIMEOUT_MS", 35_000, 180_000),
    dailyLimit: intEnv("AI_DAILY_LIMIT", 20, 500),
    globalDailyLimit: intEnv("AI_GLOBAL_DAILY_LIMIT", 2000, 1_000_000),
  };
}

export type AssistantState =
  | { available: true; config: AiConfig }
  | { available: false; reason: "switched_off" | "not_configured" };

/** Is the assistant on, right now, for shoppers? */
export async function assistantState(): Promise<AssistantState> {
  const config = aiConfig();
  if (!config) return { available: false, reason: "not_configured" };
  const settings = await getStoreSettings();
  if (!settings.assistantEnabled) return { available: false, reason: "switched_off" };
  return { available: true, config };
}

export async function assistantAvailable(): Promise<boolean> {
  return (await assistantState()).available;
}
