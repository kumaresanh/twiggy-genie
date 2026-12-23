import { APICallError, type LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { simulateReadableStream, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, expect, test, vi } from "vitest";
import { withFallback } from "../../src/models/fallback.ts";

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};
const says = (text: string): LanguageModelV4StreamPart[] => [
  { type: "stream-start", warnings: [] },
  { type: "text-start", id: "1" },
  { type: "text-delta", id: "1", delta: text },
  { type: "text-end", id: "1" },
  { type: "finish", usage, finishReason: { unified: "stop", raw: "stop" } },
];

const working = (modelId: string, chunks = says(modelId)) =>
  new MockLanguageModelV4({
    modelId,
    doStream: async () => ({ stream: simulateReadableStream({ chunks }) }),
  });

const failing = (modelId: string, statusCode: number, responseHeaders = {}) =>
  new MockLanguageModelV4({
    modelId,
    doStream: async () => {
      const url = "https://model.test";
      throw new APICallError({
        message: "no",
        url,
        requestBodyValues: {},
        statusCode,
        responseHeaders,
      });
    },
  });

const ask = (model: MockLanguageModelV4 | ReturnType<typeof withFallback>) =>
  streamText({ model, prompt: "hi", maxRetries: 0, onError: () => {} }).text;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

test("the next model answers when the first is out of quota, until its wait is over", async () => {
  let now = 0;
  const first = failing("first", 429, { "retry-after": "20" });
  const model = withFallback([first, working("second")], () => now);
  expect(await ask(model)).toBe("second");
  expect(await ask(model)).toBe("second");
  expect(first.doStreamCalls).toHaveLength(1);
  now = 21_000;
  await ask(model);
  expect(first.doStreamCalls).toHaveLength(2);
});

test("an error inside a started stream also moves on, and nothing of it is shown", async () => {
  const broken = working("broken", [
    { type: "stream-start", warnings: [] },
    { type: "error", error: new Error("tool_use_failed") },
  ]);
  expect(await ask(withFallback([broken, working("second")]))).toBe("second");
});

test.each<[string, LanguageModelV4StreamPart[]]>([
  ["opening a text", [{ type: "text-start", id: "1" }]],
  ["thinking", [{ type: "reasoning-start", id: "1" }]],
  [
    "an empty word",
    [
      { type: "text-start", id: "1" },
      { type: "text-delta", id: "1", delta: " " },
    ],
  ],
])("a model that fails after %s is replaced", async (_, start) => {
  const broken = working("broken", [...start, { type: "error", error: new Error("overloaded") }]);
  expect(await ask(withFallback([broken, working("second")]))).toBe("second");
});

test("a model that hangs and ignores the abort signal is replaced", async () => {
  vi.useFakeTimers();
  const stuck = new MockLanguageModelV4({
    modelId: "stuck",
    doStream: async () => ({ stream: new ReadableStream() }),
  });
  const second = new MockLanguageModelV4({
    modelId: "second",
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          for (const part of says("second")) controller.enqueue(part);
          controller.close();
        },
      }),
    }),
  });
  const answer = ask(withFallback([stuck, second]));
  await vi.advanceTimersByTimeAsync(13_000);
  vi.useRealTimers();
  expect(await answer).toBe("second");
});

test("a silent model is skipped", async () => {
  const silent = working(
    "silent",
    says("").filter(({ type }) => type === "stream-start" || type === "finish"),
  );
  expect(await ask(withFallback([silent, working("second")]))).toBe("second");
});

test("a request one model rejects does not stop later requests to it", async () => {
  const picky = failing("picky", 400);
  const model = withFallback([picky, working("second")]);
  await ask(model);
  await ask(model);
  expect(picky.doStreamCalls).toHaveLength(2);
});

test("with every model down the caller gets one clear error", async () => {
  await expect(ask(withFallback([failing("first", 500)]))).rejects.toThrow();
  await expect(ask(withFallback([]))).rejects.toThrow();
});
