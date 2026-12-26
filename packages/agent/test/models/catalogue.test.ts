import { expect, test } from "vitest";
import { availableModels, costOf } from "../../src/models/catalogue.ts";

const idsFor = (env: Record<string, string>) => availableModels(env).map(({ modelId }) => modelId);

test("without a key or Vercel there is no model, also when a key is left empty", () => {
  expect(idsFor({})).toEqual([]);
  expect(idsFor({ ANTHROPIC_API_KEY: "", GROQ_API_KEY: "" })).toEqual([]);
});

test("on Vercel, Claude is there without any key", () => {
  expect(idsFor({ VERCEL: "1" })).toEqual(["anthropic/claude-haiku-5.5"]);
});

test("Claude comes first, and the free models take over after it", () => {
  const ids = idsFor({ ANTHROPIC_API_KEY: "a", GROQ_API_KEY: "b" });
  expect(ids).toEqual([
    "claude-haiku-5-5",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
  ]);
  expect(costOf("claude-haiku-5-5", 1_000_000, 1_000_000)).toBeCloseTo(0.6);
});
