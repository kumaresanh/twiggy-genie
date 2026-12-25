import type { Nearest } from "@twiggy/core";
import { readConsent } from "./consent.ts";

/** A question that code asked. Accepting it adds this dish and nothing else, and ends in a preview. */
export interface Offer {
  dish_id: string;
  quantity: number;
  /** Take out the food of another restaurant first. */
  replace_cart: boolean;
  /** The one wish this dish misses, and the price, time or spice it has. */
  misses: Pick<Nearest, "limit" | "needed"> | null;
}

export const toReplaceCart = (dish_id: string, quantity: number): Offer => ({
  dish_id,
  quantity,
  replace_cart: true,
  misses: null,
});

export const toTakeNearest = ({ dish, limit, needed }: Nearest, quantity: number): Offer => ({
  dish_id: dish.dish_id,
  quantity,
  replace_cart: false,
  misses: { limit, needed },
});

/** Code offered one dish, so "your suggestion" can only be that one. */
const TAKES_IT =
  /^\W*(?:ok(?:ay)?\W+)?(?:i\s*(?:'|wi)?ll\s+)?take\s+(?:your|the)\s+(?:first\s+)?suggestion\W*$/i;
const LONGEST_ANSWER_WORDS = 8;
const NOT_AN_ANSWER = /\?|\b(?:no|not|nahi|don['’]?t|too|under|below|less)\b/i;

/** "Yes", or the number that was asked for: "290 is fine", "ok 45 minutes". */
export function acceptsOffer(text: string, { misses }: Offer): boolean {
  if (readConsent(text) === "yes" || TAKES_IT.test(text.replaceAll("’", "'"))) return true;
  const words = text.trim().split(/\s+/);
  return (
    misses !== null &&
    words.length <= LONGEST_ANSWER_WORDS &&
    !NOT_AN_ANSWER.test(text) &&
    words.some((word) => Number(word.replace(/[₹,.]/g, "")) === misses.needed)
  );
}
