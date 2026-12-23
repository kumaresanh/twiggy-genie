import { createGoogle } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import type { LanguageModelV4 } from "@ai-sdk/provider";

export interface ModelKeys {
  groq?: string | undefined;
  google?: string | undefined;
}

interface ModelEntry {
  id: string;
  provider: keyof ModelKeys;
  /** US dollars for a million tokens on the paid plan. Free plans cost nothing. */
  price: { input: number; output: number };
}

/**
 * Tried in this order. Free plans have small daily limits, so the next model answers when one is
 * used up. Prices read on 23 Dec 2026 from console.groq.com/docs/models and
 * ai.google.dev/gemini-api/docs/pricing.
 */
export const MODELS: readonly ModelEntry[] = [
  { id: "openai/gpt-oss-120b", provider: "groq", price: { input: 0.33, output: 0.71 } },
  { id: "gemini-3.5-flash-lite", provider: "google", price: { input: 0.3, output: 2.5 } },
  { id: "openai/gpt-oss-20b", provider: "groq", price: { input: 0.17, output: 0.36 } },
  { id: "gemini-3.1-flash-lite", provider: "google", price: { input: 0.25, output: 1.5 } },
];

/** Models whose key is set. With no key at all, Genie answers with a plain search. */
export function availableModels(keys: ModelKeys): LanguageModelV4[] {
  const groq = keys.groq ? createGroq({ apiKey: keys.groq }) : null;
  const google = keys.google ? createGoogle({ apiKey: keys.google }) : null;
  return MODELS.flatMap(
    ({ id, provider }) => (provider === "groq" ? groq?.(id) : google?.(id)) ?? [],
  );
}

/** What these tokens cost on the paid plan, in US dollars. */
export function costOf(modelId: string, inputTokens: number, outputTokens: number): number {
  const price = MODELS.find(({ id }) => id === modelId)?.price;
  if (!price) return 0;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
