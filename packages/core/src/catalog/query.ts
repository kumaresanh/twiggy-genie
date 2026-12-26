import type { SearchInput } from "../contracts/inputs.ts";
import { takeAvoided } from "../dietary/avoided.ts";
import { type Diet, parseDiet, stricterDiet } from "../dietary/diet.ts";
import { hindiToLatin } from "../language/hindi.ts";
import { UNDER, wordsToDigits } from "../language/numbers.ts";

export type SearchLimits = Pick<
  SearchInput,
  | "diet"
  | "veg"
  | "exclude_allergens"
  | "max_price"
  | "max_eta_minutes"
  | "min_spice"
  | "max_spice"
  | "sort"
>;

/** "3 or more" is what the search contract calls spicy, and "2 or less" mild. */
const SPICY = 3;
const MILD = 2;

const NONVEG = String.raw`non[\s-]*veg(?:etarian)?`;
/** "No non-veg" means vegetarian, and "not vegetarian" asks for nothing. */
const NO_MEAT = new RegExp(
  String.raw`\b(?:no|not|avoid|without|bina|(?:don['’]?t|do\s+not|never|can['’]?t|cannot)\s+(?:eat|have|want))\s+(?:any\s+)?(?:${NONVEG}|meat)\b|\b(?:${NONVEG}|meat)\s+(?:nahi|mat|na)\b`,
  "gi",
);
const NOT_A_DIET =
  /\b(?:not|isn['’]?t|never)\s+(?:a\s+|an\s+|pure\s+)?(?:veg(?:etarian|an)?|jain)\b|\bveg\s+(?:nahi|mat)\b/gi;
const DIET = new RegExp(
  String.raw`\b(?:${NONVEG}|vegan|pure[\s-]*veg|veg(?:etarian)?|shakahari|jains?|eggetarian|eggless)\b`,
  "gi",
);

/** Hinglish puts the limit after the number: "200 ke andar", "300 se kam", "30 minute mein". */
const OR_LESS = String.raw`(?:ke\s+(?:andar|niche|neeche)|se\s+kam|tak|or\s+(?:less|under)|max(?:imum)?)\b`;
const RUPEES = String.raw`(?:rs|rupees?|rupa(?:y|ye|iya|iye|yya)|inr)\b`;
const NUMBER = String.raw`(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+)(?![.,]\d)(?=\b|${RUPEES})`;
const MONEY = String.raw`(?:(?:₹|rs\.?|inr)\s*)?${NUMBER}(?:\s*${RUPEES})?`;
/** Money that says so itself needs less around it: "dosa ₹300 mein", "in 20 minutes and ₹300". */
const CLEAR_MONEY = String.raw`(?:(?:₹|\brs\.?|\binr)\s*${NUMBER}|\b${NUMBER}\s*${RUPEES})`;
const MINUTES = String.raw`(?<![\d.,])(\d+)\s*min(?:ute)?s?\b`;

const HOURS = new RegExp(
  String.raw`(?:${UNDER}|\bin)\s+(half\s+an?|an|one|\d+)\s*(?:hours?|hrs?|ghante)\b|\b(aadhe|ek|(?<![.,])\d+)\s+(?:hour|ghante)\s+(?:mein|me|${OR_LESS})`,
  "gi",
);
/** "in" needs a time unit, because "in 2 boxes" is not a price. */
const TIME_LIMITS = [
  new RegExp(String.raw`(?:${UNDER}|\bin)\s+${MINUTES}`, "gi"),
  new RegExp(String.raw`\b${MINUTES}\s+(?:mein\b|me\b|${OR_LESS})`, "gi"),
  new RegExp(String.raw`\b(?:ok|okay|fine)\s+if\s+it\s+takes\s+${MINUTES}`, "gi"),
];
/** "Max 2 dosas" counts plates. A smaller number than this is a price only with ₹ or rupees. */
const LEAST_PRICE = 20;
/** A bare "290 is fine" or "ok 290" answers a question about the price. */
const PRICE_LIMITS = [
  new RegExp(String.raw`\bbetween\s+(?:₹|rs\.?|inr)?\s*[\d,]+\s*(?:and|to|aur|-)\s*${MONEY}`, "gi"),
  new RegExp(String.raw`\bi\s+have\s+(?:only\s+)?${MONEY}(?=\s*$|[.!?])`, "gi"),
  /^\s*(?:ok(?:ay)?\s+(\d{3,})|(\d{3,})\s+(?:is\s+(?:fine|ok(?:ay)?)|chalega))\s*[.!]?$/i,
  new RegExp(String.raw`${UNDER}\s*${MONEY}`, "gi"),
  new RegExp(String.raw`(?<![\d,])${MONEY}\s*${OR_LESS}`, "gi"),
  new RegExp(String.raw`(?:\b(?:and|for|aur)\s+|,\s*)${CLEAR_MONEY}\s*$`, "gi"),
  new RegExp(String.raw`${CLEAR_MONEY}\s+(?:mein|me)\b`, "gi"),
  new RegExp(String.raw`(?<![\d,])${MONEY}\s+(?:ka\s+)?budget\b`, "gi"),
];

function hoursToMinutes(length: string): number {
  if (/^(half|aadhe)/i.test(length)) return 30;
  return 60 * (Number(length) || 1);
}

const HOT = "(?:spicy|teekh?[aei]|tikh?[aei])";
const HEAT = `(?:${HOT}|spic(?:e|es)|mirchi?)`;
const FILLER =
  "(?:(?:too|very|so|that|much|make|made|want|like|eat|handle|take|it|be|anything|any|zyada)\\s+)*";
const MILD_WORD = "(?:mild|bland|(?:ph|f)eek[aei])";
/**
 * Tried in this order, because "not mild" asks for heat and "not too mild" for nothing special. "It
 * was spicy" is about another day, and only "it was too spicy" says what to do now.
 */
const SPICE = new RegExp(
  String.raw`\b(?:${[
    String.raw`not\s+too\s+${MILD_WORD}|medium\s+${HOT}`,
    String.raw`(?:was|were)\s+(?:(?:not|very|so|really|quite)\s+)*${HOT}(?!\s+enough)`,
    String.raw`(?<hotter>(?:not|(?:is|was)n['’]?t)\s+${HOT}\s+enough|not\s+less\s+${HOT}|(?:not?|nothing)\s+${MILD_WORD})`,
    `(?<milder>${[
      String.raw`(?:no|not(?:\s+a\s+fan\s+of)?|nothing|(?:do|does|ca|is|should|must|wo)n['’]?t|cannot|never|without|less|low|zero|hates?|avoid|skip|non|kam|bina|(?:any|every)thing\s+but)[\s-]+${FILLER}${HEAT}`,
      String.raw`${HEAT}\s+(?:nahi|mat|na|kam|(?:food\s+)?makes?\s+me\s+sick)`,
      String.raw`(?:last\s+time\s+)?(?:it\s+)?(?:was|were|is|['’]s)\s+(?:way\s+|a\s+bit\s+)?too\s+${HOT}(?:\s+last\s+time)?|too\s+${HOT}\s+(?:for\s+(?:me|us)|last\s+time)`,
      String.raw`spice\s+level\s+2\s+or\s+less|${MILD_WORD}`,
    ].join("|")})`,
    `(?<hot>${HOT})`,
  ].join("|")})\b`,
  "gi",
);
/** "Spicy... no, mild" takes back what was said before. */
const TAKES_BACK = /\b(?:no,|actually)\s*(?:make\s+it\s*)?$/i;

/** "Fast food" is a kind of food, not a wish for speed. */
const SORTS = {
  cheapest: /\b(?:cheap(?:er|est)?|affordable|(?:sabse\s+)?sast[aei])\b/gi,
  fastest: /\b(?:fastest|quick(?:ly|est)?|fast(?!\s+food)|asap|jaldi(?:\s+se)?)\b/gi,
  top_rated:
    /\b(?:(?:best|top|highest|most\s+popular|popular|famous)(?:[\s-]*rated)?|(?:sabse\s+)?(?:accha|badhiya))\b/gi,
};

/** Extract limits without treating dish quantities or restaurant numbers as prices. */
export function parseSearchQuery(text: string, fields: SearchLimits = {}) {
  const limits = { ...fields };
  if (limits.veg) limits.diet = stricterDiet(limits.diet ?? "veg", "veg");
  const avoid = (terms: string[]) => {
    if (terms.length > 0)
      limits.exclude_allergens = [...(limits.exclude_allergens ?? []), ...terms];
  };
  const atMost = (field: "max_price" | "max_eta_minutes" | "max_spice", value: number) => {
    limits[field] = Math.min(limits[field] ?? Number.POSITIVE_INFINITY, value);
    return " ";
  };

  const eats = (diet: Diet) => {
    limits.diet = stricterDiet(limits.diet ?? diet, diet);
    return " ";
  };

  const { avoided, rest } = takeAvoided(hindiToLatin(text));
  avoid(avoided);
  const expanded = wordsToDigits(rest);
  const amountOnly = expanded !== rest && !/\bdozen\b/i.test(rest) && /^\s*\d+\s*$/.test(expanded);
  let query = (amountOnly ? atMost("max_price", Number(expanded)) : expanded)
    .replace(NO_MEAT, () => eats("veg"))
    .replace(NOT_A_DIET, " ")
    .replace(DIET, (word) => {
      if (/^eggless$/i.test(word)) avoid(["egg"]);
      if (/^vegan$/i.test(word)) avoid(["dairy"]);
      if (/^jains$/i.test(word)) return eats("jain");
      const diet = /^(?:shakahari|vegan)$/i.test(word) ? "veg" : parseDiet(word);
      return diet ? eats(diet) : " ";
    })
    .replace(HOURS, (_, before?: string, after?: string) =>
      atMost("max_eta_minutes", hoursToMinutes(before ?? after ?? "1")),
    );
  for (const pattern of TIME_LIMITS) {
    query = query.replace(pattern, (_, minutes: string) =>
      atMost("max_eta_minutes", Number(minutes)),
    );
  }
  const spice = new Set<"hot" | "mild">();
  query = query.replace(SPICE, (...found) => {
    const { hotter, milder, hot } = found.at(-1);
    const index: number = found.at(-3);
    if (TAKES_BACK.test(query.slice(Math.max(0, index - 40), index))) spice.clear();
    if (hotter || hot) spice.add("hot");
    if (milder) spice.add("mild");
    return " ";
  });
  // "Spicy paneer and mild dal" is about two dishes, so it limits neither.
  if (spice.size === 1) {
    if (spice.has("hot")) limits.min_spice = Math.max(limits.min_spice ?? 0, SPICY);
    else atMost("max_spice", MILD);
  }
  for (const pattern of PRICE_LIMITS) {
    query = query.replace(pattern, (words: string, ...found: unknown[]) => {
      const digits = found.find((group) => typeof group === "string") as string;
      const amount = Number(digits.replaceAll(",", ""));
      const isPrice = amount >= LEAST_PRICE || /₹|\brs|inr|rup[ae]/i.test(words);
      return isPrice ? atMost("max_price", amount) : ` ${amount} `;
    });
  }
  for (const sort of ["cheapest", "fastest", "top_rated"] as const) {
    query = query.replace(SORTS[sort], () => {
      limits.sort ??= sort;
      return " ";
    });
  }
  return { query: query.trim().replace(/\s+/g, " "), limits };
}
