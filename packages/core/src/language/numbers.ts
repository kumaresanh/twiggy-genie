/** Numbers people say or dictate as words, in English and Hindi. */
const counted = (words: string, step = 1) =>
  words.split(" ").map((word, index) => [word, (index + 1) * step] as const);
const VALUES = new Map<string, number>([
  ...counted(
    "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
  ),
  ...counted("ten twenty thirty forty fifty sixty seventy eighty ninety", 10),
  ...counted(
    "ek do teen char paanch chhe saat aath nau das gyarah barah terah chaudah pandrah solah satrah atharah unnis",
  ),
  ...counted("das bees tees chalis pachaas saath sattar assi nabbe", 10),
  ["a", 1],
  ["dedh", 1.5],
  ["dhai", 2.5],
  ["panch", 5],
  ["pachees", 25],
  ["pachis", 25],
  ["chaalis", 40],
  ["chalees", 40],
  ["pachas", 50],
]);
const SCALES = new Map([
  ["dozen", 12],
  ["hundred", 100],
  ["sau", 100],
  ["thousand", 1_000],
  ["hazaar", 1_000],
  ["hazar", 1_000],
  ["k", 1_000],
]);
/** Said before a number: "saadhe teen sau" is 350, "paune do sau" 175 and "sava sau" 125. */
const PARTS = new Map([
  ["saadhe", 0.5],
  ["sadhe", 0.5],
  ["paune", -0.25],
  ["sava", 0.25],
  ["sawa", 0.25],
]);

/** Words that announce a limit: "under 300". The search reads limits with the same words. */
export const UNDER = String.raw`\b(?:under|below|(?:less|cheaper)\s+than|not\s+above|(?:no|not)\s+more\s+than|at\s+most|within|max(?:imum)?|up\s*to|budget(?:\s+(?:is|of|hai))?\s*:?)`;
const AFTER_LIMIT = new RegExp(String.raw`${UNDER}\s*(?:₹|rs\.?|inr)?\s*$`, "i");
const LONGEST_LIMIT = 64;
const UNIT = /^(min(ute)?s?|hours?|hrs?|ghante|rupees?|rupaye|rs)$/;

export const numberWord = (word: string): number | undefined => VALUES.get(word);

/** Adds up "two hundred fifty". Undefined when a word does not fit, so no number is half read. */
function amountOf(words: string[], isLimit: boolean): number | undefined {
  let total = 0;
  let smallestScale = Number.POSITIVE_INFINITY;
  let count = 0;
  let part = 0;
  for (const [index, word] of words.entries()) {
    const scale = SCALES.get(word);
    const value = VALUES.get(word) ?? Number(word.replaceAll(",", ""));
    if (scale !== undefined) {
      const amount = ((count || 1) + part) * scale;
      if (amount >= smallestScale || (scale === 12 && total > 0)) return;
      total += amount;
      smallestScale = scale;
      count = 0;
      part = 0;
    } else if (PARTS.has(word)) {
      if (count || part) return;
      part = PARTS.get(word) ?? 0;
    } else if (count === 0) {
      count = value;
    } else if (count >= 20 && count % 10 === 0 && value < 10) {
      count += value;
    } else if (isLimit && index === 1 && count < 10 && value >= 10 && value < 100) {
      // "Under one fifty" is 150.
      total = count * 100;
      smallestScale = 100;
      count = value;
    } else return;
  }
  const amount = total + count;
  return part === 0 && count < smallestScale && Number.isSafeInteger(amount) ? amount : undefined;
}

/**
 * Writes amounts as digits: "under two hundred and fifty" becomes "under 250". A number that does
 * not add up becomes "?", because half a number would be a wrong limit.
 */
export function wordsToDigits(spoken: string): string {
  const text = spoken.replace(/\bhalf\s+(?:a\s+)?dozen\b/gi, "6");
  const tokens = [...text.toLowerCase().matchAll(/\d+(?:[.,]\d+)*|[a-z]+|[^\s-]/g)];
  const word = (index: number) => tokens[index]?.[0] ?? "";
  /** "K" alone is an okay, and "1 k" a thousand. */
  const isScale = (index: number, words: string[]) =>
    SCALES.has(word(index)) && (word(index) !== "k" || words.length > 0);
  const isNumber = (index: number) =>
    word(index) === "a"
      ? SCALES.has(word(index + 1))
      : VALUES.has(word(index)) || PARTS.has(word(index)) || /^\d/.test(word(index));

  let result = "";
  let copied = 0;
  for (let index = 0, next = 0; index < tokens.length; index = next) {
    next = index + 1;
    // "Kar do" means "please do", and not two.
    if (word(index) === "do" && word(index - 1) === "kar") continue;
    const words: string[] = [];
    let end = index;
    for (; end < tokens.length; end++) {
      const joins = /^(and|aur)$/.test(word(end)) && SCALES.has(word(end - 1));
      if (joins && words.length > 0 && isNumber(end + 1)) continue;
      if (!isNumber(end) && !isScale(end, words)) break;
      words.push(word(end));
    }
    const first = tokens[index];
    const last = tokens[end - 1];
    if (!first || !last || words.length === 0) continue;
    next = end;
    const isDigits = words.length === 1 && /^\d/.test(first[0]);
    const before = text.slice(Math.max(0, first.index - LONGEST_LIMIT), first.index);
    const isLimit = AFTER_LIMIT.test(before);
    const hasScale = words.some((some) => SCALES.has(some));
    // "Biryani for two" is no amount.
    if (isDigits || !(hasScale || isLimit || UNIT.test(word(end)))) continue;
    result += text.slice(copied, first.index) + (amountOf(words, isLimit) ?? "?");
    copied = last.index + last[0].length;
  }
  return result + text.slice(copied);
}
