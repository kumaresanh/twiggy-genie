import type { LanguageModelV4 } from "@ai-sdk/provider";
import type { OrderView } from "@twiggy/core";
import { generateId, isStepCount, type ModelMessage, streamText, toUIMessageStream } from "ai";
import { type Work, write } from "./actions/step.ts";
import type { Usual } from "./memory/usual.ts";
import type { GenieMessage } from "./messages.ts";
import type { Unclear } from "./policy/clarify.ts";
import { asksSomething, createSpeech } from "./policy/speech.ts";
import { factsFor, type GenieCustomer } from "./prompts/facts.ts";
import { INSTRUCTIONS } from "./prompts/instructions.ts";
import * as replies from "./prompts/replies.ts";
import { createToolbox, hasPreview, type Turn } from "./tools/toolbox.ts";

/** Search, menu, change, preview and answer fit in this. The toolbox also limits the calls. */
const MAX_STEPS = 7;
const HISTORY_LENGTH = 8;

/** One model call after another, added up for the message and the evaluation report. */
export interface Usage {
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  /** Sentences of the model that were not shown, because code could not vouch for them. */
  leftOut: number;
}

/** What a model answered in one turn. */
export interface Said {
  /** All of it. Empty when no model could answer. */
  text: string;
  /** The user has read at least one sentence of it. */
  isShown: boolean;
  /** Its own question. Code writes it last, after the facts it is about. */
  question: string;
  leftOut: string[];
}

interface Question {
  model: LanguageModelV4;
  history: GenieMessage[];
  customer: GenieCustomer;
  usual: Usual | null;
  latestOrder: OrderView | null;
  unclear: Unclear | null;
  now: Date;
  giveUp: AbortSignal;
  usage: Usage;
}

/** Lets the model choose and speak. When no model can answer, code takes over. */
export async function askModel(
  { text, state, twiggy, writer }: Work,
  turn: Turn,
  question: Question,
): Promise<Said> {
  const { model, history, unclear, giveUp, usage } = question;
  const { tools, applyLimits } = await createToolbox(twiggy, turn);
  const lastReply = history.findLast(({ role }) => role === "assistant");
  const facts = factsFor({
    ...question,
    state,
    cart: turn.cart,
    lastReply: lastReply ? textOf(lastReply) : "",
  });
  const result = streamText({
    model,
    instructions: INSTRUCTIONS,
    messages: [
      ...recentMessages(history),
      { role: "user", content: `<facts>\n${facts}\n</facts>\n\n${text}` },
    ],
    tools,
    toolChoice: unclear ? "none" : "auto",
    // A later step must see what an earlier one did to the cart.
    toolCallConcurrency: 1,
    experimental_refineToolInput: applyLimits,
    stopWhen: isStepCount(MAX_STEPS),
    reasoning: "low",
    // Thinking counts too.
    maxOutputTokens: 4_000,
    maxRetries: 0,
    abortSignal: giveUp,
    onError: ({ error }) => console.error("Genie's model stopped:", error),
    onStepEnd: (step) => {
      usage.model = step.response.modelId;
      usage.inputTokens += step.usage.inputTokens ?? 0;
      usage.outputTokens += step.usage.outputTokens ?? 0;
    },
  });

  // Code ends the reply with a preview or its own question, and a "yes" must mean only that.
  const isWaiting = () => hasPreview(turn) || state.open !== null;
  const speech = createSpeech(() => state.known, asksSomething(text));
  let said = "";
  let spoke = false;
  // One text for the whole reply, closed only when a tool step comes in between.
  let openText: string | null = null;
  function show(delta: string) {
    if (!delta || (!openText && !delta.trim())) return;
    if (!openText) {
      openText = generateId();
      writer.write({ type: "text-start", id: openText });
    }
    writer.write({ type: "text-delta", id: openText, delta });
    spoke = true;
  }
  function closeText() {
    if (openText) writer.write({ type: "text-end", id: openText });
    openText = null;
  }

  const chunks = toUIMessageStream<typeof tools, GenieMessage>({
    stream: result.stream,
    sendStart: false,
    sendFinish: false,
    sendReasoning: false,
  });
  let stopped = false;
  /** Picking a topic is no step the user needs to see. */
  const hidden = new Set<string>();
  for await (const chunk of chunks) {
    if (chunk.type === "error" || chunk.type === "abort") stopped = true;
    else if (chunk.type === "text-delta") {
      said += chunk.delta;
      show(speech.hear(chunk.delta));
    } else if (chunk.type === "text-end") show(speech.pause());
    else if ("toolName" in chunk && String(chunk.toolName) === "answer_about") {
      hidden.add(chunk.toolCallId);
    } else if ("toolCallId" in chunk && hidden.has(chunk.toolCallId)) continue;
    else if (chunk.type !== "text-start") {
      closeText();
      writer.write(chunk);
    }
  }
  const kept = speech.end(isWaiting());
  if (isWaiting()) show(kept);
  closeText();
  if (stopped && spoke) write(writer, replies.CUT_OFF);
  usage.leftOut += speech.leftOut.length;
  const { leftOut } = speech;
  return { text: said.trim(), isShown: spoke, question: isWaiting() ? "" : kept, leftOut };
}

export const textOf = ({ parts }: GenieMessage) =>
  parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n")
    .trim();

/** Cards and tool results are left out: the facts already say what is in the cart and on screen. */
function recentMessages(history: GenieMessage[]): ModelMessage[] {
  return history.slice(-HISTORY_LENGTH).flatMap((message) => {
    const { role } = message;
    const content = textOf(message);
    return content && role !== "system" ? [{ role, content }] : [];
  });
}
