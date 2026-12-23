import {
  APICallError,
  type LanguageModelV4,
  type LanguageModelV4CallOptions,
} from "@ai-sdk/provider";

/** A longer wait means the day's allowance is used up, so the next model takes over. */
const LONGEST_WAIT_MS = 65_000;

/**
 * Waits when a free plan's limit for the minute is reached. The wait is counted, and the report
 * leaves it out of the latency, because it is a limit of the plan and not of Genie.
 */
export function patient(model: LanguageModelV4, clock: { waitedMs: number }): LanguageModelV4 {
  async function withWaits<Result>(ask: () => PromiseLike<Result>): Promise<Result> {
    while (true) {
      try {
        return await ask();
      } catch (error) {
        const seconds = APICallError.isInstance(error)
          ? Number(error.statusCode === 429 && error.responseHeaders?.["retry-after"])
          : 0;
        const waitMs = seconds * 1_000 + 250;
        if (!(seconds > 0) || waitMs > LONGEST_WAIT_MS) throw error;
        clock.waitedMs += waitMs;
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
  }
  return {
    specificationVersion: "v4",
    provider: model.provider,
    modelId: model.modelId,
    supportedUrls: model.supportedUrls,
    // The caller's own time limit would run out during a wait, so each try gets a fresh one.
    doGenerate: ({ abortSignal: _, ...options }: LanguageModelV4CallOptions) =>
      withWaits(() => model.doGenerate(options)),
    doStream: ({ abortSignal: _, ...options }: LanguageModelV4CallOptions) =>
      withWaits(() => model.doStream(options)),
  };
}
