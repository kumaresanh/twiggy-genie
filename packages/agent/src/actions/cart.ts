import type { CartView } from "@twiggy/core";
import { limitChange } from "../policy/limits.ts";
import { type Offer, toReplaceCart, wishesAfter } from "../policy/offer.ts";
import { readNewQuantity } from "../policy/quantity.ts";
import * as replies from "../prompts/replies.ts";
import { Refusal } from "../tools/connection.ts";
import { preview } from "./checkout.ts";
import { step, type Work, write, writeRefusal } from "./step.ts";

/** Changes to the cart that need no judgement. Each one ends in a preview or a reason. */

/** "Make it two" with one dish in the cart. Returns whether that was the message. */
export async function changeQuantity(work: Work, cart: CartView): Promise<boolean> {
  const quantity = readNewQuantity(work.text);
  const [item, ...others] = cart.items;
  if (quantity === null || !item || others.length > 0) return false;
  const { dish_id, name } = item;
  const change = { quantity, rewrites: dish_id, now: cart.items, before: cart.items };
  try {
    await step(work, "update_cart_item", { dish_id, quantity, ...limitChange(work.state, change) });
  } catch (error) {
    // No preview here: its "yes" would order the old number.
    writeRefusal(work.writer, error);
    return true;
  }
  write(work.writer, replies.quantityChanged(name, quantity));
  await preview(work);
  return true;
}

type Plates = Pick<Offer, "dish_id" | "quantity">;

/** Adds dishes that code could choose without a model: from the list, the usual, or an offer. */
export async function addDishes(
  work: Work,
  cart: CartView,
  dishes: Plates[],
  { done, replace_cart = false }: { done: string; replace_cart?: boolean },
): Promise<void> {
  const { state, writer } = work;
  const before = replace_cart ? [] : cart.items;
  let now = before;
  for (const [index, { dish_id, quantity }] of dishes.entries()) {
    const limits = limitChange(state, { quantity, rewrites: undefined, now, before });
    const input = { dish_id, quantity, replace_cart: replace_cart && index === 0, ...limits };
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
  write(writer, done);
  await preview(work);
}

/** The user said yes to a question that code asked, so the wish it was about is settled. */
export async function takeOffer(work: Work, cart: CartView, offer: Offer): Promise<void> {
  const { state } = work;
  state.wishes = wishesAfter(state.wishes, offer);
  const dish = state.known.find(({ dish_id }) => dish_id === offer.dish_id);
  await addDishes(work, cart, [offer], {
    done: dish ? replies.chosen(dish, replies.languageOf(work.text)) : replies.ADDED,
    replace_cart: offer.replace_cart,
  });
}
