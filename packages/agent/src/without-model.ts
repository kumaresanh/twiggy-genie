import { type CartView, isSmallTalk, type OrderView, type SearchView, wordsIn } from "@twiggy/core";
import { addDishes } from "./actions/cart.ts";
import { preview } from "./actions/checkout.ts";
import { step, type Work, write, writeRefusal } from "./actions/step.ts";
import { type ConversationState, dishesInSearch, dishesNearby, remember } from "./memory/state.ts";
import type { Usual } from "./memory/usual.ts";
import { readChoice } from "./policy/choice.ts";
import { limitSearch } from "./policy/limits.ts";
import { newNearest, toTakeNearest } from "./policy/offer.ts";
import { readPlates } from "./policy/quantity.ts";
import * as replies from "./prompts/replies.ts";
import { HUNGRY } from "./prompts/talk.ts";

/** What Genie can do when no AI model answers, for example because the free limit is used up. */

const LONGEST_QUERY = 200;
const ASKS_FOR_USUAL = /\b(?:usual|same\s+as\s+(?:last|before|always)|wahi)\b/i;
const ASKS_FOR_CART =
  /\b(?:what|show|see|check|view|kya)\b.*\b(?:cart|basket)\b|^\W*(?:my\s+)?cart\W*$/i;
const ASKS_FOR_ORDER =
  /\btrack\b|\b(?:where|when|status|kahan|kab)\b.*\b(?:order|food|delivery|khana|it)\b|\border\s+(?:status|kahan|kab)\b/i;
/** "Can you get me a dosa?" is a request, although it ends in a question mark. */
const ASKS_TO_GET =
  /\b(?:can|could|will|would|may)\s+(?:you|u|i|we)\s+(?:please\s+)?(?:get|order|bring|have|give|send|add)\b/i;
/** With one of these, unknown words are most likely a dish that nobody here has. */
const ASKS_FOR_FOOD =
  /\b(?:want|order|get|need|give|bring|crav\w+|eat|find|show|add|try|chahiye|manga\w*|khana|khila\w*|dikha\w*)\b/i;
/** What people like to eat then. Used only when the message names no dish. */
const OCCASIONS: [RegExp, string][] = [
  [/\b(?:rain\w*|monsoon|baa?rish|chilly|winter)\b/i, "pav bhaji"],
  [/\b(?:summer|garmi)\b/i, "fruit custard"],
  [/\b(?:birthday|party|celebrat\w*)\b/i, "biryani"],
];

/** These want a list to look at. Anything else that names food wants the food. */
const ONLY_LOOKS =
  /\?|\b(?:show|find|search|list|see|browse|which|what|options?|menu|dikha\w*|batao)\b/i;

interface Known {
  /** The message without the limits that are already noted. */
  rest: string;
  cart: CartView;
  /** Newest first. */
  orders: OrderView[];
  usual: Usual | null;
  /** The message came at a preview, and the cart is still there. */
  isWaiting: boolean;
}

/** The cart, the latest order or how to cancel, when the message asks for one of them. */
export function cartOrOrder(text: string, cart: CartView, orders: OrderView[]): string | null {
  if (/\bcancel\b/i.test(text)) return replies.HOW_TO_CANCEL;
  if (ASKS_FOR_CART.test(text)) return replies.cart(cart);
  if (!ASKS_FOR_ORDER.test(text)) return null;
  const [latest] = orders;
  return latest ? replies.statusOf(latest) : replies.NO_ORDERS;
}

/** The dish that "the first one" means in the list on the screen. */
export const pickedDish = (text: string, { shown }: Pick<ConversationState, "shown">) =>
  shown[readChoice(text) ?? -1];

export async function answerWithoutModel(work: Work, known: Known): Promise<void> {
  const { text, state, writer } = work;
  const { rest, cart, orders, usual } = known;
  const line = cartOrOrder(rest, cart, orders);
  if (line) return write(writer, line);
  if (usual && cart.items.length === 0 && ASKS_FOR_USUAL.test(text)) {
    const { restaurant, items } = usual.order;
    return addDishes(work, cart, items, { done: replies.usual(restaurant.name) });
  }
  const dish_id = pickedDish(text, state);
  if (dish_id && isInCart(cart, dish_id, text)) return preview(work);
  if (dish_id) return addDishes(work, cart, [{ dish_id, quantity: 1 }], { done: replies.ADDED });
  if (wordsIn(rest).every(isSmallTalk)) {
    if (cart.items.length > 0) return preview(work);
    const language = replies.languageOf(text);
    if (work.talkedAbout) return write(writer, HUNGRY[language]);
    return write(writer, replies.QUESTION.vague[language]);
  }
  return search(work, known);
}

const ONE_MORE = /\b(?:another|more|again|extra|also|aur|too)\b/i;
/** Naming a dish that is in the cart means that dish, and not one more plate. */
const isInCart = (cart: CartView, dishId: string, text: string) =>
  !ONE_MORE.test(text) && cart.items.some(({ dish_id }) => dish_id === dishId);

const isContent = (word: string) => !isSmallTalk(word);

const dishForOccasion = (text: string) =>
  OCCASIONS.find(
    ([when]) => when.test(text) && !wordsIn(text.replace(when, "")).some(isContent),
  )?.[1];

/** "Tell me about quantum physics": no menu knows one of its words, and it asks for no food. */
function isAboutSomethingElse(query: string, { notes }: SearchView): boolean {
  const words = wordsIn(query).filter(isContent);
  const unknown = notes.join(" ").match(/“/g)?.length ?? 0;
  return words.length > 1 && unknown >= words.length && !ASKS_FOR_FOOD.test(query);
}

/** Twiggy's search reads the limits in the sentence. What fits exactly goes into the cart. */
async function search(work: Work, { rest, cart, isWaiting }: Known): Promise<void> {
  const { text, state, writer } = work;
  const occasion = dishForOccasion(rest);
  const query = occasion ?? rest.slice(0, LONGEST_QUERY);
  const language = replies.languageOf(text);
  /** The words were no wish for food, so a list of other dishes would only confuse. */
  const misses = (view: SearchView) =>
    view.match !== "exact" &&
    view.nearest.length === 0 &&
    (occasion !== undefined ||
      isAboutSomethingElse(query, view) ||
      (work.talkedAbout !== undefined && !ASKS_FOR_FOOD.test(query)));
  try {
    const input = limitSearch({ query, limit: replies.ON_SCREEN }, state);
    const view = await step(work, "search_restaurants", input, (output) => !misses(output));
    if (misses(view)) {
      if (!occasion && !work.talkedAbout) write(writer, replies.NOT_FOOD[language]);
      if (isWaiting) return await preview(work);
      return write(writer, occasion ? replies.QUESTION.vague[language] : HUNGRY[language]);
    }
    const found = dishesInSearch(view);
    state.known = remember(state.known, [...dishesNearby(view), ...found]);
    state.shown = found.map(({ dish_id }) => dish_id);
    const [best] = found;
    if (best && view.match === "exact" && (!ONLY_LOOKS.test(text) || ASKS_TO_GET.test(text))) {
      const quantity = readPlates(query, best.restaurant);
      const { dish_id } = best;
      if (quantity === 1 && isInCart(cart, dish_id, text)) return await preview(work);
      const done = replies.chosen(best, language);
      return await addDishes(work, cart, [{ dish_id, quantity }], { done });
    }
    const nearest = newNearest(view.nearest, cart);
    if (!nearest && isWaiting && view.match !== "exact") {
      // "Done" and "great" name no dish. They must not lose the preview.
      write(writer, replies.found(view));
      return await preview(work);
    }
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
