import {
  type Dish,
  dishFamily,
  isDeliverable,
  nearestSentence,
  noSuchRestaurant,
  noSuchWord,
  parseSearchQuery,
  type Restaurant,
  restrictionProblem,
  SEARCH_ONE_DISH,
  type SearchInput,
  type SearchLimits,
  type SearchView,
} from "@twiggy/core";
import type { Context } from "../context.ts";
import {
  catalogCustomer,
  type Reader,
  restrictionsFor,
  verificationNotes,
} from "../profiles/customer.ts";
import { presentDish, presentRestaurant } from "./present.ts";
import { dishTerms, namedBranch, searchTerms, wordsOf } from "./query.ts";

const DISHES_PER_RESTAURANT = 3;
const MOST_CLOSED = 5;
const MOST_REASONS = 3;

type Shown = ReturnType<typeof presentDish>;

interface Candidate {
  dish: Shown;
  restaurant: Restaurant;
  matchedWords: number;
  score: number;
}

/** How far a dish is outside each limit. Up to 0 it fits. */
const EXCESS = {
  max_price: (dish: Shown, most: number) => dish.price - most,
  max_eta_minutes: (dish: Shown, most: number) => dish.eta_minutes - most,
  min_spice: (dish: Shown, least: number) => least - dish.spice_level,
  max_spice: (dish: Shown, most: number) => dish.spice_level - most,
};
type Limit = keyof typeof EXCESS;
const LIMITS = Object.keys(EXCESS) as Limit[];

const excess = (dish: Shown, limit: Limit, limits: SearchLimits) => {
  const asked = limits[limit];
  return asked === undefined ? 0 : EXCESS[limit](dish, asked);
};

/** What comes first when the user says what matters most. */
const SORT_BY: Record<NonNullable<SearchInput["sort"]>, (dish: Shown) => number> = {
  cheapest: (dish) => dish.price,
  fastest: (dish) => dish.eta_minutes,
  top_rated: (dish) => -dish.rating,
};

function ranked(candidates: Candidate[], sort: SearchInput["sort"]): Candidate[] {
  const key = sort ? SORT_BY[sort] : () => 0;
  return candidates.toSorted(
    (a, b) =>
      b.matchedWords - a.matchedWords ||
      key(a.dish) - key(b.dish) ||
      b.score - a.score ||
      a.dish.dish_id.localeCompare(b.dish.dish_id),
  );
}

/**
 * The words that fit a dish. A food word must be in the dish name: "chicken biryani" is not Butter
 * Chicken from a place called Biryani Hub. Naming the place itself selects its whole menu.
 */
function matcher(
  { literal, food }: ReturnType<typeof searchTerms>,
  restaurant: Restaurant,
  dishWords: Set<string>,
) {
  const name = new Set(wordsOf(restaurant.name));
  if (food.length > 1 && literal.every((word) => name.has(word))) return () => food;
  const place = name.intersection(new Set(literal)).union(new Set(wordsOf(restaurant.cuisine)));
  return (dish: Dish) => {
    const own = new Set(dishTerms(dish.name));
    return food.filter((word) => own.has(word) || (!dishWords.has(word) && place.has(word)));
  };
}

/** One portion of each dish. Without a wish about it, that is the cheapest one that fits. */
function distinctDishes(best: Candidate[], sort: SearchInput["sort"]): Shown[] {
  const picks = new Map<string, Shown>();
  for (const { dish } of best) {
    const family = dishFamily(dish.name);
    const shown = picks.get(family);
    if (!shown || (!sort && dish.price < shown.price)) picks.set(family, dish);
  }
  return [...picks.values()].slice(0, DISHES_PER_RESTAURANT);
}

/** For each limit that alone is in the way: the dish that misses it by the least. */
function closest(missed: Map<Limit, Candidate[]>, limits: SearchLimits): SearchView["nearest"] {
  return LIMITS.flatMap((limit) => {
    const candidates = missed.get(limit) ?? [];
    const [best] = candidates.toSorted(
      (a, b) => excess(a.dish, limit, limits) - excess(b.dish, limit, limits) || b.score - a.score,
    );
    if (!best) return [];
    const { dish, restaurant } = best;
    const asked = limits[limit] ?? 0;
    const by = excess(dish, limit, limits);
    const needed = limit === "min_spice" ? asked - by : asked + by;
    const { id: restaurant_id, name } = restaurant;
    return [{ limit, asked, needed, dish, restaurant: { restaurant_id, name } }];
  });
}

/**
 * Diet, allergen, price, time and spice limits are never relaxed. When nothing fits, the result says
 * which words nobody has, names the closest dish, and lists others that respect every limit.
 */
export async function searchRestaurants(
  { db, catalog }: Context,
  reader: Reader,
  input: SearchInput,
): Promise<SearchView> {
  const [customer, { restaurants, dishesByRestaurant, dishWords, menuWords }] = await Promise.all([
    catalogCustomer(db, reader),
    catalog.get(),
  ]);
  const { query, limits } = parseSearchQuery(input.query ?? "", input);
  const restrictions = restrictionsFor(customer, limits);
  const cuisine = searchTerms(input.cuisine ?? "", menuWords).food;
  const { branch, rest } = namedBranch(query, restaurants.values());
  const terms = searchTerms(rest, menuWords);
  const wordCount = terms.food.length;

  const exact: Candidate[] = [];
  const others: Candidate[] = [];
  const missed = new Map<Limit, Candidate[]>();
  const closedMatches: string[] = [];
  const offered = new Set<string>();
  /** Why a dish that matches is left out: "Prawn Curry contains shellfish." */
  const reasons = new Set<string>();
  let branchFound = false;
  let hidden = 0;

  for (const restaurant of restaurants.values()) {
    if (!isInReach(restaurant, customer)) continue;
    const matchesBranch = !branch || restaurant.name.toLowerCase() === branch.toLowerCase();
    if (matchesBranch) branchFound = true;
    const isRatedWell = (one: { rating: number }) => one.rating >= (input.min_rating ?? 0);
    const cuisineWords = new Set(wordsOf(restaurant.cuisine));
    const matchesPlace = matchesBranch && cuisine.every((word) => cuisineWords.has(word));
    const wordsFor = matcher(terms, restaurant, dishWords);
    for (const word of cuisineWords) offered.add(word);
    let isClosedMatch = false;
    for (const item of dishesByRestaurant.get(restaurant.id) ?? []) {
      const words = wordsFor(item);
      for (const word of words) offered.add(word);
      if (!isRatedWell(restaurant) || !isRatedWell(item)) continue;
      const isExact = matchesPlace && words.length === wordCount;
      if (!restaurant.is_open) {
        isClosedMatch ||= isExact && (!!branch || cuisine.length + wordCount > 0);
        continue;
      }
      const dish = presentDish(item, restaurant, customer.location);
      const [limit, ...more] = LIMITS.filter((name) => excess(dish, name, limits) > 0);
      if (more.length > 0 || (limit && !isExact)) continue;
      const problem = restrictionProblem({ ...item, name: dishFamily(item.name) }, restrictions);
      if (problem) {
        if (isExact && !limit) {
          hidden += 1;
          reasons.add(problem.message);
        }
        continue;
      }
      const score = item.rating + restaurant.rating - dish.eta_minutes / 30;
      const candidate = { dish, restaurant, matchedWords: words.length, score };
      if (limit) missed.set(limit, [...(missed.get(limit) ?? []), candidate]);
      else (isExact ? exact : others).push(candidate);
    }
    if (isClosedMatch) closedMatches.push(restaurant.name);
  }

  const match = exact.length > 0 ? "exact" : others.length > 0 ? "alternatives" : "none";
  const best = ranked(match === "exact" ? exact : others, input.sort ?? limits.sort);
  const nearest = match === "exact" ? [] : closest(missed, limits);
  const missing = [...new Set([...cuisine, ...terms.food])].filter((word) => !offered.has(word));
  // In a group order only one restaurant counts, so nothing is known about the others.
  const isElsewhere = !customer.group && missing.every((word) => menuWords.has(word));
  const { known, unverified } = restrictions.allergens;
  // "Idli and masala dosa": both are there, but no dish is both.
  const isSeveralDishes =
    wordCount > 1 && missing.length + closedMatches.length + hidden + nearest.length === 0;
  return {
    restaurants: [...Map.groupBy(best, (candidate) => candidate.restaurant)]
      .slice(0, input.limit)
      .map(([restaurant, group]) => ({
        ...presentRestaurant(restaurant),
        dishes: distinctDishes(group, input.sort ?? limits.sort),
      })),
    match,
    applied: {
      words: [...(branch ? [branch] : []), ...cuisine, ...terms.food],
      city: customer.city,
      diet: restrictions.diet,
      avoided: [...known, ...unverified],
      max_price: limits.max_price,
      max_eta_minutes: limits.max_eta_minutes,
      min_spice: limits.min_spice,
      max_spice: limits.max_spice,
    },
    nearest,
    hidden_by_restrictions: hidden,
    closed_matches: closedMatches,
    notes: [
      ...(branch && !branchFound ? [noSuchRestaurant(branch)] : []),
      ...(closedMatches.length > 0
        ? [closedNow(closedMatches.slice(0, MOST_CLOSED), match === "exact")]
        : []),
      ...(missing.length > 0 ? [noSuchWord(missing, isElsewhere)] : []),
      ...(match === "exact"
        ? []
        : isSeveralDishes
          ? ["No single dish matches all these words.", SEARCH_ONE_DISH]
          : missing.length > 0
            ? []
            : [
                "Nothing available matches the whole request.",
                ...(wordCount > 0 ? [...reasons].slice(0, MOST_REASONS) : []),
              ]),
      ...nearest.map(nearestSentence),
      ...verificationNotes(restrictions),
    ],
  };
}

/** Says that a dish exists, when only closed restaurants have it. */
function closedNow(names: string[], isOnOpenMenus: boolean): string {
  if (isOnOpenMenus) return `Closed right now: ${names.join(", ")}.`;
  const [has, are] = names.length > 1 ? ["have", "are"] : ["has", "is"];
  return `${names.join(", ")} ${has} it, but ${are} closed right now.`;
}

function isInReach(
  restaurant: Restaurant,
  customer: Awaited<ReturnType<typeof catalogCustomer>>,
): boolean {
  const { city, location, group } = customer;
  // Friends in a group order share one restaurant.
  if (group && group.restaurantId !== restaurant.id) return false;
  return restaurant.city === city && isDeliverable(restaurant, location);
}
