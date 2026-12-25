import {
  APICallError,
  type LanguageModelV4,
  type LanguageModelV4CallOptions,
  type LanguageModelV4StreamPart,
} from "@ai-sdk/provider";

/** A model that has not started to answer by now is skipped. */
const FIRST_WORD_MS = 12_000;
const MINUTE_MS = 60_000;
const LONGEST_REST_MS = 15 * MINUTE_MS;

class NoModelAvailable extends Error {
  constructor(cause?: unknown) {
    super("No model could answer.", { cause });
    this.name = "NoModelAvailable";
  }
}

/** How long to leave a model alone after this error. A refused prompt says nothing about the next. */
function restAfter(error: unknown): number {
  // Vercel's gateway has its own errors, with the same status codes.
  const { statusCode } = Object(error) as { statusCode?: number };
  if (statusCode === 429) {
    const headers = APICallError.isInstance(error) ? error.responseHeaders : undefined;
    const seconds = Number(headers?.["retry-after"]);
    return Math.min(seconds > 0 ? seconds * 1_000 : MINUTE_MS, LONGEST_REST_MS);
  }
  // No login, no credit, not allowed: none of these is over in a minute.
  if (statusCode && statusCode >= 401 && statusCode <= 403) return LONGEST_REST_MS;
  return statusCode === 400 ? 0 : MINUTE_MS / 2;
}

/** Only words and tool calls reach the user. Until then another model can still take over. */
const isAnswer = (part: LanguageModelV4StreamPart) =>
  part.type === "text-delta" ? part.delta.trim() !== "" : part.type.startsWith("tool-");

/** Some providers ignore the abort signal, so waiting for them has to end by itself. */
function unless<Result>(signal: AbortSignal, waiting: PromiseLike<Result>): Promise<Result> {
  const { promise, reject } = Promise.withResolvers<never>();
  const stop = () => reject(signal.reason);
  if (signal.aborted) stop();
  signal.addEventListener("abort", stop, { once: true });
  return Promise.race([waiting, promise]).finally(() => signal.removeEventListener("abort", stop));
}

/** Waits for real output, because some failures only appear after a stream has started. */
async function startStream(model: LanguageModelV4, options: LanguageModelV4CallOptions) {
  const slow = new AbortController();
  const timer = setTimeout(() => slow.abort(new Error(`${model.modelId} is slow.`)), FIRST_WORD_MS);
  const signals = [slow.signal, options.abortSignal].filter((signal) => signal !== undefined);
  const abortSignal = AbortSignal.any(signals);
  let reader: ReadableStreamDefaultReader<LanguageModelV4StreamPart> | undefined;
  try {
    const result = await unless(abortSignal, model.doStream({ ...options, abortSignal }));
    const open = result.stream.getReader();
    reader = open;
    const held: LanguageModelV4StreamPart[] = [];
    while (true) {
      const { done, value } = await unless(abortSignal, open.read());
      if (done || value.type === "finish") throw new Error(`${model.modelId} said nothing.`);
      if (value.type === "error") throw value.error;
      held.push(value);
      if (isAnswer(value)) break;
    }
    const stream = new ReadableStream<LanguageModelV4StreamPart>({
      start: (controller) => {
        for (const part of held) controller.enqueue(part);
        // Not every provider says which model answered, and costs differ per model.
        controller.enqueue({ type: "response-metadata", modelId: model.modelId });
      },
      pull: async (controller) => {
        const { done, value } = await open.read();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      cancel: (reason) => open.cancel(reason),
    });
    return { ...result, stream };
  } catch (error) {
    reader?.cancel(error).catch(() => {});
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** One model made of several. Each request goes to the first one that is not resting and answers. */
export function withFallback(
  models: readonly LanguageModelV4[],
  now: () => number = Date.now,
): LanguageModelV4 {
  const restingUntil = new Map<LanguageModelV4, number>();

  async function firstToAnswer<Result>(
    options: LanguageModelV4CallOptions,
    ask: (model: LanguageModelV4) => PromiseLike<Result>,
  ): Promise<Result> {
    let lastError: unknown;
    for (const model of models) {
      if ((restingUntil.get(model) ?? 0) > now()) continue;
      try {
        return await ask(model);
      } catch (error) {
        if (options.abortSignal?.aborted) throw error;
        lastError = error;
        restingUntil.set(model, now() + restAfter(error));
        console.warn(
          `Model ${model.modelId} failed:`,
          error instanceof Error ? error.message : error,
        );
      }
    }
    throw new NoModelAvailable(lastError);
  }

  return {
    specificationVersion: "v4",
    provider: "twiggy",
    modelId: "fallback",
    supportedUrls: {},
    doGenerate: (options) => firstToAnswer(options, (model) => model.doGenerate(options)),
    doStream: (options) => firstToAnswer(options, (model) => startStream(model, options)),
  };
}
