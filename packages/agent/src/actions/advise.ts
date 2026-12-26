import { type CartView, languageOf } from "@twiggy/core";
import { asksForAdvice, bestOf } from "../policy/advice.ts";
import { toTake } from "../policy/offer.ts";
import * as replies from "../prompts/replies.ts";
import { preview } from "./checkout.ts";
import { type Work, write } from "./step.ts";

/** Helps to choose from the list on the screen. Returns whether that was the message. */
export async function advise(work: Work, cart: CartView): Promise<boolean> {
  const { text, state, writer } = work;
  const listed = state.shown
    .slice(0, replies.ON_SCREEN)
    .flatMap((id) => state.known.find(({ dish_id }) => dish_id === id) ?? []);
  const dishes = listed.slice(0, asksForAdvice(text, listed.length) ?? 0);
  const best = bestOf(dishes);
  if (!best) return false;

  const language = languageOf(text);
  const facts = dishes.map((dish) => replies.chosen(dish, language));
  write(writer, facts.join("\n"));
  if (dishes.length > 1) write(writer, replies.myPick(best, language));
  if (cart.items.some(({ dish_id }) => dish_id === best.dish_id)) {
    await preview(work);
    return true;
  }
  state.open = { about: "offer", offer: toTake(best.dish_id) };
  write(writer, replies.ADD_IT[language]);
  return true;
}
