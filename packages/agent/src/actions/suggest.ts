import {
  type CartView,
  dishesFor,
  isSmallTalk,
  languageOf,
  type Moment,
  momentAt,
  parseSearchQuery,
  readMoment,
  type Weather,
  wordsIn,
} from "@twiggy/core";
import { dishesInSearch, type KnownDish, remember } from "../memory/state.ts";
import { ASKS_FOR_IDEA, WANTS_IT_NOW, WANTS_OTHER_IDEA } from "../policy/advice.ts";
import { limitSearch } from "../policy/limits.ts";
import { toTake } from "../policy/offer.ts";
import { readPlates } from "../policy/quantity.ts";
import * as replies from "../prompts/replies.ts";
import { addDishes } from "./cart.ts";
import { step, type Work, write } from "./step.ts";

/** Ideas for the time of day and the weather. The menus and the user's limits decide what fits. */

export interface Outside {
  now: Date;
  /** Null when the forecast could not be read. Then the time of day decides. */
  weather: Weather | null;
  city: string;
}

/** The first idea that some restaurant has within every limit of the user. */
async function firstIdea(
  work: Work,
  moment: Moment,
  { plates = 1, isNew = false }: { plates?: number; isNew?: boolean } = {},
): Promise<KnownDish | undefined> {
  const { state } = work;
  const { max_price, priceFor } = state.wishes;
  // "Dinner for 4 under 1500" is the price of all four plates.
  const share = max_price && priceFor !== "plate" ? { max_price: max_price / plates } : {};
  // With a price, the best rated dish that still fits is better than no idea.
  for (const query of [...dishesFor(moment), ...(max_price ? [undefined] : [])]) {
    const wanted = query ? { query } : { sort: "top_rated" as const };
    const input = limitSearch({ ...wanted, limit: 1, ...share }, state);
    const view = await step(work, "search_restaurants", input, ({ match }) => match === "exact");
    const [dish] = view.match === "exact" ? dishesInSearch(view) : [];
    if (!dish || (isNew && state.known.some(({ dish_id }) => dish_id === dish.dish_id))) continue;
    state.known = remember(state.known, [dish]);
    state.shown = [dish.dish_id];
    return dish;
  }
  return undefined;
}

/**
 * "What should I eat now?", "surprise me", "it is raining" or "lunch for 4 under 1500". Returns
 * whether that was the message. Every limit of the user applies to the idea.
 */
export async function suggest(
  work: Work,
  { cart, rest, outside }: { cart: CartView; rest: string; outside: Outside },
): Promise<boolean> {
  const { text, state, writer } = work;
  const isNew = WANTS_OTHER_IDEA.test(rest);
  const asksForIdea = isNew || ASKS_FOR_IDEA.test(rest);
  const others = rest.replace(ASKS_FOR_IDEA, " ").replace(WANTS_OTHER_IDEA, " ");
  const said = readMoment(others, momentAt(outside.now, outside.weather));
  if (!asksForIdea && !said.isNamed) return false;
  if (!wordsIn(parseSearchQuery(said.rest).query).every(isSmallTalk)) return false;
  const plates = readPlates(rest, "");
  const dish = await firstIdea(work, said.moment, { plates, isNew });
  if (!dish) return false;

  const language = languageOf(text);
  const reason = replies.idea(said.moment, said.namesMeal ? null : outside.city, language);
  if (said.namesMeal || plates > 1 || WANTS_IT_NOW.test(rest)) {
    const done = `${reason} ${replies.chosen(dish, language)}`;
    await addDishes(work, cart, [{ dish_id: dish.dish_id, quantity: plates }], { done });
    return true;
  }
  write(writer, `${reason} ${replies.chosen(dish, language)}`);
  state.open = { about: "offer", offer: toTake(dish.dish_id) };
  write(writer, replies.ADD_IT[language]);
  return true;
}

/** One question for "something nice". It names a dish that really is on a menu for this user. */
export async function askWhatKind(work: Work, { now, weather }: Outside): Promise<void> {
  const moment = momentAt(now, weather);
  const dish = await firstIdea(work, moment);
  const language = languageOf(work.text);
  write(
    work.writer,
    dish ? replies.whatKind(dish, moment, language) : replies.QUESTION.vague[language],
  );
}
