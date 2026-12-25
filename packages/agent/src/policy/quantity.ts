import { isSmallTalk, numberWord, parseSearchQuery, wordsIn } from "@twiggy/core";
import { isPlainSpoken } from "./consent.ts";

const POLITE = "(?:please|ok|okay|yes|yeah|haan|no|and|but|par|lekin|actually|sorry|can you)";
const MAKE_IT = new RegExp(
  `^(?:${POLITE} )*(?:make|change) (?:it|that|this)(?: to)? (\\w+)(?: please)?$`,
);
const KAR_DO = new RegExp(`^(?:${POLITE} )*(?:(?:ise|isko|ye|yeh) )?(\\w+) kar (?:do|dijiye)$`);

/** Also "2x idli" and "idli x2". */
const TIMES = /^(?:x\d{1,2}|\d{1,2}x)$/;
const amountOf = (word = "") =>
  /^\d{1,2}$/.test(word) || TIMES.test(word) ? Number(word.replace("x", "")) : numberWord(word);

/** "Make it two" needs no judgement when the cart has one dish. Null for anything less clear. */
export function readNewQuantity(text: string): number | null {
  if (!isPlainSpoken(text)) return null;
  const words = wordsIn(text).join(" ");
  const english = MAKE_IT.exec(words)?.[1];
  const hindi = KAR_DO.exec(words)?.[1];
  const quantity = amountOf(english ?? hindi);
  return quantity && Number.isInteger(quantity) ? quantity : null;
}

/**
 * How many plates a request names: "10 paneer biryanis", "do plate idli", "biryani for two". One when
 * it says nothing. `place` is taken out first, because "Spice House 7" is a name and not a number.
 */
export function readPlates(text: string, place: string): number {
  const request = text.toLowerCase().replace(place.toLowerCase(), " ");
  const words = wordsIn(parseSearchQuery(request).query);
  const plates = words.find((word, index) => {
    const next = words[index + 1];
    const countsFood = next !== undefined && (/^plates?$/.test(next) || !isSmallTalk(next));
    const isCount = countsFood || words[index - 1] === "for" || TIMES.test(word);
    return isCount && Number.isInteger(amountOf(word));
  });
  return amountOf(plates) || 1;
}
