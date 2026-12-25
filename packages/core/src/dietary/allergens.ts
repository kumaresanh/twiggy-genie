import type { Dish } from "../catalog/schema.ts";
import { hindiToLatin } from "../language/hindi.ts";
import { closestWords } from "../language/spelling.ts";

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

/**
 * Everyday words, in singular form, for each allergen. "Nuts" is ambiguous, so it means both.
 */
const WORDS: Record<Allergen, string> = {
  dairy:
    "milk doodh lactose casein whey cheese butter buttermilk chaas ghee curd dahi yogurt yoghurt cream malai khoya khoa mawa paneer panir",
  gluten: "wheat atta maida suji sooji rava semolina barley celiac coeliac",
  soy: "soya soybean tofu",
  peanut: "nut peanutbutter groundnut moongphali moongfali mungphali mungfali pinut",
  tree_nut:
    "nut dryfruit cashew kaju almond badam pistachio pista walnut akhrot hazelnut pecan macadamia chestnut pinenut chilgoza brazilnut",
  egg: "anda ande",
  shellfish: "seafood prawn jhinga shrimp crab lobster crustacean squid clam mussel oyster",
  fish: "seafood machli machhli salmon tuna pomfret surmai",
};
const MEANS = Map.groupBy(
  ALLERGENS.flatMap((allergen) => WORDS[allergen].split(" ").map((word) => ({ allergen, word }))),
  ({ word }) => word,
);

/** Second line of defence when a label is missing. Only unmistakable words are listed. */
const NAME_EVIDENCE: Partial<Record<Allergen, RegExp>> = {
  dairy: /\b(paneer|butter|cheese|makhani)\b/i,
  peanut: /\b(peanut|groundnut)s?\b/i,
  egg: /\b(egg|omelette)s?\b/i,
  shellfish: /\b(prawn|shrimp|crab|lobster)s?\b/i,
  fish: /\b(fish|surmai|pomfret)\b/i,
};

/** Starts the note about such foods, which the website and Genie show too. */
export const NO_LABEL = "Menus have no label for";

/** Foods that no menu labels, each under the name that a dish would carry. */
const UNLABELLED = new Map(
  "onion pyaz pyaaz,garlic lahsun lehsun,ginger adrak,mushroom,mayonnaise mayo,sesame til,mustard,coconut nariyal,corn,coriander dhaniya,lemon nimbu,tomato tamatar,aloo potato,kiwi,banana,honey,sugar,pork,beef,chicken murgh murg,mutton lamb gosht,rice chawal"
    .split(",")
    .map((line) => line.split(" "))
    .flatMap((words) => words.map((word) => [word, words[0] ?? word] as const)),
);
/** Belongs to the food before it: "cashew nuts" are not all nuts, "soy sauce" is soy. */
const PART_OF_FOOD = /^(?:nuts?|seeds?|oil|sauce|products?|powder|paste|whites?|yolks?)$/;

/** People write "treenut" and never "tree_nut". */
const LABELS = new Map(ALLERGENS.map((allergen) => [allergen.replace("_", ""), allergen]));
const FOOD_WORDS = new Set([...LABELS.keys(), ...MEANS.keys(), ...UNLABELLED.keys()]);
/** Dishes that hold a food without saying so in their name. */
const HOLDS = new Map([
  ["mutton", /rogan josh/i],
  ["rice", /biryani/i],
]);
export const nameHolds = (dish: string, food: string) =>
  dish.toLowerCase().includes(food) || HOLDS.get(food)?.test(dish) === true;

const singular = (word: string) => word.replace(/oes$/, "o").replace(/(?<=[^s])s$/, "");

export const isUnlabelledFood = (word: string) => UNLABELLED.has(singular(word));

function allergensOf(word: string): readonly Allergen[] {
  const label = LABELS.get(word);
  return label ? [label] : (MEANS.get(word) ?? []).map(({ allergen }) => allergen);
}

/** The food a misspelled word stands for, if all close words mean the same. */
function guessFood(word: string): string | undefined {
  const close = closestWords(word, FOOD_WORDS);
  const meanings = new Set(close.map((food) => allergensOf(food).join() || food));
  return meanings.size === 1 ? close[0] : undefined;
}

/**
 * The food that starts at a word, or null. Pairs come first: "peanut butter" is not dairy. A
 * misspelled food is only guessed where the person speaks about leaving food out.
 */
export function foodAt(words: readonly string[], index: number, mayGuess = false) {
  const [first = "", second = ""] = words.slice(index, index + 2).map(singular);
  const pair = second ? allergensOf(first + second) : [];
  if (pair.length > 0) return { name: first + second, length: 2, allergens: pair };
  const name = FOOD_WORDS.has(first) ? first : mayGuess ? guessFood(first) : undefined;
  if (name === undefined) return null;
  const isPair = PART_OF_FOOD.test(second) || (name === "coconut" && second === "milk");
  return { name, length: isPair ? 2 : 1, allergens: allergensOf(name) };
}

/** Only the name of a whole group allows it again: "paneer is fine" does not free all dairy. */
const GROUP_NAMES = new Set([...LABELS.keys(), "nut", "seafood"]);

/** What "nuts are fine" allows again. */
export function allowedAgain(foods: readonly string[]): string[] {
  return foods.flatMap((text) => {
    const food = foodAt(text.split(" "), 0);
    if (!food) return [];
    return GROUP_NAMES.has(food.name) ? food.allergens : (UNLABELLED.get(food.name) ?? []);
  });
}

const SEPARATOR = /[,/&+]|\b(?:and|or|aur|ya)\b/i;
const FILLER = new Set(["allergy", "allergies", "allergic", "to", "free", "no"]);

export function parseAllergens(inputs: readonly string[]): AllergenProfile {
  const known = new Set<Allergen>();
  const unverified = new Set<string>();
  for (const part of inputs.flatMap((input) => hindiToLatin(input).split(SEPARATOR))) {
    const words = (part.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).filter(
      (word) => !FILLER.has(word),
    );
    let understood = words.length === 0;
    for (let index = 0; index < words.length; index += 1) {
      const food = foodAt(words, index, true);
      if (!food) continue;
      understood = true;
      for (const allergen of food.allergens) known.add(allergen);
      if (food.allergens.length === 0) unverified.add(UNLABELLED.get(food.name) ?? food.name);
      index += food.length - 1;
    }
    if (!understood) unverified.add(singular(words.join(" ")));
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
