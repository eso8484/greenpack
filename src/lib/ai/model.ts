/**
 * The one place a model is constructed — server-only. Everything else asks for
 * "the text model" or "the vision model" and never names a provider.
 */
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { siteUrl } from "@/lib/hosts";
import type { AiConfig } from "./config";

export function languageModel(config: AiConfig, kind: "text" | "vision"): { model: LanguageModel; id: string } {
  const id = kind === "vision" ? config.visionModel : config.model;

  if (config.provider === "gateway") {
    // A plain "provider/model" string resolves through the AI SDK's default
    // provider, the Vercel AI Gateway.
    return { model: id, id };
  }

  const provider = createOpenAICompatible({
    name: "assistant",
    apiKey: config.apiKey ?? undefined,
    baseURL: config.baseUrl,
    // OpenRouter's attribution headers; harmless for other compatible APIs.
    headers: { "HTTP-Referer": siteUrl("/"), "X-Title": "Green Pack Delight" },
    supportsStructuredOutputs: config.jsonSchema,
  });
  return { model: provider(id), id };
}
