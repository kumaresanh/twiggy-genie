import { explainReconfirmation, languageOf } from "@twiggy/core";
import type { ConversationState } from "../memory/state.ts";
import { canStillCancel, readCancel } from "../policy/cancel.ts";
import { lastingWishes, limitPreview } from "../policy/limits.ts";
import * as replies from "../prompts/replies.ts";
import { type OutputOf, Refusal } from "../tools/connection.ts";
import { step, type Work, write } from "./step.ts";

/** The preview and the answer to it. The model has no part in either. */

export async function showPreview(
  state: ConversationState,
  run: () => Promise<OutputOf<"preview_order">>,
) {
  const result = await run();
  state.open = { about: "preview", confirmation_id: result.confirmation_id };
  // A wish covers one choice. Without this, "under ₹300" would also block a later dessert.
  state.wishes = lastingWishes(state.wishes);
  return result;
}

/** Shows the cart as it is now. From here on, a plain yes means this and nothing else. */
export async function preview(work: Work, wishes = work.state.wishes): Promise<void> {
  const { state, text, writer } = work;
  try {
    const input = limitPreview({ avoid: state.avoid, wishes });
    const cart = await showPreview(state, () => step(work, "preview_order", input));
    const warning = explainReconfirmation(cart);
    if (warning) write(writer, warning);
    write(writer, replies.askToOrder(cart, languageOf(text)));
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    // A friend in a group order is done now: the host says the yes.
    const isDone = error.code === "GROUP_ORDER";
    write(writer, isDone ? error.message : replies.notReady(error.message));
  }
}

/** The only place that calls place_order, with the id of the preview the user said yes to. */
export async function placeOrder(work: Work, confirmation_id: string): Promise<void> {
  const { state, text, writer } = work;
  try {
    const { order, second_confirmation } = await step(work, "place_order", { confirmation_id });
    if (order) {
      state.shown = [];
      write(writer, replies.placed(order, languageOf(text)));
    } else if (second_confirmation) {
      state.open = { about: "preview", confirmation_id: second_confirmation.confirmation_id };
      write(writer, replies.askAgain(second_confirmation, languageOf(text)));
    }
  } catch (error) {
    const code = error instanceof Refusal ? error.code : "INTERNAL";
    if (code === "CONFIRMATION_EXPIRED" || code === "CART_CHANGED") {
      write(writer, replies.STALE[code]);
      await preview(work);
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

/** "Cancel" at a preview means the preview. An earlier order needs to be named to be cancelled. */
export async function declinePreview({ text, twiggy, writer }: Work): Promise<void> {
  const { orders } = readCancel(text) ? await twiggy.call("get_past_orders", {}) : { orders: [] };
  const earlier = orders.find(canStillCancel);
  const nothing = replies.NOT_ORDERED[languageOf(text)];
  write(writer, earlier ? replies.earlierOrderStays(earlier) : nothing);
}
