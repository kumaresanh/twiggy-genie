import {
  type CartView,
  hindiToLatin,
  languageOf,
  type OrderView,
  withoutMissingWords,
} from "@twiggy/core";
import type { Said } from "../ask-model.ts";
import type { KnownDish } from "../memory/state.ts";
import { ASKS_ABOUT_A_DISH } from "../policy/limits.ts";
import { toTake } from "../policy/offer.ts";
import { asksSomething } from "../policy/speech.ts";
import * as replies from "../prompts/replies.ts";
import { hasPreview, type Turn } from "../tools/toolbox.ts";
import { cartOrOrder } from "../without-model.ts";
import { type Work, write } from "./step.ts";

const MOST_TOLD = 3;
/** "Is it spicy?" and "how long will it take" mean the dish we talk about. */
const POINTS_BACK = /\b(?:it|its|this|these|they|them|yeh|ye|is\s?me|isk[aei])\b/i;

/**
 * The model has chosen and spoken. Now code adds what is true about it: what a tool refused or
 * could not find, the state of an order, and the facts of each dish. Returns whether it did.
 */
export function tellFacts(
  { text, state, writer, missing }: Work,
  turn: Turn,
  said: Said,
  { cart, orders }: { cart: CartView; orders: OrderView[] },
): boolean {
  const isPreview = hasPreview(turn);
  if (missing && turn.outcome && !turn.tell?.includes(missing)) {
    write(writer, missing);
    turn.tell &&= withoutMissingWords(turn.tell);
  }
  if (!isPreview && (turn.question || turn.state.open)) return false;
  // A preview does not show what was refused after its last dish.
  if (turn.tell) write(writer, turn.tell);
  if (turn.tell && !isPreview) return true;
  const asked = said.leftOut.length > 0 || asksSomething(text);
  const line = asked && !isPreview ? cartOrOrder(text, turn.cart, orders) : null;
  const language = languageOf(text);
  const latin = hindiToLatin(text);
  const pointsBack = asked && (POINTS_BACK.test(latin) || ASKS_ABOUT_A_DISH.test(latin));
  const dishes = dishesToTell(turn, cart, said, pointsBack);
  const facts = dishes.map((dish) => replies.chosen(dish, language));
  const lines = line ? [line] : facts.slice(0, MOST_TOLD);
  if (lines.length > 0) write(writer, lines.join("\n"));
  // Words alone would leave "yes" and "make it two" without a dish.
  const [only, another] = line ? [] : dishes;
  const isNew = only && !turn.cart.items.some(({ dish_id }) => dish_id === only.dish_id);
  if (isNew && !another && !isPreview) {
    state.open = { about: "offer", offer: toTake(only.dish_id) };
    turn.question = replies.ADD_IT[language];
  }
  return lines.length > 0;
}

/** What the model added, or else what it named, or else the cart, or else the list on the screen. */
function dishesToTell(turn: Turn, before: CartView, said: Said, pointsBack: boolean): KnownDish[] {
  const { known, shown } = turn.state;
  const inside = ({ items }: Pick<CartView, "items">) =>
    known.filter((dish) => items.some(({ dish_id }) => dish_id === dish.dish_id));
  if (hasPreview(turn)) {
    const old = new Set(before.items.map(({ dish_id }) => dish_id));
    return inside({ items: turn.cart.items.filter(({ dish_id }) => !old.has(dish_id)) });
  }
  const newestOfName = new Map(known.map((dish) => [dish.name, dish]));
  const named = [...newestOfName.values()].filter(({ name }) => said.text.includes(name));
  if (named.length > 0) return named;
  // It searched, and then only said something kind. The best result is what it can offer.
  const [best] = turn.outcome && !said.question ? shown : [];
  if (!pointsBack) return known.filter(({ dish_id }) => dish_id === best);
  if (turn.cart.items.length > 0) return inside(turn.cart);
  return known.filter(({ dish_id }) => shown.includes(dish_id));
}
