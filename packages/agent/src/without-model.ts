import { type CartView, isSmallTalk, type OrderView, wordsIn } from "@twiggy/core";
import { addDishes } from "./actions/cart.ts";
import { step, type Work, write, writeRefusal } from "./actions/step.ts";
import { type ConversationState, dishesInSearch, dishesNearby, remember } from "./memory/state.ts";
import type { Usual } from "./memory/usual.ts";
import { readChoice } from "./policy/choice.ts";
import { limitSearch } from "./policy/limits.ts";
import { toTakeNearest } from "./policy/offer.ts";
import { readPlates } from "./policy/quantity.ts";
import * as replies from "./prompts/replies.ts";

/** What Genie can do when no AI model answers, for example because the free limit is used up. */

const LONGEST_QUERY = 200;
const ASKS_FOR_USUAL = /\b(?:usual|same\s+as\s+(?:last|before|always)|wahi)\b/i;
const ASKS_FOR_CART =
  /\b(?:what|show|see|check|view|kya)\b.*\b(?:cart|basket)\b|^\W*(?:my\s+)?cart\W*$/i;
const ASKS_FOR_ORDER =
  /\btrack\b|\b(?:where|when|status|kahan|kab)\b.*\b(?:order|food|delivery|khana|it)\b|\border\s+(?:status|kahan|kab)\b/i;
/** These want a list to look at. Anything else that names food wants the food. */
const ONLY_LOOKS =
  /\?|\b(?:show|find|search|list|see|browse|which|what|options?|menu|dikha\w*|batao)\b/i;

interface Known {
  cart: CartView;
  /** Newest first. */
  orders: OrderView[];
  usual: Usual | null;
}

/** The cart or the latest order, when the message asks for one of them. */
export function cartOrOrder(text: string, cart: CartView, orders: OrderView[]): string | null {
  if (ASKS_FOR_CART.test(text)) return replies.cart(cart);
  if (!ASKS_FOR_ORDER.test(text)) return null;
  const [latest] = orders;
  return latest ? replies.statusOf(latest) : replies.NO_ORDERS;
}

/** The dish that "the first one" means in the list on the screen. */
export const pickedDish = (text: string, { shown }: Pick<ConversationState, "shown">) =>
  shown[readChoice(text) ?? -1];

export async function answerWithoutModel(
  work: Work,
  { cart, orders, usual }: Known,
): Promise<void> {
  const { text, state, writer } = work;
  const line = cartOrOrder(text, cart, orders);
  if (line) return write(writer, line);
  if (usual && cart.items.length === 0 && ASKS_FOR_USUAL.test(text)) {
    const { restaurant, items } = usual.order;
    return addDishes(work, cart, items, { done: replies.usual(restaurant.name) });
  }
  const dish_id = pickedDish(text, state);
  if (dish_id) return addDishes(work, cart, [{ dish_id, quantity: 1 }], { done: replies.ADDED });
  if (wordsIn(text).every(isSmallTalk)) {
    return write(writer, replies.QUESTION.vague[replies.languageOf(text)]);
  }
  return search(work, cart);
}

/** Twiggy's search reads the limits in the sentence. What fits exactly goes into the cart. */
async function search(work: Work, cart: CartView): Promise<void> {
  const { text, state, writer } = work;
  const query = text.slice(0, LONGEST_QUERY);
  try {
    const input = limitSearch({ query, limit: replies.ON_SCREEN }, state);
    const view = await step(work, "search_restaurants", input);
    const found = dishesInSearch(view);
    state.known = remember(state.known, [...dishesNearby(view), ...found]);
    state.shown = found.map(({ dish_id }) => dish_id);
    const [best] = found;
    if (best && view.match === "exact" && !ONLY_LOOKS.test(text)) {
      const quantity = readPlates(query, best.restaurant);
      const { dish_id } = best;
      const done = replies.chosen(best, replies.languageOf(text));
      return await addDishes(work, cart, [{ dish_id, quantity }], { done });
    }
    const [nearest] = view.nearest;
    if (!nearest) {
      const result = view.match === "exact" ? replies.SEE_ABOVE : replies.found(view);
      return write(writer, `${result} ${replies.nextStep(view)}`);
    }
    const offer = toTakeNearest(nearest, readPlates(query, nearest.restaurant.name));
    state.open = { about: "offer", offer };
    write(writer, replies.takeNearest(nearest));
  } catch (error) {
    writeRefusal(writer, error);
  }
}
