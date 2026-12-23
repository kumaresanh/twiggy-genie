import type { CartView, OrderView } from "@twiggy/core";
import type { Said } from "../ask-model.ts";
import type { KnownDish } from "../memory/state.ts";
import * as replies from "../prompts/replies.ts";
import type { Turn } from "../tools/toolbox.ts";
import { cartOrOrder } from "../without-model.ts";
import { type Work, write } from "./step.ts";

const MOST_TOLD = 3;
const ASKS = /\?|^\s*(?:is|are|does|do|can|will|how|what|which|why|kya|kitn\w*)\b/i;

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
  const asked = said.leftOut.length > 0 || ASKS.test(text);
  const line = asked && !turn.needsPreview ? cartOrOrder(text, turn.cart, orders) : null;
  const language = replies.languageOf(text);
  const facts = dishesToTell(turn, cart, said, asked).map((dish) => replies.chosen(dish, language));
  const lines = line ? [line] : facts.slice(0, MOST_TOLD);
  if (lines.length > 0) write(writer, lines.join("\n"));
  return lines.length > 0;
}

/** What the model added, or else what it named. "Is it spicy?" is about the cart. */
function dishesToTell(turn: Turn, before: CartView, said: Said, asked: boolean): KnownDish[] {
  const { known } = turn.state;
  const inside = ({ items }: Pick<CartView, "items">) =>
    known.filter((dish) => items.some(({ dish_id }) => dish_id === dish.dish_id));
  if (turn.needsPreview) {
    const old = new Set(before.items.map(({ dish_id }) => dish_id));
    return inside({ items: turn.cart.items.filter(({ dish_id }) => !old.has(dish_id)) });
  }
  const newestOfName = new Map(known.map((dish) => [dish.name, dish]));
  const named = [...newestOfName.values()].filter(({ name }) => said.text.includes(name));
  return named.length > 0 || !asked ? named : inside(turn.cart);
}
