import { type CartView, languageOf } from "@twiggy/core";
import { limitChange } from "../policy/limits.ts";
import { type Offer, toReplaceCart, wishesAfter } from "../policy/offer.ts";
import * as replies from "../prompts/replies.ts";
import { Refusal } from "../tools/connection.ts";
import { preview } from "./checkout.ts";
import { step, type Work, write, writeRefusal } from "./step.ts";

/** Dishes that go into the cart without a model. Each time it ends in a preview or a reason. */

interface Plates {
  dish_id: string;
  quantity: number;
  /** Goes out of the cart in the same step. */
  replaces_dish_id?: string;
}

/** Adds dishes that code could choose without a model: from the list, the usual, or an offer. */
export async function addDishes(
  work: Work,
  cart: CartView,
  dishes: Plates[],
  { done, replace_cart = false }: { done?: string; replace_cart?: boolean } = {},
): Promise<void> {
  const { state, writer } = work;
  const before = replace_cart ? [] : cart.items;
  let now = before;
  for (const [index, plates] of dishes.entries()) {
    const { dish_id, quantity, replaces_dish_id: rewrites } = plates;
    const limits = limitChange(state, { quantity, rewrites, now, before });
    const input = {
      dish_id,
      quantity,
      ...(rewrites && { replaces_dish_id: rewrites }),
      replace_cart: replace_cart && index === 0,
      ...limits,
    };
    try {
      now = (await step(work, "add_to_cart", input)).items;
    } catch (error) {
      const dish = state.known.find((known) => known.dish_id === dish_id);
      if (dish && error instanceof Refusal && error.code === "CART_RESTAURANT_CONFLICT") {
        state.open = { about: "offer", offer: toReplaceCart(dish_id, quantity) };
        return write(writer, replies.replaceCart(cart, dish));
      }
      writeRefusal(writer, error);
      if (now !== before) await preview(work);
      return;
    }
  }
  if (done) write(writer, done);
  await preview(work);
}

/** The user said yes to a question that code asked, so the wish it was about is settled. */
export async function takeOffer(work: Work, cart: CartView, offer: Offer): Promise<void> {
  const { state, text } = work;
  state.wishes = wishesAfter(state.wishes, offer);
  const dish = state.known.find(({ dish_id }) => dish_id === offer.dish_id);
  await addDishes(work, cart, [offer], {
    ...(dish && { done: replies.chosen(dish, languageOf(text)) }),
    replace_cart: offer.replace_cart,
  });
}
