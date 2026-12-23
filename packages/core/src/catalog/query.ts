import type { SearchInput } from "../contracts/inputs.ts";
import { takeAvoided } from "../dietary/allergens.ts";
import { parseDiet, stricterDiet } from "../dietary/diet.ts";

export type SearchLimits = Pick<
  SearchInput,
  "diet" | "veg" | "exclude_allergens" | "max_price" | "max_eta_minutes" | "min_spice" | "max_spice"
>;

/** "3 or more" is what the search contract calls spicy, and "2 or less" mild. */
const SPICY = 3;
const MILD = 2;

const DIET =
  /\b(?:(?:non[\s-]*)?veg(?:etarian)?|pure[\s-]*veg|shakahari|jain|eggetarian|eggless)\b/gi;

const UNDER = String.raw`\b(?:under|below|less\s+than|within|max(?:imum)?|up\s*to|budget(?:\s+(?:is|of))?)`;
/** Hinglish puts the limit after the number: "200 ke andar", "300 se kam", "30 minute mein". */
const OR_LESS = String.raw`(?:ke\s+(?:andar|niche|neeche)|se\s+kam|tak|or\s+(?:less|under)|max(?:imum)?)\b`;
const MONEY = String.raw`(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*)(?:\s*(?:rs|rupees?|rupaye|inr)\b)?`;
const MINUTES = String.raw`(\d+)\s*min(?:ute)?s?\b`;

const HOUR = /\b(?:in|within|under)\s+(half\s+an?|an|one|1)\s+hour\b/gi;
/** "in" needs a time unit, because "in 2 boxes" is not a price. */
const TIME_LIMITS = [
  new RegExp(String.raw`(?:${UNDER}|\bin)\s+${MINUTES}`, "gi"),
  new RegExp(String.raw`\b${MINUTES}\s+(?:mein|me|${OR_LESS})`, "gi"),
];
const PRICE_LIMITS = [
  new RegExp(String.raw`${UNDER}\s*${MONEY}`, "gi"),
  new RegExp(String.raw`(?<![\d,])${MONEY}\s*${OR_LESS}`, "gi"),
];

const HOT = "(?:spicy|teekh?[aei]|tikh?[aei])";
const NOT_SPICY = new RegExp(
  String.raw`\b(?:(?:not|less|non|kam)[\s-]+(?:(?:too|very|so|that)\s+)?(?:${HOT}|mirchi?)|${HOT}\s+(?:nahi|mat)|(?:bina|no|without)\s+(?:mirchi?|spice)|mild)\b`,
  "gi",
);
const IS_SPICY = new RegExp(String.raw`\b${HOT}\b`, "gi");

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

  const { avoided, rest } = takeAvoided(text);
  avoid(avoided);
  let query = rest.replace(DIET, (word) => {
    const diet = /shakahari/i.test(word) ? "veg" : parseDiet(word);
    if (diet) limits.diet = stricterDiet(limits.diet ?? diet, diet);
    if (word.toLowerCase() === "eggless") avoid(["egg"]);
    return " ";
  });
  query = query.replace(HOUR, (_, length: string) =>
    atMost("max_eta_minutes", length.startsWith("half") ? 30 : 60),
  );
  for (const pattern of TIME_LIMITS) {
    query = query.replace(pattern, (_, minutes: string) =>
      atMost("max_eta_minutes", Number(minutes)),
    );
  }
  for (const pattern of PRICE_LIMITS) {
    query = query.replace(pattern, (_, amount: string) =>
      atMost("max_price", Number(amount.replaceAll(",", ""))),
    );
  }
  query = query
    .replace(NOT_SPICY, () => atMost("max_spice", MILD))
    .replace(IS_SPICY, () => {
      limits.min_spice = Math.max(limits.min_spice ?? 0, SPICY);
      return " ";
    });
  return { query: query.trim().replace(/\s+/g, " "), limits };
}
