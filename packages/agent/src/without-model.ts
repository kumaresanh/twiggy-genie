import {
  type CartView,
  isOnlyElsewhere,
  isSmallTalk,
  lacksRestaurant,
  languageOf,
  missingWords,
  type OrderView,
  parseSearchQuery,
  SEARCH_ONE_DISH,
  type SearchView,
  wordsIn,
} from "@twiggy/core";
import { addDishes } from "./actions/cart.ts";
import { preview } from "./actions/checkout.ts";
import { step, type Work, write, writeRefusal } from "./actions/step.ts";
import {
  type ConversationState,
  dishesInSearch,
  dishesNearby,
  type KnownDish,
  remember,
} from "./memory/state.ts";
import type { Usual } from "./memory/usual.ts";
import { readChoice } from "./policy/choice.ts";
import { hasWish, limitSearch, type Wishes } from "./policy/limits.ts";
import { newNearest, toTakeNearest } from "./policy/offer.ts";
import { readPlates } from "./policy/quantity.ts";
import * as replies from "./prompts/replies.ts";
import { HUNGRY } from "./prompts/talk.ts";

/**
 * What code does without an AI model. `answerClearly` runs first: a message that fits the menu word
 * by word needs no judgement. `answerWithoutModel` runs last, when no model could answer.
 */

/** To find one restaurant that has several dishes. */
const MOST_RESTAURANTS = 20;
const MOST_DISHES = 5;
const ASKS_FOR_USUAL = /\b(?:usual|same\s+as\s+always|wahi)\b/i;
const ASKS_FOR_LAST =
  /\b(?:repeat|reorder)\b|\bsame\s+as\s+(?:last|before)\b|\b(?:last|previous|pichla)\s+order\s+(?:again|phir|dobara)\b/i;
const ASKS_FOR_CART =
  /\b(?:what|show|see|check|view|kya|kitna|how\s+much)\b.*\b(?:cart|basket|total|bill)\b|^\W*(?:my\s+)?(?:cart|total|bill)\W*$|\b(?:total|bill)\s+(?:kitna|kya)\b/i;
const ASKS_FOR_ORDER =
  /\btrack\b|\b(?:where|when|status|kahan?|kab)\b.*\b(?:order|food|delivery|khana|it)\b|\border\s+(?:status|kahan?|kab)\b/i;
/** "Can you get me a dosa?" is a request, although it ends in a question mark. */
const ASKS_TO_GET =
  /\b(?:can|could|will|would|may)\s+(?:you|u|i|we)\s+(?:please\s+)?(?:get|order|bring|have|give|send|add)\b/i;
/** With one of these, unknown words are most likely a dish that nobody here has. */
const ASKS_FOR_FOOD =
  /\b(?:want|order|get|need|give|bring|crav\w+|eat|find|show|add|try|chahiye|manga\w*|de\s?do|dena|mil(?:eg[ai]|t[ai])|available|in\s+stock|hai(?:\s+kya)?\W*$|bhej\w*|khana|khila\w*|dikha\w*)\b/i;
/** Then every wish of the chat counts, and not only those in this message. */
const LEAVES_IT_OPEN =
  /\b(?:you\s+(?:choose|pick|decide)|your\s+choice|surprise\s+me|any(?:thing|\s+one)|kuch\s+bhi)\b/i;

/** These want a list to look at. Anything else that names food wants the food. */
const ONLY_LOOKS =
  /\?|\b(?:show|find|search|list|see|browse|which|what|options?|menu|dikha\w*|batao)\b/i;
const wantsIt = (text: string) => !ONLY_LOOKS.test(text) || ASKS_TO_GET.test(text);

const ASKS_WHAT_IS_IN_IT =
  /\bwhat\b.*\b(?:my|the)\s+order\b|\bwhat\s+(?:did|have)\s+i\s+order(?:ed)?\b/i;
const ASKS_TO_REMOVE = /^\W*(?:please\s+)?(?:remove|delete|take\s+out|hata\w*|nikal\w*)\b/i;

interface Known {
  /** The message without the limits that are already noted. */
  rest: string;
  /** What this message asks for, such as a price or a taste. */
  wishes: Wishes;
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
  const isEmpty = cart.items.length === 0;
  const asksWhat = ASKS_WHAT_IS_IN_IT.test(text);
  if (ASKS_FOR_CART.test(text) || (asksWhat && !isEmpty)) return replies.cart(cart);
  if (isEmpty && ASKS_TO_REMOVE.test(text))
    return replies.QUESTION.nothing_to_change[languageOf(text)];
  const [latest] = orders;
  if (asksWhat && latest) return replies.contentsOf(latest);
  if (!ASKS_FOR_ORDER.test(text)) return null;
  return latest ? replies.statusOf(latest) : replies.NO_ORDERS;
}

/** The dish that "the first one" means in the list on the screen. */
export const pickedDish = (text: string, { shown }: Pick<ConversationState, "shown">) =>
  shown[readChoice(text) ?? -1];

const isContent = (word: string) => !isSmallTalk(word);
const namesFood = (text: string) => wordsIn(parseSearchQuery(text).query).some(isContent);

/** What to search for. A long message is cut between two words. */
const queryFrom = (text: string) => /^.{0,200}(?!\S)/s.exec(text.trim())?.[0] ?? "";

const ONE_MORE = /\b(?:another|more|again|extra|also|aur|too)\b/i;
/** Naming a dish that is in the cart means that dish, and not one more plate. */
const isInCart = (cart: CartView, dishId: string, text: string) =>
  !ONE_MORE.test(text) && cart.items.some(({ dish_id }) => dish_id === dishId);

/**
 * Does what a clear message asks: a question about the cart, a pick from the list, the usual, or
 * dishes that the menus have exactly as asked. Returns whether it did. Everything else changes
 * nothing here and goes on to the model.
 */
export async function answerClearly(work: Work, known: Known): Promise<boolean> {
  const { text, state, writer } = work;
  const { rest, cart, orders, usual, isWaiting } = known;
  const line = cartOrOrder(rest, cart, orders);
  if (line) {
    // The question took the preview away, so it comes again. It also shows the cart and the total.
    if (!isWaiting || !ASKS_FOR_CART.test(rest)) write(writer, line);
    if (isWaiting) await preview(work);
    return true;
  }
  if (cart.items.length === 0 && ASKS_FOR_LAST.test(text)) {
    const [last] = orders;
    if (last) await addDishes(work, cart, last.items, { done: replies.lastTime(last) });
    else write(writer, replies.NO_ORDERS);
    return true;
  }
  if (usual && cart.items.length === 0 && ASKS_FOR_USUAL.test(text)) {
    const { restaurant, items } = usual.order;
    await addDishes(work, cart, items, { done: replies.usual(restaurant.name) });
    return true;
  }
  const picked = pickedDish(text, state);
  const dish = state.known.find(({ dish_id }) => dish_id === picked);
  if (dish) {
    await addOrShow(work, cart, dish, 1);
    return true;
  }
  const query = queryFrom(rest.replace(LEAVES_IT_OPEN, " "));
  const wishes = LEAVES_IT_OPEN.test(rest) ? state.wishes : known.wishes;
  if (!namesFood(query) && !hasWish(wishes)) return false;
  try {
    const view = await addExact(work, cart, query);
    if (!view || (await addTogether(work, cart, query))) return true;
    work.missing = missingWords(view);
    work.wantsFood = knownWords(view) > 0 || ASKS_FOR_FOOD.test(query);
    if (isExact(view) || !isUnderstood(view)) return false;
    await tellNearby(work, known, view);
    return true;
  } catch (error) {
    writeRefusal(writer, error);
    return true;
  }
}

async function addOrShow(
  work: Work,
  cart: CartView,
  dish: KnownDish,
  quantity: number,
): Promise<void> {
  const { dish_id } = dish;
  if (quantity === 1 && isInCart(cart, dish_id, work.text)) return preview(work);
  const done = replies.chosen(dish, languageOf(work.text));
  return addDishes(work, cart, [{ dish_id, quantity }], { done });
}

const isExact = ({ match }: SearchView) => match === "exact";
const unknownWords = ({ notes }: SearchView) => notes.join(" ").match(/“/g)?.length ?? 0;
const knownWords = (view: SearchView) => new Set(view.applied.words).size - unknownWords(view);
/**
 * The menus know every word of the wish, and still nothing fits. A model may search on with fewer
 * words, and then nobody says why the wish itself is not possible.
 */
const isUnderstood = (view: SearchView) =>
  lacksRestaurant(view) ||
  isOnlyElsewhere(view) ||
  !(missingWords(view) || view.notes.includes(SEARCH_ONE_DISH));

function learn({ state }: Work, view: SearchView) {
  const found = dishesInSearch(view);
  state.known = remember(state.known, [...dishesNearby(view), ...found]);
  return found;
}

/**
 * One dish, or a list to look at. More food comes from the restaurant in the cart if it can. Returns
 * the search when it was not enough, and null when the message has its answer.
 */
async function addExact(work: Work, cart: CartView, query: string): Promise<SearchView | null> {
  const { text, state, writer } = work;
  const search = (words: string, isUseful: (view: SearchView) => boolean) => {
    const input = limitSearch({ query: words, limit: replies.ON_SCREEN }, state);
    return step(work, "search_restaurants", input, isUseful);
  };
  const isMore = cart.restaurant !== null && wantsIt(text);
  const inside = isMore ? await search(`${query} ${cart.restaurant?.name}`, isExact) : null;
  const view = inside && isExact(inside) ? inside : await search(query, isUnderstood);
  const [best, ...others] = isExact(view) ? learn(work, view) : [];
  if (!best) return view;
  state.shown = [best, ...others].map(({ dish_id }) => dish_id);
  if (wantsIt(text)) await addOrShow(work, cart, best, readPlates(query, best.restaurant));
  // What a question asks about the dishes is for the model.
  else if (/\?/.test(text)) return view;
  else write(writer, replies.LIST[languageOf(text)]);
  return null;
}

const BETWEEN_DISHES = /[,&+]|\b(?:and|aur|plus|with)\b/i;

/** "2 masala dosa and an idli sambar", from one restaurant that has them all. */
async function addTogether(work: Work, cart: CartView, query: string): Promise<boolean> {
  const { text, state } = work;
  const parts = query
    .split(BETWEEN_DISHES)
    .map((part) => part.trim())
    .filter(namesFood);
  if (parts.length < 2 || parts.length > MOST_DISHES || !wantsIt(text)) return false;
  const views: SearchView[] = [];
  for (const part of parts) {
    const input = limitSearch({ query: part, limit: MOST_RESTAURANTS }, state);
    const view = await step(work, "search_restaurants", input, isExact);
    if (!isExact(view)) return false;
    views.push(view);
  }
  const inAll = views[0]?.restaurants.filter(({ restaurant_id }) =>
    views.every(({ restaurants }) =>
      restaurants.some((one) => one.restaurant_id === restaurant_id),
    ),
  );
  const current = cart.restaurant?.restaurant_id;
  const place = inAll?.find(({ restaurant_id }) => !current || restaurant_id === current);
  if (!place) return false;
  const chosen = views.map((view, index) => {
    const [dish] = learn(work, {
      ...view,
      restaurants: view.restaurants.filter((one) => one.restaurant_id === place.restaurant_id),
    });
    return { dish, quantity: readPlates(parts[index] ?? "", place.name) };
  });
  const language = languageOf(text);
  await addDishes(
    work,
    cart,
    chosen.flatMap(({ dish, quantity }) => (dish ? [{ dish_id: dish.dish_id, quantity }] : [])),
    {
      done: chosen.flatMap(({ dish }) => (dish ? [replies.chosen(dish, language)] : [])).join("\n"),
    },
  );
  return true;
}

/** The message is not clear, and no model answered, for example because the free limit is used up. */
export async function answerWithoutModel(work: Work, known: Known): Promise<void> {
  const { text, writer } = work;
  if (wordsIn(known.rest).every(isSmallTalk)) {
    if (known.cart.items.length > 0) return preview(work);
    const language = languageOf(text);
    if (work.talkedAbout) return write(writer, HUNGRY[language]);
    return write(writer, replies.QUESTION.vague[language]);
  }
  return searchNearby(work, known);
}

/** "Tell me about quantum physics": no menu knows one of its words, and it asks for no food. */
function isAboutSomethingElse(query: string, view: SearchView): boolean {
  const words = wordsIn(query).filter(isContent);
  const isUnknown = unknownWords(view) >= words.length && !isOnlyElsewhere(view);
  return words.length > 1 && isUnknown && !ASKS_FOR_FOOD.test(query);
}

async function searchNearby(work: Work, known: Known): Promise<void> {
  const { text, state, writer } = work;
  const query = queryFrom(known.rest);
  const language = languageOf(text);
  /** The words were no wish for food, so a list of other dishes would only confuse. */
  const misses = (view: SearchView) =>
    view.match !== "exact" &&
    view.nearest.length === 0 &&
    (isAboutSomethingElse(query, view) ||
      (work.talkedAbout !== undefined && !ASKS_FOR_FOOD.test(query)));
  try {
    const input = limitSearch({ query, limit: replies.ON_SCREEN }, state);
    const view = await step(work, "search_restaurants", input, (output) => !misses(output));
    if (misses(view)) {
      if (!work.talkedAbout) write(writer, replies.NOT_FOOD[language]);
      if (known.isWaiting) return await preview(work);
      return write(writer, HUNGRY[language]);
    }
    await tellNearby(work, known, view);
  } catch (error) {
    writeRefusal(writer, error);
  }
}

/** Says what is missing or closest, and lists what fits every limit. */
async function tellNearby(
  work: Work,
  { rest, cart, isWaiting }: Known,
  view: SearchView,
): Promise<void> {
  const { state, writer } = work;
  state.shown = learn(work, view).map(({ dish_id }) => dish_id);
  const nearest = newNearest(view.nearest, cart);
  if (!nearest && isWaiting && !isExact(view)) {
    // "Done" and "great" name no dish. They must not lose the preview.
    write(writer, replies.found(view));
    return preview(work);
  }
  if (!nearest) {
    const result = isExact(view) ? replies.SEE_ABOVE : replies.found(view);
    return write(writer, `${result} ${replies.nextStep(view)}`);
  }
  const offer = toTakeNearest(nearest, readPlates(rest, nearest.restaurant.name));
  state.open = { about: "offer", offer };
  write(writer, replies.takeNearest(nearest));
}
