import type { LanguageModelV4 } from "@ai-sdk/provider";
import { languageOf, type Weather } from "@twiggy/core";
import { createUIMessageStream, generateId } from "ai";
import { declinePreview, placeOrder } from "./actions/checkout.ts";
import { type Work, write } from "./actions/step.ts";
import { answer } from "./answer.ts";
import type { Usage } from "./ask-model.ts";
import type { ConversationState } from "./memory/state.ts";
import type { GenieMessage, GenieMetadata } from "./messages.ts";
import { readCancel } from "./policy/cancel.ts";
import { readConsent } from "./policy/consent.ts";
import { takeTalk } from "./policy/topics.ts";
import type { GenieCustomer } from "./prompts/facts.ts";
import * as replies from "./prompts/replies.ts";
import { connectTwiggy } from "./tools/connection.ts";

const REPLY_WITHIN_MS = 50_000;

export interface GenieRequest {
  text: string;
  /** Earlier messages, oldest first. */
  history: GenieMessage[];
  state: ConversationState;
  customer: GenieCustomer;
  weather: Weather | null;
  /** Reaches the MCP server as this user. */
  fetch: typeof globalThis.fetch;
  /** Runs before the stream closes, so a saved reply is there when the user answers it. */
  onReply: (reply: GenieReply) => Promise<void> | void;
}

export interface GenieReply {
  message: GenieMessage;
  state: ConversationState;
}

const waitsFor = ({ open }: ConversationState) => open?.about ?? null;

/** "Thanks, not now" is a no. A yes must be the whole message. */
function readAnswer(text: string) {
  const consent = readConsent(text);
  return consent === "neither" && readConsent(takeTalk(text).rest) === "no" ? "no" : consent;
}

interface GenieOptions {
  /**
   * Code answers what is clear, and the model gets the rest. Off, the model sees every message, as in
   * the tests of what code does with a model that makes mistakes.
   */
  codeFirst?: boolean;
  now?: () => Date;
  replyWithinMs?: number;
}

/**
 * Answers one message. Code decides what needs no judgement: whether the user agreed, which limits
 * apply, what gets cancelled, and that every cart change ends in a preview. The model decides what
 * to search, choose and say.
 */
export function createGenie(
  model: LanguageModelV4,
  { codeFirst = true, now = () => new Date(), replyWithinMs = REPLY_WITHIN_MS }: GenieOptions = {},
) {
  return function reply(request: GenieRequest) {
    const { text } = request;
    const startedAt = performance.now();
    const state = structuredClone(request.state);
    const usage: Usage = { model: null, inputTokens: 0, outputTokens: 0, leftOut: 0 };
    let toolCalls = 0;

    return createUIMessageStream<GenieMessage>({
      execute: async ({ writer }) => {
        writer.write({ type: "start", messageId: generateId() });
        const { open } = state;
        // Withdrawn before anything can fail: only this message can answer the last question.
        state.open = null;
        const consent = open?.about === "preview" ? readAnswer(text) : "neither";
        try {
          if (consent === "no" && !readCancel(text)) {
            write(writer, replies.NOT_ORDERED[languageOf(text)]);
          } else {
            const giveUp = AbortSignal.timeout(replyWithinMs);
            const twiggy = await connectTwiggy(request.fetch);
            const work: Work = { text, state, twiggy, writer };
            try {
              if (consent === "no") await declinePreview(work);
              else if (open?.about === "preview" && consent === "yes") {
                await placeOrder(work, open.confirmation_id);
              } else
                await answer(work, open, request, { model, codeFirst, now: now(), giveUp, usage });
            } finally {
              toolCalls = twiggy.calls;
              await twiggy.close();
            }
          }
        } catch (error) {
          console.error("Genie failed:", error);
          write(writer, replies.BROKEN);
        }
        const latencyMs = Math.round(performance.now() - startedAt);
        const messageMetadata: GenieMetadata = {
          ...usage,
          latencyMs,
          toolCalls,
          open: waitsFor(state),
        };
        writer.write({ type: "finish", messageMetadata });
      },
      onError: (error) => {
        console.error("Genie's reply was not saved:", error);
        return replies.BROKEN;
      },
      onEnd: ({ responseMessage: message }) => request.onReply({ message, state }),
    });
  };
}
