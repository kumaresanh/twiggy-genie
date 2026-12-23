import {
  type Dish,
  isDeliverable,
  type Restaurant,
  restrictionProblem,
  type SearchInput,
  type SearchView,
  stricterDiet,
} from "@twiggy/core";
import type { Context } from "../context.ts";
import {
  type Customer,
  loadCustomer,
  restrictionsFor,
  verificationNotes,
} from "../profiles/customer.ts";
import { presentDish, presentRestaurant } from "./present.ts";
import { searchTerms, wordsOf } from "./query.ts";

const DISHES_PER_RESTAURANT = 3;

interface Candidate {
  dish: ReturnType<typeof presentDish>;
  restaurant: Restaurant;
  matchedWords: number;
  score: number;
}

function matchesNumbers(dish: ReturnType<typeof presentDish>, input: SearchInput): boolean {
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
function matcher(words: string[], restaurant: Restaurant, dishWords: Set<string>) {
  const name = new Set(wordsOf(restaurant.name));
  const place = name.union(new Set(wordsOf(restaurant.cuisine)));
  if (words.length > 1 && words.every((word) => name.has(word))) return () => words.length;
  return (dish: Dish) => {
    const own = new Set(wordsOf(dish.name));
    return words.filter((word) => own.has(word) || (!dishWords.has(word) && place.has(word)))
      .length;
  };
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
      dishes: group.slice(0, DISHES_PER_RESTAURANT).map((candidate) => candidate.dish),
    }));
}

/**
 * Diet, allergen, price, time and spice limits are never relaxed. When nothing matches the words
 * or cuisine, the result says so and lists other dishes that still respect every limit.
 */
export async function searchRestaurants(
  { db, catalog }: Context,
  userId: string,
  input: SearchInput,
): Promise<SearchView> {
  const [customer, { restaurants, dishesByRestaurant, dishWords }] = await Promise.all([
    loadCustomer(db, userId),
    catalog.get(),
  ]);
  const restrictions = restrictionsFor(customer, {
    ...input,
    ...(input.veg && { diet: stricterDiet(input.diet ?? "veg", "veg") }),
  });
  const cuisineWords = input.cuisine ? wordsOf(input.cuisine) : [];
  const words = [...new Set([...searchTerms(input.query ?? ""), ...cuisineWords])];

  const exact: Candidate[] = [];
  const others: Candidate[] = [];
  const closedMatches: string[] = [];
  let hidden = 0;

  for (const restaurant of restaurants.values()) {
    if (!isInReach(restaurant, customer) || restaurant.rating < (input.min_rating ?? 0)) continue;
    const menu = dishesByRestaurant.get(restaurant.id) ?? [];
    const countMatches = matcher(words, restaurant, dishWords);
    if (!restaurant.is_open) {
      const wanted = menu.some((dish) => countMatches(dish) === words.length);
      if (words.length > 0 && wanted) closedMatches.push(restaurant.name);
      continue;
    }
    for (const item of menu) {
      const dish = presentDish(item, restaurant, customer.location);
      if (!matchesNumbers(dish, input)) continue;
      const matchedWords = countMatches(item);
      const isExact = matchedWords === words.length;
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
      ...(match === "alternatives"
        ? ["Nothing available matches these words. Say so before offering the dishes listed here."]
        : []),
      ...verificationNotes(restrictions),
    ],
  };
}

function isInReach(restaurant: Restaurant, customer: Customer): boolean {
  return restaurant.city === customer.city && isDeliverable(restaurant, customer.location);
}
