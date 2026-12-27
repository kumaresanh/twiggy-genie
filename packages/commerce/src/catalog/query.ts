import { closestWords, isSmallTalk } from "@twiggy/core";

/** Words about a meal that say nothing about which dish. */
const ANY_MEAL = new Set(
  "food foods dish dishes meal meals lunch dinner breakfast snack snacks".split(" "),
);

/** No menu says which dishes are light, so this list is ours. */
const LIGHT = new Set("idli upma khichdi salad sprout bowl".split(" "));

/** Common Hindi words and spellings, mapped to the words used in the menu. */
const SAME_AS = new Map([
  ["biriyani", "biryani"],
  ["biriani", "biryani"],
  ["byriani", "biryani"],
  ["briyani", "biryani"],
  ["panner", "paneer"],
  ["panir", "paneer"],
  ["dossa", "dosa"],
  ["idly", "idli"],
  ["wada", "vada"],
  ["poori", "puri"],
  ["chawal", "rice"],
  ["alu", "aloo"],
  ["daal", "dal"],
  ["chikan", "chicken"],
  ["murgh", "chicken"],
  ["murg", "chicken"],
  ["anda", "egg"],
  ["machli", "fish"],
  ["gosht", "mutton"],
  ["meetha", "dessert"],
  ["mithai", "dessert"],
  ["halka", "light"],
  ["halke", "light"],
  ["halki", "light"],
  ["sweet", "dessert"],
]);

const NOT_HEAVY = /\b(?:(?:too|so|not|nothing|less|zyada)\s+)+(?:heavy|bhaa?ri|oily)\b/gi;

const tokens = (text: string) => text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

const singular = (word: string) => (word.length > 3 ? word.replace(/(?<=[^s])s$/, "") : word);

export const wordsOf = (text: string) => tokens(text.toLowerCase()).map(singular);

/** The words that find a dish: those in its name, and "light" where it fits. */
export function dishTerms(name: string): string[] {
  const words = wordsOf(name);
  return words.some((word) => LIGHT.has(word)) ? [...words, "light"] : words;
}

const SHORTEST_TYPO = 5;
/**
 * "Chiken" is chicken. A word that could mean two dishes, or none, stays as it is, and so do words
 * that are short or begin differently: "whole" is not chole, and "ride" not rice.
 */
function spelledRight(word: string, menuWords: Set<string>): string {
  if (menuWords.has(word) || word.length < SHORTEST_TYPO) return word;
  const alike = closestWords(word, menuWords).filter((other) => other[0] === word[0]);
  const [meant = word, ...others] = alike;
  return others.length === 0 ? meant : word;
}

/** Restaurant names use literal words. Only food searches expand synonyms and forgive a typo. */
export function searchTerms(query: string, menuWords: Set<string>) {
  const literal = tokens(query.toLowerCase().replace(NOT_HEAVY, " light "))
    .filter((word) => !isSmallTalk(word) && !ANY_MEAL.has(word))
    .map(singular);
  const food = [
    ...new Set(literal.map((word) => SAME_AS.get(word) ?? spelledRight(word, menuWords))),
  ];
  return { literal, food };
}

const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Catalog names are two words and a number. "Spice House 7" is one too, although nobody has it. */
export function namedBranch(query: string, restaurants: Iterable<{ name: string }>) {
  const parts = tokens(query);
  const names = Array.from(restaurants, ({ name }) => name.toLowerCase().split(" "));
  const firstWords = new Set(names.map(([first]) => first));
  const secondWords = new Set(names.map(([, second]) => second));
  for (let i = 2; i < parts.length; i++) {
    if (!/^\d+$/.test(parts[i] ?? "")) continue;
    const [first, second] = parts.slice(i - 2, i).map((word) => word.toLowerCase());
    if (firstWords.has(first) && secondWords.has(second)) {
      const branch = parts
        .splice(i - 2, 3)
        .map(capitalised)
        .join(" ");
      return { branch, rest: parts.join(" ") };
    }
  }
  return { branch: undefined, rest: query };
}
