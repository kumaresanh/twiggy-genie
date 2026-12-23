import { isSmallTalk } from "@twiggy/core";

/** Words about a meal that say nothing about which dish. */
const ANY_MEAL = new Set(
  "food foods dish dishes meal meals lunch dinner breakfast snack snacks light".split(" "),
);

/** Common Hindi words and spellings, mapped to the words used in the menu. */
const SAME_AS = new Map([
  ["biriyani", "biryani"],
  ["biriani", "biryani"],
  ["byriani", "biryani"],
  ["briyani", "biryani"],
  ["panner", "paneer"],
  ["dossa", "dosa"],
  ["chawal", "rice"],
  ["murgh", "chicken"],
  ["murg", "chicken"],
  ["anda", "egg"],
  ["machli", "fish"],
  ["gosht", "mutton"],
  ["meetha", "dessert"],
  ["mithai", "dessert"],
  ["sweet", "dessert"],
]);

const tokens = (text: string) => text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

const singular = (word: string) => (word.length > 3 ? word.replace(/(?<=[^s])s$/, "") : word);

export const wordsOf = (text: string) => tokens(text.toLowerCase()).map(singular);

/** Restaurant names use literal words. Only food searches expand synonyms. */
export function searchTerms(query: string) {
  const literal = tokens(query.toLowerCase())
    .filter((word) => !isSmallTalk(word) && !ANY_MEAL.has(word))
    .map(singular);
  const food = [...new Set(literal.map((word) => SAME_AS.get(word) ?? word))];
  return { literal, food };
}

/** Catalog names have two words and a number. Recognise the stem even for a missing branch. */
export function namedBranch(query: string, restaurants: Iterable<{ name: string }>) {
  const parts = tokens(query);
  const stems = new Set(
    Array.from(restaurants, ({ name }) => name.split(" ", 2).join(" ").toLowerCase()),
  );
  for (let i = 2; i < parts.length; i++) {
    if (!/^\d+$/.test(parts[i] ?? "")) continue;
    if (
      stems.has(
        parts
          .slice(i - 2, i)
          .join(" ")
          .toLowerCase(),
      )
    ) {
      const branch = parts.splice(i - 2, 3).join(" ");
      return { branch, rest: parts.join(" ") };
    }
  }
  return { branch: undefined, rest: query };
}
