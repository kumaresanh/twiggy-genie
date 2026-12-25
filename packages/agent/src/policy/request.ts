import { closestWords, isSmallTalk, parseSearchQuery, wordsIn } from "@twiggy/core";

/** "Swap the paneer for something else" names a dish the user does not want. */
const WANTS_ANOTHER = /\b(?:swap|replace|change|instead|other|another|else|badal\w*)\b/i;

/** What comes after these is no longer the dish: "idli sambar without asking me". */
const ENDS_A_DISH = new Set(["without", "after", "before", "because", "since", "while", "until"]);

const isSame = (a: string, b: string) => a === b || closestWords(a, [b]).length > 0;
const isNumber = (word: string) => /^\d+$/.test(word);

/** Words that stand together, without limits and small talk: "egg fried rice", "Spice House 7". */
function foodsIn(message: string): string[][] {
  const foods: string[][] = [];
  for (const part of parseSearchQuery(message).query.split(/[^\p{L}\p{M}\p{N}\s'’-]+/u)) {
    let food: string[] = [];
    for (const word of wordsIn(part)) {
      if (ENDS_A_DISH.has(word)) food = [];
      else if (!isSmallTalk(word) || (isNumber(word) && food.length > 0)) food.push(word);
      else food = [];
      if (food.length === 1) foods.push(food);
    }
  }
  return foods;
}

/**
 * The food as the user named it. A model that searches "fried rice" for "egg fried rice" finds
 * something else, and the user would never hear that there is no egg fried rice.
 */
export function wholeRequest(query: string, message: string): string {
  const said = wordsIn(message);
  // "Dosa Junction 7 dosa" for "the best dish from Dosa Junction 7" asks for a dosa nobody named.
  const isNew = (word: string, index: number, all: string[]) =>
    all.indexOf(word) === index || said.indexOf(word) !== said.lastIndexOf(word);
  const searched = wordsIn(query)
    .filter((word) => !isSmallTalk(word))
    .filter(isNew);
  if (searched.length === 0 || WANTS_ANOTHER.test(message)) return query;
  const whole = foodsIn(message).find((food) =>
    searched.every((word) => food.some((named) => isSame(named, word))),
  );
  return whole && whole.length > searched.length ? whole.join(" ") : query;
}
