/**
 * One structured call to the configured model — server-only. Every assistant
 * task goes through here, so timeouts, retries and token accounting live in one
 * place. The output is validated against a zod schema by the AI SDK; anything
 * that fails validation throws, and the caller falls back to its rule-based
 * answer rather than showing a shopper half a result.
 */
import { generateText, Output, type ModelMessage } from "ai";
import type { z } from "zod";
import type { AiConfig } from "./config";
import { languageModel } from "./model";

export interface RunResult<T> {
  output: T;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
}

export async function runStructured<T>({
  config,
  kind = "text",
  system,
  messages,
  schema,
  maxOutputTokens = 2500,
  timeoutMs,
}: {
  config: AiConfig;
  kind?: "text" | "vision";
  system: string;
  messages: ModelMessage[];
  schema: z.ZodType<T>;
  maxOutputTokens?: number;
  /** Defaults to AI_TIMEOUT_MS; photos get half as long again. */
  timeoutMs?: number;
}): Promise<RunResult<T>> {
  const { model, id } = languageModel(config, kind);
  const started = Date.now();
  const result = await generateText({
    model,
    system,
    messages,
    output: Output.object({ schema }),
    temperature: 0.3,
    // Many current models reason before answering, and those tokens count
    // against maxOutputTokens: keep it brief, and leave room for the answer.
    reasoning: "low",
    maxOutputTokens,
    maxRetries: 1,
    timeout: timeoutMs ?? (kind === "vision" ? Math.round(config.timeoutMs * 1.5) : config.timeoutMs),
  });
  return {
    output: result.output as T,
    model: id,
    inputTokens: result.usage?.inputTokens ?? null,
    outputTokens: result.usage?.outputTokens ?? null,
    latencyMs: Date.now() - started,
  };
}

/** A short, log-safe code for why a call failed — stored in the ledger. */
export function errorCode(err: unknown): string {
  if (err && typeof err === "object") {
    const e = err as { name?: string; statusCode?: number; status?: number };
    if (typeof e.statusCode === "number") return `http_${e.statusCode}`;
    if (typeof e.status === "number") return `http_${e.status}`;
    if (e.name) return e.name.replace(/^AI_/, "").slice(0, 60);
  }
  return "unknown";
}
