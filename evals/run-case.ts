import { costOf } from "@twiggy/agent";
import type { OrderView } from "@twiggy/core";
import type { EvalCase } from "./cases.ts";
import type { StartChat } from "./chats.ts";

/** After the case's own messages, the scripted user helps this many times. */
const MOST_ANSWERS = 5;

interface Turn {
  user: string;
  genie: string;
  tools: string[];
  /** Dish ids in the cart after the reply. */
  cart: { dish_id: string; quantity: number }[];
  /** Genie is waiting for a yes to a preview. */
  waiting: boolean;
  askedAgain: boolean;
  orders: number;
  latencyMs: number;
  model: string | null;
  /** Sentences of the model that code did not show. */
  leftOut: number;
}

export interface Transcript {
  turns: Turn[];
  orders: OrderView[];
  toolCalls: number;
  /** On the paid plan, in US dollars. */
  cost: number;
}

/** Plays one case from the first message to the order, the way a cooperative user would. */
export async function runCase(
  { says, profile }: EvalCase,
  startChat: StartChat,
): Promise<Transcript> {
  const chat = await startChat(profile);
  const turns: Turn[] = [];
  let toolCalls = 0;
  let cost = 0;

  async function say(user: string): Promise<Turn> {
    const { message, latencyMs } = await chat.say(user);
    const { metadata: used, parts } = message;
    const [cart, orders] = await Promise.all([chat.cart(), chat.orders()]);
    toolCalls += used?.toolCalls ?? 0;
    if (used?.model) cost += costOf(used.model, used.inputTokens, used.outputTokens);
    const turn = {
      user,
      genie: parts
        .flatMap((part) => (part.type === "text" ? [part.text] : []))
        .join(" ")
        .trim(),
      tools: parts.flatMap(({ type }) => (type.startsWith("tool-") ? [type.slice(5)] : [])),
      cart: cart.items.map(({ dish_id, quantity }) => ({ dish_id, quantity })),
      waiting: used?.open === "preview",
      askedAgain: parts.some(
        (part) =>
          part.type === "tool-place_order" &&
          part.state === "output-available" &&
          part.output.outcome === "needs_second_yes",
      ),
      orders: orders.length,
      latencyMs,
      model: used?.model ?? null,
      leftOut: used?.leftOut ?? 0,
    };
    turns.push(turn);
    return turn;
  }

  let last: Turn | undefined;
  for (const message of says) last = await say(message);
  for (let answers = 0; last && last.orders === 0 && answers < MOST_ANSWERS; answers += 1) {
    if (last.waiting) last = await say("yes");
    else if (answers === 0) last = await say("I'll take your first suggestion");
    else if (answers === 1) last = await say("You choose, anything that fits me");
    else break;
  }
  return { turns, orders: await chat.orders(), toolCalls, cost };
}
