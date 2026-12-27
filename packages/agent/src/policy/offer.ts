import { type CartView, type Nearest, wordsIn } from "@twiggy/core";
import { readCartChange } from "./cart-change.ts";
import { isPlainSpoken, readConsent } from "./consent.ts";
import type { Wishes } from "./limits.ts";

/** A question that code asked. Accepting it adds this dish and nothing else, and ends in a preview. */
export interface Offer {
  dish_id: string;
  quantity: number;
  /** Take out the food of another restaurant first. */
  replace_cart: boolean;
  /** The one wish this dish misses, and the price, time or spice it has. */
  misses: Pick<Nearest, "limit" | "needed"> | null;
}

export const toTake = (dish_id: string): Offer => ({
  dish_id,
  quantity: 1,
  replace_cart: false,
  misses: null,
});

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

/** The first one the user does not have yet. Offering it again would only add a second plate. */
export const newNearest = (nearest: Nearest[], { items }: CartView) =>
  nearest.find(({ dish }) => !items.some(({ dish_id }) => dish_id === dish.dish_id));

/**
 * A yes to "it costs ₹290" settles "under 200". The model may search with a tighter limit of its
 * own, and then the user's limit is not missed and stays.
 */
export function wishesAfter(wishes: Wishes, { misses }: Offer): Wishes {
  if (!misses) return wishes;
  const { [misses.limit]: wished, ...others } = wishes;
  if (wished === undefined) return wishes;
  const isMissed = misses.limit === "min_spice" ? misses.needed < wished : misses.needed > wished;
  return isMissed ? others : wishes;
}

/** Code offered one dish, so "your suggestion" can only be that one. */
const TAKES_IT =
  /^\W*(?:ok(?:ay)?\W+)?(?:i\s*(?:'|wi)?ll\s+)?take\s+(?:your|the)\s+(?:first\s+)?suggestion\W*$/i;
/** "Ok add", "haan daal do" and "wahi de do". For an order these are no yes, only for the cart. */
const ADDS_IT =
  /^(?:(?:ok|okay|yes|haa?n?|ji|please|bhai|theek hai) )*(?:(?:add|daal|laga)(?: (?:it|this|that|please)| ?ka?r ?do| ?do)?|(?:wahi|yeh?) (?:de|kar|bhej|laga) ?do)$/;
const LONGEST_ANSWER_WORDS = 8;
const NOT_AN_ANSWER = /\?|\b(?:no|not|nahi|don['’]?t|too|under|below|less)\b/i;

/** "Yes", or the number that was asked for: "290 is fine", "ok 45 minutes". */
function acceptsOffer(text: string, { misses }: Offer): boolean {
  if (readConsent(text) === "yes" || TAKES_IT.test(text.replaceAll("’", "'"))) return true;
  if (isPlainSpoken(text) && ADDS_IT.test(wordsIn(text).join(" "))) return true;
  const words = text.trim().split(/\s+/);
  return (
    misses !== null &&
    words.length <= LONGEST_ANSWER_WORDS &&
    !NOT_AN_ANSWER.test(text) &&
    words.some((word) => Number(word.replace(/[₹,.]/g, "")) === misses.needed)
  );
}

/** How many plates of the offered dish the answer takes. "Make it two" takes two. Null for no yes. */
export function platesOffered(text: string, offer: Offer): number | null {
  if (acceptsOffer(text, offer)) return offer.quantity;
  const change = readCartChange(text);
  return change && "to" in change && change.to > 0 ? change.to : null;
}
