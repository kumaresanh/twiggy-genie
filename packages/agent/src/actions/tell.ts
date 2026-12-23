import { type CartView, hindiToLatin, type OrderView } from "@twiggy/core";
import type { Said } from "../ask-model.ts";
import type { KnownDish } from "../memory/state.ts";
import { ASKS_ABOUT_A_DISH } from "../policy/limits.ts";
import { asksSomething } from "../policy/speech.ts";
import * as replies from "../prompts/replies.ts";
import type { Turn } from "../tools/toolbox.ts";
import { cartOrOrder } from "../without-model.ts";
import { type Work, write } from "./step.ts";

const MOST_TOLD = 3;

/**
 * The model has chosen and spoken. Now code adds what is true about it: what a tool refused or
 * could not find, the state of an order, and the facts of each dish. Returns whether it did.
 */
export function tellFacts(
  { text, writer }: Work,
  turn: Turn,
  said: Said,
  { cart, orders }: { cart: CartView; orders: OrderView[] },
): boolean {
  if (turn.question || turn.state.open) return false;
  if (turn.tell && !turn.needsPreview) {
    write(writer, turn.tell);
    return true;
  }
  const asked = said.leftOut.length > 0 || asksSomething(text);
  const line = asked && !turn.needsPreview ? cartOrOrder(text, turn.cart, orders) : null;
  const language = replies.languageOf(text);
  // "What desserts do you have?" got its cards from a tool. "Is it spicy?" is about the cart.
  const isAboutCart = asked && (!turn.outcome || ASKS_ABOUT_A_DISH.test(hindiToLatin(text)));
  const dishes = dishesToTell(turn, cart, said, isAboutCart);
  const facts = dishes.map((dish) => replies.chosen(dish, language));
  const lines = line ? [line] : facts.slice(0, MOST_TOLD);
  if (lines.length > 0) write(writer, lines.join("\n"));
  return lines.length > 0;
}

/** What the model added, or else what it named, or else what is in the cart. */
function dishesToTell(turn: Turn, before: CartView, said: Said, isAboutCart: boolean): KnownDish[] {
  const { known } = turn.state;
  const inside = ({ items }: Pick<CartView, "items">) =>
    known.filter((dish) => items.some(({ dish_id }) => dish_id === dish.dish_id));
  if (turn.needsPreview) {
    const old = new Set(before.items.map(({ dish_id }) => dish_id));
    return inside({ items: turn.cart.items.filter(({ dish_id }) => !old.has(dish_id)) });
  }
  const newestOfName = new Map(known.map((dish) => [dish.name, dish]));
  const named = [...newestOfName.values()].filter(({ name }) => said.text.includes(name));
  return named.length > 0 || !isAboutCart ? named : inside(turn.cart);
}
