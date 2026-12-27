import { hindiToLatin } from "../language/hindi.ts";
import { isSmallTalk } from "../language/small-talk.ts";
import { foodAt, isUnlabelledFood, parseAllergens } from "./allergens.ts";

/**
 * Reads word by word which foods a person rules out. The ways to say it are phrases in the lists
 * below, so a new way is a new phrase and not new code.
 */
type Words = readonly string[];
const at = (words: Words, index: number) => words[index] ?? "";
const setOf = (words: string) => new Set(words.split(" "));
const phrases = (...lists: string[]) =>
  Map.groupBy(
    lists.flatMap((list) => list.split(", ").map((phrase) => phrase.split(" "))),
    ([first = ""]) => first,
  );

/** How many words the longest of these phrases covers from here. 0 when none starts here. */
function covers(words: Words, start: number, list: ReturnType<typeof phrases>): number {
  const found = (list.get(at(words, start)) ?? []).filter((phrase) =>
    phrase.every((word, index) => at(words, start + index) === word),
  );
  return Math.max(0, ...found.map((phrase) => phrase.length));
}

/** Words and punctuation. Without the hyphen, "nut-free" reads like "nut free". */
const TOKEN = /[\p{L}\p{M}]+(?:['’]\p{L}+)?|\p{N}+|[^\s\p{L}\p{N}-]/gu;
/** "Don’t" is read as "dont", and allergy, intolerant and hives in all spellings as "allergic". */
function plain(token: string): string {
  const word = token.toLowerCase().replace(/['’]/, "");
  const isAllergy =
    /^(?:(?:al+|el+)[ea]r[gj]\p{L}*|intoleran\p{L}*|anaphyla\p{L}*|hives|rash(?:es)?|itchy)$/u;
  return isAllergy.test(word) ? "allergic" : word;
}

const CANNOT = ["cant", "cannot", "can not", "dont", "do not", "never"];
const EAT = ["eat", "have", "take", "want", "add", "put", "tolerate", "give me"];
const RULES_OUT = phrases(
  "no, nothing, without, bina, avoid, avoiding, except, excluding, exclude, anything but, everything but",
  "skip, minus, hold, remove, leave, leave out, free of, free from, react to, react badly to",
  "but to, but not, not with, not contain, not containing, not include, dont contain, doesnt contain",
  "allergic, allergic to, allergic too, allergic 2, allergic from, allergic with, allergic :",
  "allergic =, allergic is, allergic are, allergic hai, allergic include, allergic includes",
  ...CANNOT.flatMap((no) => EAT.map((verb) => `${no} ${verb}`)),
  ...["should not", "shouldnt", "must not", "mustnt"].flatMap((no) =>
    ["have", "contain", "include"].map((verb) => `${no} ${verb}`),
  ),
);
const IS_RULED_OUT = phrases(
  "free, allergic, problem, dikkat, parhez, nahi, nahin, mat, ke bina, suit nahi, hazam nahi",
  "make me sick, makes me sick, make me ill, makes me ill",
  "kill me, kills me, will kill me, can kill me, could kill me",
  ...["give me", "gives me", "gave me", "make me", "makes me", "cause", "causes"].flatMap((verb) =>
    ["", "a ", "an "].map((article) => `${verb} ${article}allergic`),
  ),
  "is a no, are a no, is a no go, are a no go, is a problem, are a problem",
);
const IS_NO_RULE = phrases("free home, free delivery, problem solved, nahi mila, nahi mili");
const ALLOWS = phrases("i can eat, i can have");
const IS_ALLOWED = phrases(
  ...["is fine", "are fine", "is ok", "are ok", "is okay", "are okay"].flatMap((fine) =>
    ["", " for me", " with me"].map((whose) => fine + whose),
  ),
);
/** Only these may stand around "nuts are fine". */
const BEFORE_ALLOWED = setOf("yes no ok okay haan actually sorry and but also now so then");
const AFTER_ALLOWED = setOf(
  "now again too and aur but so then please thanks order get give show find add",
);
/** Anywhere in the message, these can turn "nuts are fine" into something else. */
const DOUBT = setOf("if when only unless until except not never dont cant right maybe");

const NOT = setOf("not never isnt arent no");
const LINK = setOf(", / & + and or aur ya nor");
/** May stand between "no" and the food. "No extra cheese" is about the amount, so it may not. */
const FILLER = setOf(
  "a an the my any anything all both some most of kind kinds type types sort sorts one ones food foods with containing cow to it its is only just mainly finely roasted salted chopped crushed ground dried boiled raw fresh whole fried added",
);
const ENDS_THOUGHT = setOf(", . ! ; / & + and or aur ya hai so but please pls too also i");
/** After a food, these make it the name of a dish. */
const DISH_WORD = setOf(
  "bhurji biryani butter chaat chicken chikki chilli chutney curry custard dosa fried fry idli kebab khichdi korma lassi makhani manchurian masala naan noodles pakora paratha pasta pizza pulao rice roast roll salad sandwich shake soup tandoori thali tikka toast",
);

const MEAT = /^(?:eggs?|fish|prawns?|chicken|mutton)$/;

/** "I am not allergic to peanuts but to cashews" goes on about an allergy. */
function deniedAllergy(words: Words, until: number): boolean {
  const said = words.slice(0, until);
  const sentence = said.slice(said.findLastIndex((word) => /^[.!?;]$/.test(word)) + 1);
  return sentence.some((word, index) => word === "allergic" && NOT.has(at(sentence, index - 1)));
}

function ruleBefore(words: Words, index: number): number {
  const word = at(words, index);
  if (/^(allergic|react)$/.test(word) && NOT.has(at(words, index - 1))) return 0;
  if (word === "but" && at(words, index + 1) === "to" && !deniedAllergy(words, index)) return 0;
  return covers(words, index, RULES_OUT);
}

function ruleAfter(words: Words, index: number): number {
  const link = /^(se|ki|ka)$/.test(at(words, index)) ? 1 : 0;
  if (covers(words, index + link, IS_NO_RULE) > 0) return 0;
  // "No dairy, allergic to nuts", dictated without the comma
  if (/^allergic (to|too|2|from)$/.test(words.slice(index, index + 2).join(" "))) return 0;
  const length = covers(words, index + link, IS_RULED_OUT);
  return length && link + length;
}

/**
 * After "allergic to" any word can be the food, also one that no menu labels. Returns how many words
 * it has: "lupin" or "star fruit". A dish later in the list is what the person wants to eat.
 */
function unknownFood(words: Words, index: number, isFirst: boolean): number {
  const isName = (word: string) =>
    /^\p{L}{3,19}$/u.test(word) && !isSmallTalk(word) && !/^(none|sure|once)$/.test(word);
  const endsAt = (next: number) => !at(words, next) || ENDS_THOUGHT.has(at(words, next));
  const [word, second] = [at(words, index), at(words, index + 1)];
  if (!isName(word) || (DISH_WORD.has(word) && !isFirst)) return 0;
  if (endsAt(index + 1)) return 1;
  return isName(second) && !DISH_WORD.has(second) && endsAt(index + 2) ? 2 : 0;
}

/** "No nuts, chicken please" and "no butter chicken" go on with a dish, "no egg or chicken" does not. */
function startsDish(words: Words, index: number, end: number): boolean {
  if (!DISH_WORD.has(at(words, index))) return false;
  if (index === end) return !MEAT.test(at(words, index - 1));
  const next = at(words, index + 1);
  return (
    words.slice(end, index).every((link) => link === ",") && /^\p{L}/u.test(next) && !LINK.has(next)
  );
}

/** The list of foods that starts here: "egg, milk and nuts". */
function foodsFrom(words: Words, start: number, isAllergy: boolean, mayGuess: boolean) {
  const foods: string[] = [];
  let end = start;
  for (;;) {
    let index = end;
    while (foods.length > 0 && LINK.has(at(words, index))) index++;
    while (FILLER.has(at(words, index))) index++;
    const isFirst = foods.length === 0;
    const food = foodAt(words, index, mayGuess);
    const length = food?.length ?? (isAllergy ? unknownFood(words, index, isFirst) : 0);
    const next = index + length;
    // "No nuts, paneer tikka please" asks for the paneer tikka, and "no nuts, egg is fine" for egg.
    const isWanted =
      DISH_WORD.has(at(words, next)) ||
      startsDish(words, index, end) ||
      covers(words, next, IS_ALLOWED) > 0;
    if (length === 0 || (!isFirst && isWanted)) return { foods, end };
    foods.push(words.slice(index, next).join(" "));
    end = next;
  }
}

/** Taking back an allergy needs a clear sentence. "Nuts are fine for my wife" leaves them out. */
function isClearlyAllowed(words: Words, index: number, end: number): boolean {
  const start = words.slice(0, index).findLastIndex((word) => /^[.,!?;]$/.test(word)) + 1;
  const next = at(words, end);
  const but = words.indexOf("but", end);
  return (
    words.slice(start, index).every((word) => BEFORE_ALLOWED.has(word)) &&
    (!next || /^[.,!;]$/.test(next) || AFTER_ALLOWED.has(next)) &&
    (but === -1 || covers(words, but + 1, RULES_OUT) > 0) &&
    !words.some((word) => DOUBT.has(word))
  );
}

/** Sentences that only look like a rule. */
function isNotMeant(words: Words, index: number, before: number, end: number): boolean {
  const word = at(words, index);
  const next = at(words, end);
  const lastBefore = at(words, index + before - 1);
  // "Is it nut free?", "you don't have paneer?", "why no paneer dishes?"
  const asksFree = !before && next === "free" && words.slice(end + 1, end + 3).includes("?");
  const asksHave = (lastBefore === "have" || at(words, index - 1) === "have") && next === "?";
  if (asksFree || asksHave || at(words, index - 1) === "why") return true;
  // "No peanut allergy", "I don't have a peanut allergy"
  const isAllergyName = next === "allergic" && ruleAfter(words, end) > 0;
  if (isAllergyName && (word === "no" || lastBefore === "have")) return true;
  // "Remove the paneer" is about the cart. "Remove the egg from it" is about the food.
  if (word === "remove") return next !== "from";
  if (word === "leave" && before === 1) return next !== "out";
  // "Skip the egg roll", "no butter chicken instead" and "no egg biryani, veg one" name a dish.
  const swaps = at(words, end + 1) === "instead" || at(words, end + 3) === "one";
  return DISH_WORD.has(next) && (/^(skip|hold|minus)$/.test(word) || (word === "no" && swaps));
}

/** What is said about the foods that start here or right after. Null when there are none. */
function readFoods(words: Words, index: number) {
  const word = at(words, index);
  const allows = covers(words, index, ALLOWS);
  const before = allows || ruleBefore(words, index);
  // "Shahi paneer, nut free": the comma ends the dish.
  const endsDish = /^(paneer|chicken|mutton|rice)$/.test(word) && at(words, index + 1) === ",";
  const isName = at(words, index + 1) === "allergic";
  if (!before && (endsDish || !foodAt(words, index, isName))) return null;
  const isAllergy =
    before > 1 && (/^(allergic|react)$/.test(word) || at(words, index + 1) === "to");
  const mayGuess = isAllergy || isName || word === "no" || word === "without";
  const { foods, end } = foodsFrom(words, index + before, isAllergy, mayGuess);
  if (foods.length === 0) return null;

  const isFine = covers(words, end, IS_ALLOWED);
  if (allows || (isFine && !before)) {
    const says = isClearlyAllowed(words, index, end + isFine) ? "allowed" : "nothing";
    return { foods, end: end + isFine, says };
  }
  const after = ruleAfter(words, end);
  const isCondition = /^(coeliac|celiac)$/.test(word) && !NOT.has(at(words, index - 1));
  if (!(before || after || isCondition) || isNotMeant(words, index, before, end)) {
    return { foods, end, says: "nothing" };
  }
  return { foods, end: end + after, says: "avoided" };
}

/** Finds "no egg or milk" and "nuts are fine", and takes them out of the request. */
export function takeAvoided(text: string) {
  const tokens = [...text.matchAll(TOKEN)];
  const words = tokens.map(([token]) => plain(token));
  const avoided: string[] = [];
  const allowed: string[] = [];
  let rest = "";
  let readUntil = 0;
  for (let index = 0, next = 0; index < words.length; index = next) {
    next = index + 1;
    const reading = readFoods(words, index);
    if (!reading) continue;
    const { foods, end, says } = reading;
    next = end;
    if (says !== "nothing") {
      (says === "avoided" ? avoided : allowed).push(...foods);
      const last = tokens[end - 1];
      rest += `${text.slice(readUntil, tokens[index]?.index)} `;
      readUntil = last ? last.index + last[0].length : text.length;
    }
  }
  return { avoided, allowed, rest: rest + text.slice(readUntil) };
}

const SAYS_ALLERGY =
  /\b(?:(?:al+|el+)[ea]r[gj]\w*|intoleran\w*|anaphyla\w*|react|kills?\s+me|makes?\s+me\s+(?:sick|ill|itchy)|(?:get|got|gives?\s+me|gave\s+me)\s+(?:an?\s+)?(?:hives|rash(?:es)?)|suit\s+nahi)\b/i;
const DENIED =
  /\b(?:no|not|never|any|without|koi|don['’]?t\s+have\s+a|do\s+not\s+have\s+a)\s+(?:\w+\s+)?(?:al+|el+)[ea]r[gj]\w*|\b(?:al+|el+)[ea]r[gj]\w*\s+(?:nahi|none|once)\b|\bspicy(?:\s+food)?\s+makes?\s+me\s+sick\b/gi;
const ASKS_IN_GENERAL = /^(?!.*\b(?:i|i['’]m|i['’]ve|my|me|we|our|mujhe|mere|meri)\b).*\?\s*$/is;

/** An allergy without a food, or to a food we do not know, must be asked about. */
export function mentionsUnknownAllergy(text: string): boolean {
  const claimed = hindiToLatin(text).replace(DENIED, " ");
  if (!SAYS_ALLERGY.test(claimed) || ASKS_IN_GENERAL.test(claimed)) return false;
  const { avoided, rest } = takeAvoided(claimed);
  const { known, unverified } = parseAllergens(avoided);
  const isAnswered = known.length > 0 || (unverified.length > 0 && !SAYS_ALLERGY.test(rest));
  return !isAnswered || unverified.some((food) => !isUnlabelledFood(food));
}
