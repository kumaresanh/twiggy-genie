/** Words that describe the request, not the food. Diet and price have their own filters. */
const IGNORED = new Set(
  "a an and any for from get i in me my of on or some something order please the to want with food dish meal lunch dinner breakfast veg vegetarian spicy mild light one two".split(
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

/** Lower case, letters and digits only, singular, with synonyms applied. */
export function wordsOf(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words.map((word) => {
    const single = word.length > 3 ? word.replace(/(?<=[^s])s$/, "") : word;
    return SAME_AS.get(single) ?? single;
  });
}

export function searchTerms(query: string): string[] {
  return [...new Set(wordsOf(query).filter((word) => !IGNORED.has(word)))];
}
