import {
  type CartView,
  dishesFor,
  isSmallTalk,
  languageOf,
  type Moment,
  momentAt,
  readMoment,
  type Weather,
  wordsIn,
} from "@twiggy/core";
import { dishesInSearch, type KnownDish, remember } from "../memory/state.ts";
import { ASKS_FOR_IDEA, WANTS_IT_NOW } from "../policy/advice.ts";
import { limitSearch } from "../policy/limits.ts";
import { toTake } from "../policy/offer.ts";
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
async function firstIdea(work: Work, moment: Moment): Promise<KnownDish | undefined> {
  const { state } = work;
  for (const query of dishesFor(moment)) {
    const input = limitSearch({ query, limit: 1 }, state);
    const view = await step(work, "search_restaurants", input, ({ match }) => match === "exact");
    const [dish] = view.match === "exact" ? dishesInSearch(view) : [];
    if (!dish) continue;
    state.known = remember(state.known, [dish]);
    state.shown = [dish.dish_id];
    return dish;
  }
  return undefined;
}

/**
 * "What should I eat now?", "surprise me", "it is raining" or "lunch". Returns whether that was the
 * message. `rest` has no limits any more, and they are applied to every idea.
 */
export async function suggest(
  work: Work,
  { cart, rest, outside }: { cart: CartView; rest: string; outside: Outside },
): Promise<boolean> {
  const { text, state, writer } = work;
  const asksForIdea = ASKS_FOR_IDEA.test(rest);
  const said = readMoment(rest.replace(ASKS_FOR_IDEA, " "), momentAt(outside.now, outside.weather));
  if (!asksForIdea && !said.isNamed) return false;
  if (!wordsIn(said.rest).every(isSmallTalk)) return false;
  const dish = await firstIdea(work, said.moment);
  if (!dish) return false;

  const language = languageOf(text);
  const reason = replies.idea(said.moment, said.namesMeal ? null : outside.city, language);
  if (said.namesMeal || WANTS_IT_NOW.test(rest)) {
    const done = `${reason} ${replies.chosen(dish, language)}`;
    await addDishes(work, cart, [{ dish_id: dish.dish_id, quantity: 1 }], { done });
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
