import { isSmallTalk, numberWord, parseSearchQuery, wordsIn } from "@twiggy/core";

/** Also "2x idli" and "idli x2". */
const TIMES = /^(?:x\d{1,2}|\d{1,2}x)$/;
/** "Two", "do", "2" and "x2". Undefined for a word that is no number. */
export const amountOf = (word = "") =>
  /^\d{1,2}$/.test(word) || TIMES.test(word) ? Number(word.replace("x", "")) : numberWord(word);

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
