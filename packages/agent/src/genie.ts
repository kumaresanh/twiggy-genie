import type { LanguageModelV4 } from "@ai-sdk/provider";
import type { OrderView } from "@twiggy/core";
import { createUIMessageStream, generateId } from "ai";
import { changeQuantity, placeOrder, preview, type Work, write } from "./actions.ts";
import { askModel, textOf, type Usage } from "./ask-model.ts";
import { type ConversationState, dishesInOrder, remember } from "./memory/state.ts";
import { usualOrder } from "./memory/usual.ts";
import type { GenieMessage, GenieMetadata } from "./messages.ts";
import { whatIsUnclear } from "./policy/clarify.ts";
import { asksToOrder, readConsent } from "./policy/consent.ts";
import { addAvoid, addWishes, readLimits } from "./policy/limits.ts";
import { asksToCancel, mayCancel, mayReplaceCart, ordersMeant } from "./policy/permission.ts";
import type { GenieCustomer } from "./prompts/facts.ts";
import * as replies from "./prompts/replies.ts";
import { connectTwiggy } from "./tools/connection.ts";
import type { Turn } from "./tools/toolbox.ts";
import { answerWithoutModel } from "./without-model.ts";

const REPLY_WITHIN_MS = 50_000;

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

interface GenieOptions {
  now?: () => Date;
  replyWithinMs?: number;
}

/** What the last reply left open. It holds for one message only. */
type Pending = Pick<ConversationState, "waitingFor" | "cancelling" | "replacing">;

/**
 * Answers one message. Code decides what needs no judgement: whether the user agreed, which limits
 * apply, and that every cart change ends in a preview. The model decides what to search, choose and
 * say.
 */
export function createGenie(
  model: LanguageModelV4,
  { now = () => new Date(), replyWithinMs = REPLY_WITHIN_MS }: GenieOptions = {},
) {
  return function reply(request: GenieRequest) {
    const { text, customer } = request;
    const startedAt = performance.now();
    const state = structuredClone(request.state);
    const usage: Usage = { model: null, inputTokens: 0, outputTokens: 0 };
    let toolCalls = 0;

    return createUIMessageStream<GenieMessage>({
      execute: async ({ writer }) => {
        writer.write({ type: "start", messageId: generateId() });
        // Withdrawn before anything can fail: only this message can answer the last reply.
        const { waitingFor, cancelling, replacing } = state;
        Object.assign(state, { waitingFor: null, cancelling: false, replacing: false });
        const consent = waitingFor && readConsent(text);
        try {
          if (consent === "no") {
            write(writer, replies.NOT_ORDERED);
          } else {
            const giveUp = AbortSignal.timeout(replyWithinMs);
            const twiggy = await connectTwiggy(request.fetch);
            const work: Work = { text, budget: customer.budget, state, twiggy, writer };
            try {
              if (waitingFor && consent === "yes") await placeOrder(work, waitingFor);
              else {
                const ask = { model, now: now(), giveUp, usage };
                await answer(work, { waitingFor, cancelling, replacing }, request, ask);
              }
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
        const messageMetadata: GenieMetadata = { ...usage, latencyMs };
        writer.write({ type: "finish", messageMetadata });
      },
      onError: (error) => {
        console.error("Genie's reply was not saved:", error);
        return replies.BROKEN;
      },
      onEnd: ({ responseMessage: message }) => request.onReply({ message, state, toolCalls }),
    });
  };
}

/** Everything that is not a yes or a no to a preview. */
async function answer(
  work: Work,
  pending: Pending,
  { history, customer }: GenieRequest,
  ask: { model: LanguageModelV4; now: Date; giveUp: AbortSignal; usage: Usage },
): Promise<void> {
  const { text, state, twiggy, writer } = work;
  const limits = readLimits(text);
  state.avoid = addAvoid(state.avoid, limits.avoid);
  state.wishes = addWishes(state.wishes, limits.wishes);

  const cart = await twiggy.call("view_cart", {});
  if (cart.items.length > 0 && asksToOrder(text)) {
    await preview(work);
    return;
  }
  if (await changeQuantity(work, cart)) return;

  const { orders } = await twiggy.call("get_past_orders", {});
  const usual = usualOrder(orders);
  state.known = remember(state.known, [
    ...(usual ? dishesInOrder(usual.order) : []),
    ...dishesInOrder(cart),
  ]);
  state.cancelling = asksToCancel(text);
  const turn: Turn = {
    state,
    wishes: state.wishes,
    cartBefore: cart,
    cart,
    cancellable: new Set(
      mayCancel(text, pending.cancelling, namesIn(orders))
        ? ordersMeant(text, orders).orders.map(({ order_id }) => order_id)
        : [],
    ),
    mayReplaceCart: mayReplaceCart(text, pending.replacing),
    needsPreview: false,
    outcome: null,
    cancelled: false,
  };
  const unclear = whatIsUnclear(text, {
    earlier: history.filter(({ role }) => role === "user").map(textOf),
    hasLimits: Object.keys(limits.wishes).length > 0 || limits.avoid.diet !== null,
    hasDishes: cart.items.length > 0,
  });
  const latestOrder = orders[0] ?? null;
  const spoke = await askModel(work, turn, {
    ...ask,
    history,
    customer,
    usual,
    latestOrder,
    unclear,
  });

  if (turn.needsPreview) {
    await preview(work);
  } else if (!spoke) {
    if (unclear) write(writer, replies.QUESTION[unclear]);
    else if (turn.outcome) write(writer, turn.outcome);
    else
      await answerWithoutModel(work, { cart, orders, usual, mayCancel: turn.cancellable.size > 0 });
  }
}

const namesIn = (orders: OrderView[]) =>
  orders.flatMap(({ restaurant, items }) => [restaurant.name, ...items.map(({ name }) => name)]);
