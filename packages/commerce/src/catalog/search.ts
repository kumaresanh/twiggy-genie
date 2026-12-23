import {
  type Dish,
  dishFamily,
  isDeliverable,
  parseSearchQuery,
  type Restaurant,
  restrictionProblem,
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
import { namedBranch, searchTerms, wordsOf } from "./query.ts";

const DISHES_PER_RESTAURANT = 3;

interface Candidate {
  dish: ReturnType<typeof presentDish>;
  restaurant: Restaurant;
  matchedWords: number;
  score: number;
}

function matchesNumbers(dish: ReturnType<typeof presentDish>, input: SearchLimits): boolean {
  return (
    dish.price <= (input.max_price ?? Number.POSITIVE_INFINITY) &&
    dish.eta_minutes <= (input.max_eta_minutes ?? Number.POSITIVE_INFINITY) &&
    dish.spice_level >= (input.min_spice ?? 0) &&
    dish.spice_level <= (input.max_spice ?? 5)
  );
}

/**
 * Counts how many of the words fit a dish. A food word must be in the dish name: "chicken biryani"
 * is not Butter Chicken from a place called Biryani Hub. Naming the place itself selects its menu.
 */
function matcher(
  { literal, food }: ReturnType<typeof searchTerms>,
  restaurant: Restaurant,
  dishWords: Set<string>,
) {
  const name = new Set(wordsOf(restaurant.name));
  if (food.length > 1 && literal.every((word) => name.has(word))) return () => food.length;
  const place = name.intersection(new Set(literal)).union(new Set(wordsOf(restaurant.cuisine)));
  return (dish: Dish) => {
    const own = new Set(wordsOf(dish.name));
    return food.filter((word) => own.has(word) || (!dishWords.has(word) && place.has(word))).length;
  };
}

function distinctDishes(ranked: Candidate[]) {
  const picks = new Map<string, Candidate["dish"]>();
  for (const { dish } of ranked) {
    const family = dishFamily(dish.name);
    if (!picks.has(family)) picks.set(family, dish);
    if (picks.size === DISHES_PER_RESTAURANT) break;
  }
  return [...picks.values()];
}

function groupByRestaurant(candidates: Candidate[], limit: number): SearchView["restaurants"] {
  const best = candidates.toSorted(
    (a, b) =>
      b.matchedWords - a.matchedWords ||
      b.score - a.score ||
      a.dish.dish_id.localeCompare(b.dish.dish_id),
  );
  return [...Map.groupBy(best, (candidate) => candidate.restaurant)]
    .slice(0, limit)
    .map(([restaurant, group]) => ({
      ...presentRestaurant(restaurant),
      dishes: distinctDishes(group),
    }));
}

/**
 * Diet, allergen, price, time and spice limits are never relaxed. When nothing matches the words
 * or cuisine, the result says so and lists other dishes that still respect every limit.
 */
export async function searchRestaurants(
  { db, catalog }: Context,
  reader: Reader,
  input: SearchInput,
): Promise<SearchView> {
  const [customer, { restaurants, dishesByRestaurant, dishWords }] = await Promise.all([
    catalogCustomer(db, reader),
    catalog.get(),
  ]);
  const { query, limits } = parseSearchQuery(input.query ?? "", input);
  const restrictions = restrictionsFor(customer, limits);
  const cuisine = searchTerms(input.cuisine ?? "").food;
  const { branch, rest } = namedBranch(query, restaurants.values());
  const terms = searchTerms(rest);
  const wordCount = terms.food.length;
  let branchFound = false;

  const exact: Candidate[] = [];
  const others: Candidate[] = [];
  const closedMatches: string[] = [];
  let hidden = 0;

  for (const restaurant of restaurants.values()) {
    if (!isInReach(restaurant, customer)) continue;
    const matchesBranch = !branch || restaurant.name.toLowerCase() === branch.toLowerCase();
    if (matchesBranch) branchFound = true;
    if (restaurant.rating < (input.min_rating ?? 0)) continue;
    const menu = dishesByRestaurant.get(restaurant.id) ?? [];
    const cuisineWords = new Set(wordsOf(restaurant.cuisine));
    const matchesCuisine = cuisine.every((word) => cuisineWords.has(word));
    const countMatches = matcher(terms, restaurant, dishWords);
    if (!restaurant.is_open) {
      if (
        matchesBranch &&
        matchesCuisine &&
        (branch || cuisine.length + wordCount > 0) &&
        menu.some((dish) => countMatches(dish) === wordCount)
      ) {
        closedMatches.push(restaurant.name);
      }
      continue;
    }
    for (const item of menu) {
      const dish = presentDish(item, restaurant, customer.location);
      if (!matchesNumbers(dish, limits)) continue;
      const matchedWords = countMatches(item);
      const isExact = matchesBranch && matchesCuisine && matchedWords === wordCount;
      if (restrictionProblem(item, restrictions)) {
        if (isExact) hidden += 1;
        continue;
      }
      const score = item.rating + restaurant.rating - dish.eta_minutes / 30;
      (isExact ? exact : others).push({ dish, restaurant, matchedWords, score });
    }
  }

  const found = exact.length > 0 ? exact : others;
  const match = exact.length > 0 ? "exact" : others.length > 0 ? "alternatives" : "none";
  return {
    restaurants: groupByRestaurant(found, input.limit),
    match,
    hidden_by_restrictions: hidden,
    closed_matches: closedMatches,
    notes: [
      ...(branch && !branchFound ? [`No restaurant called ${branch} delivers here.`] : []),
      ...(closedMatches.length > 0
        ? [`Closed right now: ${closedMatches.slice(0, 5).join(", ")}.`]
        : []),
      ...(match === "alternatives"
        ? ["Nothing available matches these words. Say so before offering the dishes listed here."]
        : []),
      ...verificationNotes(restrictions),
    ],
  };
}

function isInReach(
  restaurant: Restaurant,
  customer: Awaited<ReturnType<typeof catalogCustomer>>,
): boolean {
  return restaurant.city === customer.city && isDeliverable(restaurant, customer.location);
}
