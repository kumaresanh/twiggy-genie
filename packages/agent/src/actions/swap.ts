import { type CartView, dishFamily, isSmallTalk, languageOf, wordsIn } from "@twiggy/core";
import { dishesInSearch, type KnownDish, remember } from "../memory/state.ts";
import { lastingWishes, limitSearch, readLimits, type Wishes } from "../policy/limits.ts";
import { toReplaceCart } from "../policy/offer.ts";
import * as replies from "../prompts/replies.ts";
import { addDishes } from "./cart.ts";
import { preview } from "./checkout.ts";
import { step, type Work, write } from "./step.ts";

type Line = CartView["items"][number];

/** "Less spicy" and "cheaper" compare with the dish that goes out. */
function comparedWith(old: Line, spice: number | null | undefined, wanted: string): Wishes {
  const { wishes } = readLimits(wanted);
  const { min_spice, max_spice, sort } = wishes;
  const { max_price = old.price } = wishes;
  return {
    ...wishes,
    ...(sort === "cheapest" && {
      max_price: Math.min(max_price, old.price - 1),
      priceFor: "plate",
    }),
    ...(spice && max_spice !== undefined && { max_spice: Math.min(max_spice, spice - 1) }),
    ...(spice &&
      min_spice !== undefined && { min_spice: Math.min(5, Math.max(min_spice, spice + 1)) }),
  };
}

/** Finds another dish and changes both in one step. Same restaurant first, as one order needs. */
export async function swap(work: Work, cart: CartView, old: Line, wanted: string): Promise<true> {
  const { state, writer, text } = work;
  const language = languageOf(text);
  const { restaurant, items } = cart;
  const spice = state.known.find(({ dish_id }) => dish_id === old.dish_id)?.spice_level;
  state.wishes = { ...lastingWishes(state.wishes), ...comparedWith(old, spice, wanted) };

  async function find(food: string, place: string): Promise<KnownDish | undefined> {
    const input = limitSearch(
      { query: `${food} ${place}`.trim(), limit: replies.ON_SCREEN },
      state,
    );
    const isNew = ({ dish_id, name }: KnownDish) =>
      dishFamily(name) !== dishFamily(old.name) && !items.some((item) => item.dish_id === dish_id);
    const view = await step(
      work,
      "search_restaurants",
      input,
      (output) => output.match === "exact" && dishesInSearch(output).some(isNew),
    );
    if (view.match !== "exact") return undefined;
    const dishes = dishesInSearch(view);
    state.known = remember(state.known, dishes);
    return dishes.find(isNew);
  }

  const namesFood = wordsIn(readLimits(wanted).rest).some((word) => !isSmallTalk(word));
  const place = restaurant?.name ?? "";
  const here = namesFood
    ? await find(wanted, place)
    : ((await find(dishFamily(old.name).split(" ").at(-1) ?? "", place)) ??
      (await find("", place)));
  if (here) {
    const { dish_id } = here;
    const plates = { dish_id, quantity: old.quantity, replaces_dish_id: old.dish_id };
    await addDishes(work, cart, [plates], {
      done: replies.swapped(old.name, here, language),
    });
    return true;
  }
  const elsewhere = items.length === 1 ? await find(namesFood ? wanted : "", "") : undefined;
  if (elsewhere) {
    const offer = toReplaceCart(elsewhere.dish_id, old.quantity);
    state.open = { about: "offer", offer };
    write(writer, replies.chosen(elsewhere, language));
    write(writer, replies.replaceCart(cart, elsewhere));
    return true;
  }
  write(writer, replies.nothingToSwap(old.name, place, language));
  state.wishes = lastingWishes(state.wishes);
  await preview(work);
  return true;
}
