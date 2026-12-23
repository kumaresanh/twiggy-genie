import type { CartView } from "@twiggy/core";
import { generateId, type UIMessageStreamWriter } from "ai";
import type { ConversationState } from "./memory/state.ts";
import type { GenieMessage } from "./messages.ts";
import { limitChange, limitPreview } from "./policy/limits.ts";
import { readNewQuantity } from "./policy/quantity.ts";
import * as replies from "./prompts/replies.ts";
import {
  type InputOf,
  type OutputOf,
  Refusal,
  type ToolName,
  type Twiggy,
} from "./tools/connection.ts";

/** What code always does itself: place an order, show a preview, change a quantity. */

export interface Work {
  text: string;
  budget: number | null;
  state: ConversationState;
  twiggy: Twiggy;
  writer: UIMessageStreamWriter<GenieMessage>;
}

/** The only place that calls place_order, with the id of the preview the user said yes to. */
export async function placeOrder(work: Work, confirmation_id: string): Promise<void> {
  const { state, writer } = work;
  try {
    const { order, second_confirmation } = await step(work, "place_order", { confirmation_id });
    if (order) {
      state.shown = [];
      write(writer, replies.placed(order));
    } else if (second_confirmation) {
      state.waitingFor = second_confirmation.confirmation_id;
      write(writer, replies.askAgain(second_confirmation, work.budget));
    }
  } catch (error) {
    const code = error instanceof Refusal ? error.code : "INTERNAL";
    if (code === "CONFIRMATION_EXPIRED" || code === "CART_CHANGED") {
      if (await preview(work)) write(writer, replies.STALE[code]);
    } else if (!(error instanceof Refusal) || UNSURE.has(code)) {
      console.error("Placing an order ended without an answer:", error);
      write(writer, replies.CHECK_ORDERS);
    } else {
      write(writer, replies.notPlaced(error.message));
    }
  }
}

/** In these cases an order may exist, so Genie must not claim that nothing was ordered. */
const UNSURE = new Set(["INTERNAL", "CONFIRMATION_USED"]);

export async function showPreview(
  state: ConversationState,
  run: () => Promise<OutputOf<"preview_order">>,
) {
  const result = await run();
  state.waitingFor = result.confirmation_id;
  // A wish covers one choice. Without this, "under ₹300" would also block a later dessert.
  state.wishes = {};
  return result;
}

/** Shows the cart as it is now. From here on, a plain yes means this and nothing else. */
export async function preview(work: Work, wishes = work.state.wishes): Promise<boolean> {
  const { state, writer } = work;
  try {
    const input = limitPreview({ avoid: state.avoid, wishes });
    await showPreview(state, () => step(work, "preview_order", input));
    return true;
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    write(writer, replies.notReady(error.message));
    return false;
  }
}

/** "Make it two" with one dish in the cart needs no model. Returns whether that was the message. */
export async function changeQuantity(work: Work, cart: CartView): Promise<boolean> {
  const quantity = readNewQuantity(work.text);
  const [item, ...others] = cart.items;
  if (quantity === null || !item || others.length > 0) return false;
  const { dish_id, name } = item;
  const change = { quantity, rewrites: dish_id, now: cart.items, before: cart.items };
  try {
    await step(work, "update_cart_item", { dish_id, quantity, ...limitChange(work.state, change) });
    write(work.writer, replies.quantityChanged(name, quantity));
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    write(work.writer, error.message);
  }
  await preview(work);
  return true;
}

/** A tool call made by code. It appears in the trace exactly like one made by the model. */
export async function step<Name extends ToolName>(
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

export function write(writer: Work["writer"], delta: string): void {
  const id = generateId();
  writer.write({ type: "text-start", id });
  writer.write({ type: "text-delta", id, delta });
  writer.write({ type: "text-end", id });
}
