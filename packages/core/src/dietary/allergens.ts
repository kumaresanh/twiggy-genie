import type { Dish } from "../catalog/schema.ts";
import { hindiToLatin } from "../language/hindi.ts";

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
  ["doodh", ["dairy"]],
  ["lactose", ["dairy"]],
  ["cheese", ["dairy"]],
  ["butter", ["dairy"]],
  ["ghee", ["dairy"]],
  ["curd", ["dairy"]],
  ["dahi", ["dairy"]],
  ["yogurt", ["dairy"]],
  ["cream", ["dairy"]],
  ["paneer", ["dairy"]],
  ["wheat", ["gluten"]],
  ["maida", ["gluten"]],
  ["soya", ["soy"]],
  ["soybean", ["soy"]],
  // Named before butter, which on its own is dairy.
  ["peanut butter", ["peanut"]],
  ["groundnut", ["peanut"]],
  ["moongphali", ["peanut"]],
  ["moongfali", ["peanut"]],
  ["mungphali", ["peanut"]],
  ["mungfali", ["peanut"]],
  // "Nuts" is ambiguous, so take the safe reading.
  ["nut", ["peanut", "tree_nut"]],
  ["cashew", ["tree_nut"]],
  ["kaju", ["tree_nut"]],
  ["almond", ["tree_nut"]],
  ["badam", ["tree_nut"]],
  ["pistachio", ["tree_nut"]],
  ["pista", ["tree_nut"]],
  ["walnut", ["tree_nut"]],
  ["akhrot", ["tree_nut"]],
  ["anda", ["egg"]],
  ["ande", ["egg"]],
  ["prawn", ["shellfish"]],
  ["jhinga", ["shellfish"]],
  ["shrimp", ["shellfish"]],
  ["crab", ["shellfish"]],
  ["lobster", ["shellfish"]],
  ["seafood", ["shellfish", "fish"]],
  ["machli", ["fish"]],
  ["machhli", ["fish"]],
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
  for (const part of inputs.flatMap((input) => hindiToLatin(input).split(SEPARATOR))) {
    const words = (part.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).filter(
      (word) => !FILLER.has(word),
    );
    if (!words.length) continue;
    // Try the whole phrase first ("tree nuts"), then each word in it ("cashew nuts").
    const joined = lookUp(words.join(""));
    const phrase = joined.length > 0 ? joined : lookUp(words.join(" "));
    const allergens = phrase.length > 0 ? phrase : words.flatMap(lookUp);
    for (const allergen of allergens) known.add(allergen);
    if (allergens.length === 0) unverified.add(singular(words.join(" ")));
  }
  return { known: [...known], unverified: [...unverified] };
}

const NAMES = [
  ...LABELLED_ALLERGENS.filter((name) => name !== "tree_nut"),
  "fish",
  ...SYNONYMS.keys(),
].sort((a, b) => b.length - a.length); // "peanut butter" before "peanut".
const TERM = `(?:tree\\s+nuts?|(?:${NAMES.join("|")})(?:e?s)?(?:\\s+nuts?)?)`;
const AND = "(?:(?:and|or|aur|ya|no)\\s+)*";
const TERMS = `${TERM}\\b(?:(?:\\s*[,/&]\\s*|\\s+)${AND}${TERM}\\b)*`;
/**
 * Captures a list and never tries a shorter one. Without this, "nut nut nut ..." can be split in so
 * many ways that one long message would keep the server busy for minutes.
 */
const whole = (list: string) => `(?=(${list}))\\1`;
const FILLERS =
  "(?:(?:both|all|any|the|some|most|kinds?|types?|sorts?|of|anything\\s+with|food\\s+with)\\s+)*";
/** After "allergic to" any word counts, but not the start of the next thought. */
const ANY_TERM = `(?:${TERM}|(?!(?:it|this|that|i|so|but|please|want|need|give|get|show|order|food|things?)\\b)\\p{L}+)`;
const ANY_TERMS = `${ANY_TERM}(?:(?:\\s*,\\s*(?:and|or|aur)?\\s*|\\s*[/&]\\s*|\\s+(?:and|or|aur|ya)\\s+)${ANY_TERM})*`;
/** Also "alergic" and "allergc", because a spelling mistake must not cost someone their safety. */
const ALLERGIC = "(?:al+|el+)[ea]r[gj]\\w*";
const NOT_EATING =
  "(?:can\\s*not|can['’]?t|don['’]?t|do\\s+not|never)\\s+(?:eat|have|want|add|put)";

/** Ways of saying "keep this out of my food", with the ingredients captured. */
const AVOIDED = [
  // "allergic to soy and sesame": also counts ingredients the menus never label.
  `(?<!\\b(?:not|never)\\s+)\\b(?:${ALLERGIC}|intolerant)\\s+(?:to|from|with)\\s+${FILLERS}${whole(ANY_TERMS)}`,
  // "allergy: peanuts", "my allergies are soy and egg"
  `\\b${ALLERGIC}\\s*(?:[:=-]|\\s(?:is|are|hai|hain|includes?))\\s*${FILLERS}${whole(TERMS)}\\b`,
  // "no peanuts or dairy", "bina paneer"
  `\\b(?:no|without|avoid|bina|${NOT_EATING})\\s+${FILLERS}${whole(TERMS)}\\b`,
  // "gluten free", "nut allergy", "peanuts se allergy hai", "egg nahi", "nut se problem hai"
  `\\b${whole(TERMS)}[\\s-]+(?:(?:se|ki|ka)\\s+)?(?:free(?!\\s+(?:home\\s+)?delivery)|${ALLERGIC}|intoleran(?:t|ce)|problem|dikkat|parhez|nahi|mat|ke\\s+bina|(?:is|are)\\s+a\\s+no(?:[\\s-]go)?)\\b`,
].map((pattern) => new RegExp(pattern, "giu"));

const SAYS_ALLERGY = new RegExp(`\\b${ALLERGIC}`, "i");
const NO_ALLERGY = new RegExp(
  `\\b(?:no|not|never|any|without|koi)\\s+(?:\\w+\\s+)?${ALLERGIC}`,
  "i",
);

/** An allergy we could not name must be asked about, never skipped. */
export function mentionsUnknownAllergy(text: string): boolean {
  const latin = hindiToLatin(text);
  return (
    SAYS_ALLERGY.test(latin) &&
    !NO_ALLERGY.test(latin) &&
    !latin.trim().endsWith("?") &&
    takeAvoided(latin).avoided.length === 0
  );
}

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
