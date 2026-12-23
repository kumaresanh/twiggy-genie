import type { LanguageModelV4 } from "@ai-sdk/provider";
import type { OrderView } from "@twiggy/core";
import {
  createUIMessageStream,
  generateId,
  isStepCount,
  type ModelMessage,
  streamText,
  toUIMessageStream,
  type UIMessageStreamWriter,
} from "ai";
import { type ConversationState, dishesInOrder, remember } from "./memory/state.ts";
import { type Usual, usualOrder } from "./memory/usual.ts";
import type { GenieMessage, GenieMetadata } from "./messages.ts";
import { type Unclear, whatIsUnclear } from "./policy/clarify.ts";
import { asksToOrder, readConsent } from "./policy/consent.ts";
import { addAvoid, addWishes, limitAvoid, limitSearch, readLimits } from "./policy/limits.ts";
import { factsFor, type GenieCustomer } from "./prompts/facts.ts";
import { INSTRUCTIONS } from "./prompts/instructions.ts";
import * as replies from "./prompts/replies.ts";
import {
  connectTwiggy,
  type InputOf,
  type OutputOf,
  Refusal,
  type ToolName,
  type Twiggy,
} from "./tools/connection.ts";
import { createToolbox, type Turn } from "./tools/toolbox.ts";

/** Search, menu, change, preview and answer fit in this. It also ends any loop. */
const MAX_STEPS = 7;
const TURN_TIMEOUT_MS = 50_000;
const HISTORY_LENGTH = 8;
const PLAIN_SEARCH_RESULTS = 3;

export interface GenieRequest {
  text: string;
  /** Earlier messages, oldest first. */
  history: GenieMessage[];
  state: ConversationState;
  customer: GenieCustomer;
  /** Reaches the MCP server as this user. */
  fetch: typeof globalThis.fetch;
  /** Runs before the stream closes, so a saved reply is there when the user answers it. */
  onReply: (reply: GenieReply) => Promise<void> | void;
}

export interface GenieReply {
  message: GenieMessage;
  state: ConversationState;
  toolCalls: number;
}

type Writer = UIMessageStreamWriter<GenieMessage>;

/** One model call after another, added up for the message and the evaluation report. */
interface Usage {
  model: string | null;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Answers one message. Code decides what needs no judgement: whether the user agreed, which limits
 * apply, and that every cart change ends in a preview. The model decides what to search, choose and
 * say.
 */
export function createGenie(model: LanguageModelV4, now: () => Date = () => new Date()) {
  return function reply(request: GenieRequest) {
    const startedAt = performance.now();
    const state = structuredClone(request.state);
    const usage: Usage = { model: null, inputTokens: 0, outputTokens: 0 };
    let toolCalls = 0;

    return createUIMessageStream<GenieMessage>({
      execute: async ({ writer }) => {
        writer.write({ type: "start", messageId: generateId() });
        const twiggy = await connectTwiggy(request.fetch);
        try {
          await answer({ request, state, twiggy, writer, usage, model, now });
        } finally {
          toolCalls = twiggy.calls;
          await twiggy.close();
        }
        const latencyMs = Math.round(performance.now() - startedAt);
        const messageMetadata: GenieMetadata = { ...usage, latencyMs };
        writer.write({ type: "finish", messageMetadata });
      },
      onError: (error) => {
        console.error("Genie failed:", error);
        return replies.BROKEN;
      },
      onEnd: ({ responseMessage: message }) => request.onReply({ message, state, toolCalls }),
    });
  };
}

interface Work {
  request: GenieRequest;
  state: ConversationState;
  twiggy: Twiggy;
  writer: Writer;
  usage: Usage;
  model: LanguageModelV4;
  now: () => Date;
}

async function answer(work: Work): Promise<void> {
  const { request, state, twiggy, writer } = work;
  const { text } = request;

  const { waitingFor } = state;
  const consent = readConsent(text);
  state.waitingFor = null;
  if (waitingFor && consent === "yes") return placeOrder(work, waitingFor);
  if (waitingFor && consent === "no") return write(writer, replies.NOT_ORDERED);

  const limits = readLimits(text);
  state.avoid = addAvoid(state.avoid, limits.avoid);
  state.wishes = addWishes(state.wishes, limits.wishes);

  const [cart, { orders }] = await Promise.all([
    twiggy.call("view_cart", {}),
    twiggy.call("get_past_orders", {}),
  ]);
  if (cart.items.length > 0 && asksToOrder(text)) {
    await preview(work);
    return;
  }

  const usual = usualOrder(orders);
  state.known = remember(state.known, [
    ...(usual ? dishesInOrder(usual.order) : []),
    ...dishesInOrder(cart),
  ]);
  const turn: Turn = {
    recentWords: `${lastWordsOf(request.history)} ${text}`,
    state,
    cart,
    cartTotalAtStart: cart.total,
    needsPreview: false,
    usedTools: false,
  };
  const hasLimits = Object.values(limits.wishes).length > 0 || limits.avoid.diet !== null;
  const unclear =
    request.history.length === 0
      ? whatIsUnclear(text, { hasLimits, hasDishes: cart.items.length > 0 })
      : null;
  const spoke = await askModel(work, turn, { usual, latestOrder: orders[0] ?? null, unclear });

  if (turn.needsPreview) {
    await preview(work);
  } else if (!spoke) {
    if (unclear) write(writer, replies.QUESTION[unclear]);
    else if (turn.usedTools) write(writer, replies.SEE_ABOVE);
    else await plainSearch(work);
  }
}

/** Returns whether the model said anything. When no model can answer, code takes over. */
async function askModel(
  { request, state, twiggy, writer, usage, model, now }: Work,
  turn: Turn,
  context: { usual: Usual | null; latestOrder: OrderView | null; unclear: Unclear | null },
): Promise<boolean> {
  const { tools, applyLimits } = await createToolbox(twiggy, turn);
  const facts = factsFor({
    ...context,
    customer: request.customer,
    state,
    cart: turn.cart,
    now: now(),
  });
  const result = streamText({
    model,
    instructions: INSTRUCTIONS,
    messages: [
      ...recentMessages(request.history),
      { role: "user", content: `<facts>\n${facts}\n</facts>\n\n${request.text}` },
    ],
    tools,
    toolChoice: context.unclear ? "none" : "auto",
    // A later step must see what an earlier one did to the cart.
    toolCallConcurrency: 1,
    experimental_refineToolInput: applyLimits,
    stopWhen: isStepCount(MAX_STEPS),
    reasoning: "low",
    maxOutputTokens: 1_500,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(TURN_TIMEOUT_MS),
    onError: ({ error }) => console.error("Genie's model stopped:", error),
    onStepEnd: (step) => {
      usage.model = step.response.modelId;
      usage.inputTokens += step.usage.inputTokens ?? 0;
      usage.outputTokens += step.usage.outputTokens ?? 0;
    },
  });

  let spoke = false;
  const chunks = toUIMessageStream<typeof tools, GenieMessage>({
    stream: result.stream,
    sendStart: false,
    sendFinish: false,
    sendReasoning: false,
  });
  for await (const chunk of chunks) {
    if (chunk.type === "error" || chunk.type === "abort") continue;
    if (chunk.type === "text-delta" && chunk.delta.trim()) spoke = true;
    writer.write(chunk);
  }
  return spoke;
}

function lastWordsOf(history: GenieMessage[]): string {
  const last = history.findLast(({ role }) => role === "user");
  return last ? textOf(last) : "";
}

const textOf = ({ parts }: GenieMessage) =>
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

/** The only place that calls place_order, with the id of the preview the user said yes to. */
async function placeOrder(work: Work, confirmation_id: string): Promise<void> {
  const { state, writer } = work;
  try {
    const { outcome, order, second_confirmation } = await step(work, "place_order", {
      confirmation_id,
    });
    if (outcome === "placed" && order) {
      state.shown = [];
      write(writer, replies.placed(order));
    } else if (second_confirmation) {
      state.waitingFor = second_confirmation.confirmation_id;
      write(writer, replies.askAgain(second_confirmation, work.request.customer.budget));
    }
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    if (error.code === "CONFIRMATION_EXPIRED" || error.code === "CART_CHANGED") {
      write(writer, replies.STALE[error.code]);
      return preview(work);
    }
    // In these two cases an order may exist, so do not claim that nothing was ordered.
    const unsure = error.code === "INTERNAL" || error.code === "CONFIRMATION_USED";
    write(writer, unsure ? replies.CHECK_ORDERS : replies.notPlaced(error.message));
  }
}

/** Shows the cart as it is now. From here on, a plain yes means this and nothing else. */
async function preview(work: Work): Promise<void> {
  const { state, writer } = work;
  try {
    const { confirmation_id } = await step(work, "preview_order", limitAvoid({}, state.avoid));
    state.waitingFor = confirmation_id;
    // A wish covers one choice. Without this, "under ₹300" would also block a later dessert.
    state.wishes = {};
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    write(writer, replies.notReady(error.message));
  }
}

/** Without a model Genie still finds food: Twiggy's own search reads the limits in the sentence. */
async function plainSearch(work: Work): Promise<void> {
  const { request, state, writer } = work;
  try {
    const view = await step(
      work,
      "search_restaurants",
      limitSearch({ query: request.text, limit: PLAIN_SEARCH_RESULTS }, state),
    );
    write(writer, replies.PLAIN_SEARCH[view.match]);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    write(writer, error.message);
  }
}

/** A tool call made by code. It appears in the trace exactly like one made by the model. */
async function step<Name extends ToolName>(
  { twiggy, writer }: Work,
  toolName: Name,
  input: InputOf<Name>,
): Promise<OutputOf<Name>> {
  const toolCallId = generateId();
  writer.write({ type: "tool-input-available", toolCallId, toolName, input });
  try {
    const output = await twiggy.call(toolName, input);
    writer.write({ type: "tool-output-available", toolCallId, output });
    return output;
  } catch (error) {
    const errorText = error instanceof Refusal ? error.message : replies.BROKEN;
    writer.write({ type: "tool-output-error", toolCallId, errorText });
    throw error;
  }
}

function write(writer: Writer, delta: string): void {
  const id = generateId();
  writer.write({ type: "text-start", id });
  writer.write({ type: "text-delta", id, delta });
  writer.write({ type: "text-end", id });
}
