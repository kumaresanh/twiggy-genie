import type { LanguageModelV4CallOptions, LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

/** What the pretend model does in one step: say something, or call tools. */
export type Move = string | { [tool: string]: Record<string, unknown> };

const usage = {
  inputTokens: { total: 100, noCache: 100, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 10, text: 10, reasoning: 0 },
};

function chunksFor(move: Move): LanguageModelV4StreamPart[] {
  const says = typeof move === "string";
  const parts: LanguageModelV4StreamPart[] = says
    ? [
        { type: "text-start", id: "text" },
        { type: "text-delta", id: "text", delta: move },
        { type: "text-end", id: "text" },
      ]
    : Object.entries(move).map(([toolName, input], index) => ({
        type: "tool-call",
        toolCallId: `${toolName}-${index}-${crypto.randomUUID()}`,
        toolName,
        input: JSON.stringify(input),
      }));
  const reason = says ? "stop" : "tool-calls";
  return [
    { type: "stream-start", warnings: [] },
    ...parts,
    { type: "finish", usage, finishReason: { unified: reason, raw: reason } },
  ];
}

/** Plays its moves in order. It has no judgement, so whatever stays safe is safe because of code. */
export function scriptedModel() {
  const moves: Move[] = [];
  const calls: LanguageModelV4CallOptions[] = [];
  const model = new MockLanguageModelV4({
    modelId: "scripted",
    doStream: async (options) => {
      calls.push(options);
      const move = moves.shift();
      if (move === undefined) throw new Error("The model is not available.");
      return { stream: simulateReadableStream({ chunks: chunksFor(move) }) };
    },
  });
  return { model, moves, calls };
}
