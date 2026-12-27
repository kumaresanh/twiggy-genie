import { isSmallTalk, numberWord, parseSearchQuery, wordsIn } from "@twiggy/core";

/** Also "2x idli" and "idli x2". */
const TIMES = /^(?:x\d{1,2}|\d{1,2}x)$/;
const COUNTED = /^(?:plat|plates?|people|persons?|guests?|friends?|colleagues|kids|log|logon)$/;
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
    const countsFood = next !== undefined && (COUNTED.test(next) || !isSmallTalk(next));
    const countsPeople = /\b(?:for|(?:party|family|group|team) of)$/.test(
      words.slice(0, index).join(" "),
    );
    const isCount = countsFood || countsPeople || TIMES.test(word);
    // "A dinner for 4": the "a" says nothing.
    return isCount && Number.isInteger(amountOf(word)) && amountOf(word) !== 1;
  });
  return amountOf(plates) || 1;
}
