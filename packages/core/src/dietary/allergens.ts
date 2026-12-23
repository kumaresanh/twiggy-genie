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

const SEPARATOR = /[,/&+]|\b(?:and|or|aur)\b/i;
const FILLER = new Set(["allergy", "allergies", "allergic", "to", "free", "no"]);

export function parseAllergens(inputs: readonly string[]): AllergenProfile {
  const known = new Set<Allergen>();
  const unverified = new Set<string>();
  for (const part of inputs.flatMap((input) => input.split(SEPARATOR))) {
    const words = (part.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).filter(
      (word) => !FILLER.has(word),
    );
    if (!words.length) continue;
    // Try the whole phrase first ("tree nuts"), then each word in it ("cashew nuts").
    const phrase = lookUp(words.join(""));
    const allergens = phrase.length > 0 ? phrase : words.flatMap(lookUp);
    for (const allergen of allergens) known.add(allergen);
    if (allergens.length === 0) unverified.add(singular(words.join(" ")));
  }
  return { known: [...known], unverified: [...unverified] };
}

const TERM = `(?:tree\\s+nuts?|(?:${[...LABELLED_ALLERGENS.filter((name) => name !== "tree_nut"), "fish", ...SYNONYMS.keys()].join("|")})(?:e?s)?(?:\\s+nuts?)?)`;
const TERMS = `${TERM}(?:(?:\\s*[,/&]\\s*|\\s+)(?:(?:and|or|aur|ya|no)\\s+)*${TERM})*`;

/** Ways of saying "keep this out of my food", with the ingredients captured. */
const AVOIDED = [
  // "no peanuts or dairy", "bina paneer", "allergic to soy"
  `\\b(?:no|without|avoid|bina|allerg(?:ic|y)\\s+to|intolerant\\s+to|(?:can\\s*not|can['’]?t|don['’]?t)\\s+(?:eat|have))\\s+(?:any\\s+)?(${TERMS})\\b`,
  // "gluten free", "nut allergy", "egg nahi"
  `\\b(${TERMS})[\\s-]+(?:free|allerg(?:y|ies|ic)|intoleran(?:t|ce)|nahi|mat|ke\\s+bina)\\b`,
  // An ingredient the menus never label still counts when the user names it as an allergy.
  "\\ballerg(?:ic|y)\\s+to\\s+(?!the\\b|any\\b|some\\b|it\\b)(\\p{L}+)",
].map((pattern) => new RegExp(pattern, "giu"));

/** Finds the ingredients a sentence rules out, and returns the sentence without those words. */
export function takeAvoided(text: string): { avoided: string[]; rest: string } {
  const avoided: string[] = [];
  let rest = text;
  for (const pattern of AVOIDED) {
    rest = rest.replace(pattern, (_, terms: string) => {
      avoided.push(terms.toLowerCase());
      return " ";
    });
  }
  return { avoided, rest };
}

/** Labels plus anything the dish name gives away. */
export function allergensIn(dish: Pick<Dish, "name" | "allergens">): Set<Allergen> {
  const found = new Set<Allergen>(dish.allergens);
  for (const allergen of ALLERGENS) {
    if (NAME_EVIDENCE[allergen]?.test(dish.name)) found.add(allergen);
  }
  return found;
}
