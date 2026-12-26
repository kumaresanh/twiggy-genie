import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import { createGateway } from "ai";

type Environment = Readonly<Record<string, string | undefined>>;
type Provider = (modelId: string) => LanguageModelV4;

/** Each provider is used only when its key is set. */
const PROVIDERS = {
  anthropic: (env: Environment): Provider | null =>
    env.ANTHROPIC_API_KEY ? createAnthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null,
  /** Vercel's AI Gateway. On Vercel the site itself is the login, so it needs no key there. */
  gateway: (env: Environment): Provider | null =>
    env.AI_GATEWAY_API_KEY || env.VERCEL ? createGateway() : null,
  groq: (env: Environment): Provider | null =>
    env.GROQ_API_KEY ? createGroq({ apiKey: env.GROQ_API_KEY }) : null,
  google: (env: Environment): Provider | null =>
    env.GOOGLE_GENERATIVE_AI_API_KEY
      ? createGoogle({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY })
      : null,
};

interface ModelEntry {
  id: string;
  provider: keyof typeof PROVIDERS;
  /** US dollars for a million tokens on the paid plan. Free plans cost nothing. */
  price: { input: number; output: number };
}

/**
 * Tried in this order. The next model answers when one is used up or away. On Groq's free plan
 * each model has its own limit, so one more model means more answers. Prices read on 25 and
 * 26 Dec 2026 from vercel.com/ai-gateway/models and console.groq.com/docs/models, and on
 * 23 Dec 2026 from ai.google.dev/gemini-api/docs/pricing.
 */
const MODELS: readonly ModelEntry[] = [
  { id: "claude-haiku-5-5", provider: "anthropic", price: { input: 0.1, output: 0.5 } },
  { id: "anthropic/claude-haiku-5.5", provider: "gateway", price: { input: 0.1, output: 0.5 } },
  { id: "openai/gpt-oss-120b", provider: "groq", price: { input: 0.33, output: 0.71 } },
  { id: "gemini-3.5-flash-lite", provider: "google", price: { input: 0.3, output: 2.5 } },
  { id: "openai/gpt-oss-20b", provider: "groq", price: { input: 0.17, output: 0.36 } },
  { id: "qwen/qwen3.8-27b", provider: "groq", price: { input: 0.8, output: 4 } },
  { id: "gemini-3.1-flash-lite", provider: "google", price: { input: 0.25, output: 1.5 } },
];

/** Models that can be reached from here. With none at all, code answers alone. */
export function availableModels(env: Environment): LanguageModelV4[] {
  const open = {
    anthropic: PROVIDERS.anthropic(env),
    gateway: PROVIDERS.gateway(env),
    groq: PROVIDERS.groq(env),
    google: PROVIDERS.google(env),
  };
  return MODELS.flatMap(({ id, provider }) => open[provider]?.(id) ?? []);
}

/** What these tokens cost on the paid plan, in US dollars. */
export function costOf(modelId: string, inputTokens: number, outputTokens: number): number {
  const price = MODELS.find(({ id }) => id === modelId)?.price;
  if (!price) return 0;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
