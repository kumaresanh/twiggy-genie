import {
  allowedAgain,
  type CartView,
  type Diet,
  hindiToLatin,
  type PreviewInput,
  parseAllergens,
  parseSearchQuery,
  type SearchInput,
  stricterDiet,
  type TighterRestrictions,
  takeAvoided,
  type WantedLimits,
} from "@twiggy/core";

/** Safety limits from the chat. They hold until the chat ends, and add to the saved profile. */
export interface Avoid {
  diet: Diet | null;
  allergens: string[];
}

/** Wishes for the next dish. They hold until the user has seen a preview. */
export interface Wishes {
  /** From "veg dosa". "I am vegetarian" is not a wish: it goes to Avoid. */
  diet?: Diet;
  max_price?: number;
  /** "200 each" limits a plate, "500 total" the cart. Otherwise the price covers this request. */
  priceFor?: "plate" | "cart";
  max_eta_minutes?: number;
  min_spice?: number;
  max_spice?: number;
  /** What matters most: "the best rated dish", "the cheapest dosa". */
  sort?: SearchInput["sort"];
}

export interface Limits {
  avoid: Avoid;
  wishes: Wishes;
}

/** What one message says about limits, including what it takes back. */
export interface MessageLimits extends Limits {
  allows: string[] | "all";
  forgetsPrice: boolean;
  /** "Don't forget my allergies" is about limits that Genie already has. */
  isReminder: boolean;
  /** The message without these parts: "no peanuts, place the order" asks to place the order. */
  rest: string;
}

const PER_PLATE =
  /\b(?:each|per\s+(?:plate|person|head|dish|piece)|apiece|a\s+plate|ek\s+plate)\b/i;
const WHOLE_CART = /\b(?:total|in\s+all|altogether|overall|kul)\b/i;
const ABOUT_THE_PERSON =
  /\b(?:(?:i\s*am|i['’]?m|we\s+are|we['’]?re|main|hum|i\s+eat)\s+(?:a\s+|an\s+|pure\s+|strict(?:ly)?\s+|only\s+)*(?:veg|eggetarian|shakahari)|only\s+veg|veg(?:etarian)?\s+(?:food\s+)?only|pure[\s-]*veg|vegan|(?:no|don['’]?t\s+eat|do\s+not\s+eat|never\s+eat)\s+(?:any\s+)?(?:non[\s-]*veg|meat)|(?:non[\s-]*veg|meat)\s+(?:nahi|mat))/i;
/** "Is it very spicy?" asks about a dish. It does not ask for a spicy one. */
export const ASKS_ABOUT_A_DISH =
  /^\s*(?:(?:is|are|was)\s+(?:it|this|that|they|these|the)\b|(?:does|how)\b|kya\s+(?:yeh|ye|it)\b).*\?\s*$/i;

/** Takes back every limit. It must be the whole thought: "don't forget my allergies" keeps them. */
const ALLOWS_ALL =
  /(?:^|[.,!;])\s*(?:(?:please|pls|ok|okay|no|now|actually|sorry|genie)\s+)*(?:(?:remove|forget|drop|lift|clear)\s+(?:(?:that|this|the|these|those|my|all)\s+)*(?:food\s+|dietary\s+)?(?:restrictions?|allerg(?:y|ies))|i(?:\s+am|['’]?m)\s+not\s+allergic\s+to\s+anything|i\s+can\s+eat\s+(?:any|every)thing)(?:\s+(?:now|again|at\s+all|please))*\s*(?:[.,!;]|$)/i;
const MAY_KEEP_SOME = /\?|\b(?:but|except|if|when|only|unless|else|other|besides)\b/i;
const REMINDER =
  /\b(?:forget|remember|remove|drop|clear|lift|keep|know)\b[^.,!?;]*\b(?:allerg(?:y|ies)|restrictions?)\b[^.,!?;]*/i;
const FORGETS_PRICE =
  /\b(?:forget|ignore|drop|remove|cancel|no)\s+(?:(?:the|that|my|any)\s+)*(?:price|budget|limit)\b|\b(?:price|money|budget|cost)\s+(?:does\s*n['’]?t|does\s+not|is\s+not|isn['’]?t|is\s+no)\s+(?:matter|an?\s+(?:issue|problem))|\bany\s+price\b|\bpais[ae]\s+ki\s+(?:koi\s+)?(?:tension|chinta)\b/i;

/** Reads the limits a person states in a message. The model can add to them but not drop them. */
export function readLimits(text: string): MessageLimits {
  const { diet, exclude_allergens, max_price, max_eta_minutes, min_spice, max_spice, sort } =
    parseSearchQuery(text).limits;
  const { known, unverified } = parseAllergens(exclude_allergens ?? []);
  const latin = hindiToLatin(text);
  const { allowed, rest } = takeAvoided(latin);
  const lasts = diet === "jain" || ABOUT_THE_PERSON.test(latin);
  const priceFor = PER_PLATE.test(latin) ? "plate" : WHOLE_CART.test(latin) ? "cart" : null;
  return {
    avoid: { diet: (lasts && diet) || null, allergens: [...known, ...unverified] },
    wishes: ASKS_ABOUT_A_DISH.test(latin)
      ? {}
      : {
          ...(diet && diet !== "nonveg" && !lasts && { diet }),
          ...(max_price !== undefined && { max_price, ...(priceFor && { priceFor }) }),
          ...(max_eta_minutes !== undefined && { max_eta_minutes }),
          ...(min_spice !== undefined && { min_spice }),
          ...(max_spice !== undefined && { max_spice }),
          ...(sort && { sort }),
        },
    allows: ALLOWS_ALL.test(latin) && !MAY_KEEP_SOME.test(latin) ? "all" : allowedAgain(allowed),
    forgetsPrice: FORGETS_PRICE.test(latin),
    isReminder: REMINDER.test(rest),
    rest: rest.replace(FORGETS_PRICE, " ").replace(REMINDER, " "),
  };
}

const strictest = (...diets: (Diet | null | undefined)[]): Diet | null =>
  diets.reduce<Diet | null>((a, b) => (a && b ? stricterDiet(a, b) : (a ?? b ?? null)), null);

/**
 * Safety limits add up until the user takes one back. What the same message rules out wins, and the
 * saved profile never changes here.
 */
export function addAvoid(before: Avoid, { avoid, allows }: MessageLimits): Avoid {
  const kept = allows === "all" ? [] : before.allergens.filter((food) => !allows.includes(food));
  return {
    diet: strictest(allows === "all" ? null : before.diet, avoid.diet),
    allergens: [...new Set([...kept, ...avoid.allergens])],
  };
}

/** Newer wishes replace older ones of the same kind. Hot and mild are the same kind. */
export function addWishes(before: Wishes, { wishes, forgetsPrice }: MessageLimits): Wishes {
  const { min_spice, max_spice, max_price, priceFor, ...rest } = before;
  const saysSpice = wishes.min_spice !== undefined || wishes.max_spice !== undefined;
  const saysPrice = wishes.max_price !== undefined || forgetsPrice;
  return {
    ...rest,
    ...(!saysSpice && min_spice !== undefined && { min_spice }),
    ...(!saysSpice && max_spice !== undefined && { max_spice }),
    ...(!saysPrice && max_price !== undefined && { max_price }),
    ...(!saysPrice && priceFor && { priceFor }),
    ...wishes,
  };
}

/** "Something good" sorts a search, but does not say for what. "Something cheap" does. */
export const hasWish = ({ sort, ...others }: Wishes) =>
  Object.keys(others).length > 0 || (sort !== undefined && sort !== "top_rated");

/** "₹600 in total" is about the whole cart, so it outlives one choice. All other wishes end with it. */
export const lastingWishes = ({ max_price, priceFor }: Wishes): Wishes =>
  priceFor === "cart" && max_price ? { max_price, priceFor } : {};

/** The chat's safety limits, in the form the tools take. */
export function restrictionsOf(avoid: Avoid, wished?: Diet): TighterRestrictions {
  const diet = strictest(avoid.diet, wished);
  return { ...(diet && { diet }), exclude_allergens: avoid.allergens };
}

const smaller = (a: number | undefined, b: number | undefined) =>
  a === undefined ? b : b === undefined ? a : Math.min(a, b);

/** Only an explicit whole-cart price caps a preview of dishes already in the cart. */
export function limitPreview({ avoid, wishes }: Limits, input: PreviewInput = {}): PreviewInput {
  const total = wishes.priceFor === "cart" ? wishes.max_price : undefined;
  const max_total = smaller(total, input.max_total);
  return { ...restrictionsOf(avoid), ...(max_total !== undefined && { max_total }) };
}

/** Puts the user's limits on whatever the model chose to search for. */
export function limitSearch(input: SearchInput, { avoid, wishes }: Limits): SearchInput {
  const max_price = smaller(input.max_price, wishes.max_price);
  const max_eta_minutes = smaller(input.max_eta_minutes, wishes.max_eta_minutes);
  const statesSpice = wishes.min_spice !== undefined || wishes.max_spice !== undefined;
  const { min_spice, max_spice } = statesSpice ? wishes : input;
  const { min_spice: _, max_spice: __, ...others } = input;
  const diet = strictest(input.diet, avoid.diet, wishes.diet);
  const sort = wishes.sort ?? input.sort;
  return {
    ...others,
    ...(diet && { diet }),
    ...(sort && { sort }),
    exclude_allergens: [...new Set([...(input.exclude_allergens ?? []), ...avoid.allergens])],
    ...(max_price !== undefined && { max_price }),
    ...(max_eta_minutes !== undefined && { max_eta_minutes }),
    ...(min_spice !== undefined && { min_spice }),
    ...(max_spice !== undefined && { max_spice }),
  };
}

type Items = CartView["items"];
const costOfItems = (items: Items) => items.reduce((sum, { line_total }) => sum + line_total, 0);

/** What is left of the dishes that were in the cart before this message. */
function costOfEarlier(now: Items, before: Items, except: string | undefined): number {
  return now.reduce((sum, { dish_id, quantity, price }) => {
    if (dish_id === except) return sum;
    const earlier = before.find((item) => item.dish_id === dish_id)?.quantity ?? 0;
    return sum + price * Math.min(quantity, earlier);
  }, 0);
}

interface CartChange {
  /** The new quantity of an existing dish, or how many are added. */
  quantity: number;
  /** The line this change rewrites: the dish being changed, or the one being swapped out. */
  rewrites: string | undefined;
  now: Items;
  before: Items;
}

/** The most the whole cart may cost after a change. The cart itself checks it on today's prices. */
export function maxTotalAfter(
  { max_price, priceFor }: Wishes,
  { quantity, rewrites, now, before }: CartChange,
): number | undefined {
  if (max_price === undefined || priceFor === "cart") return max_price;
  if (priceFor === "plate") {
    return costOfItems(now.filter(({ dish_id }) => dish_id !== rewrites)) + max_price * quantity;
  }
  return costOfEarlier(now, before, rewrites) + max_price;
}

/** The limits for one cart change. The model's own are left out, because it may invent some. */
export function limitChange(
  { avoid, wishes }: Limits,
  change: CartChange,
): WantedLimits & TighterRestrictions {
  const { max_eta_minutes, min_spice, max_spice } = wishes;
  const max_total = maxTotalAfter(wishes, change);
  return {
    ...restrictionsOf(avoid, wishes.diet),
    ...(max_total !== undefined && { max_total }),
    ...(max_eta_minutes !== undefined && { max_eta_minutes }),
    ...(min_spice !== undefined && { min_spice }),
    ...(max_spice !== undefined && { max_spice }),
  };
}
