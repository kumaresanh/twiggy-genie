/** Words that describe the request, not the food. */
const IGNORED = new Set(
  "a an and any for from get i in me my of on or some something order please the to want with food dish meal lunch dinner breakfast light one two".split(
    " ",
  ),
);

/** Common Hindi words and spellings, mapped to the words used in the menu. */
const SAME_AS = new Map([
  ["biriyani", "biryani"],
  ["briyani", "biryani"],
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

/** Restaurant names use literal words. Only food searches expand synonyms. */
export function wordsOf(text: string): string[] {
  return tokens(text.toLowerCase()).map((word) =>
    word.length > 3 ? word.replace(/(?<=[^s])s$/, "") : word,
  );
}

export function searchTerms(query: string) {
  const literal = wordsOf(query).filter((word) => !IGNORED.has(word) && !/^x?\d+$/.test(word));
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
