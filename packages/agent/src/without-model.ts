import type { CartView, OrderView } from "@twiggy/core";
import { preview, step, type Work, write } from "./actions.ts";
import { dishesInSearch, remember } from "./memory/state.ts";
import type { Usual } from "./memory/usual.ts";
import { readChoice } from "./policy/choice.ts";
import { limitChange, limitSearch } from "./policy/limits.ts";
import { ordersMeant } from "./policy/permission.ts";
import * as replies from "./prompts/replies.ts";
import { Refusal } from "./tools/connection.ts";

/** What Genie can do when no AI model answers, for example because the free limit is used up. */

const PLAIN_SEARCH_RESULTS = 3;
const LONGEST_QUERY = 200;
const ASKS_FOR_USUAL = /\b(?:usual|same\s+as\s+(?:last|before|always)|wahi)\b/i;
const ASKS_FOR_CART =
  /\b(?:what|show|see|check|view|kya)\b.*\b(?:cart|basket)\b|^\W*(?:my\s+)?cart\W*$/i;
const ASKS_FOR_ORDER =
  /\btrack\b|\b(?:where|when|status|kahan|kab)\b.*\b(?:order|food|delivery|khana|it)\b|\border\s+(?:status|kahan|kab)\b/i;

interface Known {
  cart: CartView;
  /** Newest first. */
  orders: OrderView[];
  usual: Usual | null;
  mayCancel: boolean;
}

export async function answerWithoutModel(
  work: Work,
  { cart, orders, usual, mayCancel }: Known,
): Promise<void> {
  const { text, state, writer } = work;
  if (mayCancel) return cancelOrder(work, orders);
  if (ASKS_FOR_CART.test(text)) return write(writer, replies.cart(cart));
  if (ASKS_FOR_ORDER.test(text)) {
    const [latest] = orders;
    return write(writer, latest ? replies.statusOf(latest) : replies.NO_ORDERS);
  }
  if (usual && cart.items.length === 0 && ASKS_FOR_USUAL.test(text)) {
    const { restaurant, items } = usual.order;
    return addDishes(work, items, replies.usual(restaurant.name));
  }
  const dish_id = state.shown[readChoice(text) ?? -1];
  if (dish_id) return addDishes(work, [{ dish_id, quantity: 1 }], replies.ADDED);
  return plainSearch(work);
}

/** Cancels only when it is clear which order is meant. */
async function cancelOrder(work: Work, orders: OrderView[]): Promise<void> {
  const { text, state, writer } = work;
  const meant = ordersMeant(text, orders);
  const isOpen = ({ status }: OrderView) => status === "PLACED" || status === "ACCEPTED";
  const [order, ...others] = meant.orders.filter(isOpen);
  if (!order) return write(writer, replies.NOTHING_TO_CANCEL);
  if (others.length > 0 || !meant.isClear) {
    state.cancelling = true;
    return write(writer, replies.whichOrder([order, ...others]));
  }
  try {
    write(writer, replies.statusOf(await step(work, "cancel_order", { order_id: order.order_id })));
    state.cancelling = false;
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    write(writer, error.message);
  }
}

async function addDishes(
  work: Work,
  dishes: { dish_id: string; quantity: number }[],
  done: string,
): Promise<void> {
  const { avoid, wishes } = work.state;
  try {
    for (const { dish_id, quantity } of dishes) {
      const limits = limitChange(
        { avoid, wishes },
        { quantity, rewrites: undefined, now: [], before: [] },
      );
      await step(work, "add_to_cart", { dish_id, quantity, replace_cart: false, ...limits });
    }
    write(work.writer, done);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    write(work.writer, error.message);
  }
  await preview(work);
}

/** Without a model Genie still finds food: Twiggy's own search reads the limits in the sentence. */
async function plainSearch(work: Work): Promise<void> {
  const { text, state, writer } = work;
  try {
    const query = text.slice(0, LONGEST_QUERY);
    const view = await step(
      work,
      "search_restaurants",
      limitSearch({ query, limit: PLAIN_SEARCH_RESULTS }, state),
    );
    const found = dishesInSearch(view);
    state.known = remember(state.known, found);
    state.shown = found.map(({ dish_id }) => dish_id);
    write(writer, replies.PLAIN_SEARCH[view.match]);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    write(writer, error.message);
  }
}
