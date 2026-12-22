import type { Dish } from "../catalog/schema.ts";

/** Allergens the dataset labels. */
export const LABELLED_ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;

/** `fish` is never labelled in the dataset, so it is only found through dish names. */
export const ALLERGENS = [...LABELLED_ALLERGENS, "fish"] as const;

export type Allergen = (typeof ALLERGENS)[number];

export interface AllergenProfile {
  known: Allergen[];
  /** Words we cannot map to a label. They are matched against dish names only. */
  unverified: string[];
}

/** Everyday words, in singular form, and the allergens they mean. */
const SYNONYMS = new Map<string, readonly Allergen[]>([
  ["milk", ["dairy"]],
  ["lactose", ["dairy"]],
  ["cheese", ["dairy"]],
  ["butter", ["dairy"]],
  ["ghee", ["dairy"]],
  ["curd", ["dairy"]],
  ["yogurt", ["dairy"]],
  ["cream", ["dairy"]],
  ["paneer", ["dairy"]],
  ["wheat", ["gluten"]],
  ["maida", ["gluten"]],
  ["soya", ["soy"]],
  ["soybean", ["soy"]],
  ["groundnut", ["peanut"]],
  ["moongphali", ["peanut"]],
  // "Nuts" is ambiguous, so take the safe reading.
  ["nut", ["peanut", "tree_nut"]],
  ["cashew", ["tree_nut"]],
  ["kaju", ["tree_nut"]],
  ["almond", ["tree_nut"]],
  ["badam", ["tree_nut"]],
  ["pistachio", ["tree_nut"]],
  ["walnut", ["tree_nut"]],
  ["anda", ["egg"]],
  ["prawn", ["shellfish"]],
  ["shrimp", ["shellfish"]],
  ["crab", ["shellfish"]],
  ["lobster", ["shellfish"]],
  ["seafood", ["shellfish", "fish"]],
]);

/** Second line of defence when a label is missing. Only unmistakable words are listed. */
const NAME_EVIDENCE: Partial<Record<Allergen, RegExp>> = {
  dairy: /\b(paneer|butter|cheese|makhani)\b/i,
  peanut: /\b(peanut|groundnut)s?\b/i,
  egg: /\b(egg|omelette)s?\b/i,
  shellfish: /\b(prawn|shrimp|crab|lobster)s?\b/i,
  fish: /\b(fish|surmai|pomfret)\b/i,
};

function singular(word: string): string {
  return word.replace(/oes$/, "o").replace(/(?<=[^s])s$/, "");
}

function lookUp(term: string): readonly Allergen[] {
  const word = singular(term);
  const exact = ALLERGENS.find((allergen) => allergen.replace("_", "") === word);
  return exact ? [exact] : (SYNONYMS.get(word) ?? []);
}

/** Tries the whole phrase first ("tree nuts"), then each word in it ("cashew nuts"). */
function parseAllergen(input: string): readonly Allergen[] {
  const words = input.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  const phrase = lookUp(words.join(""));
  return phrase.length > 0 ? phrase : words.flatMap(lookUp);
}

export function parseAllergens(inputs: readonly string[]): AllergenProfile {
  const known = new Set<Allergen>();
  const unverified = new Set<string>();
  for (const input of inputs) {
    const allergens = parseAllergen(input);
    for (const allergen of allergens) known.add(allergen);
    if (allergens.length === 0 && input.trim())
      unverified.add(singular(input.trim().toLowerCase()));
  }
  return { known: [...known], unverified: [...unverified] };
}

/** Labels plus anything the dish name gives away. */
export function allergensIn(dish: Pick<Dish, "name" | "allergens">): Set<Allergen> {
  const found = new Set<Allergen>(dish.allergens);
  for (const allergen of ALLERGENS) {
    if (NAME_EVIDENCE[allergen]?.test(dish.name)) found.add(allergen);
  }
  return found;
}
