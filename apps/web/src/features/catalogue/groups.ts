import {
  dishesFor,
  type MenuView,
  type Moment,
  missingWords,
  nearestSentence,
  type OrderView,
  type SearchView,
} from "@twiggy/core";
import { baseName } from "../../components/ui/food.ts";

/** The first idea for this moment that an open kitchen in the city cooks. */
export function ideaFor(moment: Moment, places: { is_open: boolean; names: string[] }[]) {
  const cooked = new Set(places.filter((one) => one.is_open).flatMap((one) => one.names));
  const dishes = new Set([...cooked].map(baseName));
  return dishesFor(moment).find((dish) => dishes.has(dish));
}

/** Why nothing can be ordered here, for example because it is closed. Not about single dishes. */
export function placeProblem(dishes: Pick<MenuView["dishes"][number], "blocked_reason">[]) {
  const reason = dishes[0]?.blocked_reason ?? null;
  return dishes.every((dish) => dish.blocked_reason === reason) ? reason : null;
}

/** Open places, those with this cuisine first, and the best rated first among equals. */
export function sameFoodFirst<T extends { is_open: boolean; cuisine: string; rating: number }>(
  places: T[],
  cuisine: string,
) {
  return places
    .filter((place) => place.is_open)
    .sort(
      (a, b) =>
        Number(b.cuisine === cuisine) - Number(a.cuisine === cuisine) || b.rating - a.rating,
    );
}

/** Tells a customer why a search found nothing: closed, not for them, over a limit, or not here. */
export function whyEmpty(result: SearchView): string {
  const { applied, closed_matches: closed, hidden_by_restrictions: hidden, nearest } = result;
  const reasons = [
    ...(closed.length > 0 ? [`Closed right now: ${closed.slice(0, 3).join(", ")}.`] : []),
    ...(hidden === 1 ? ["1 dish matches, but it doesn’t fit your diet or allergies."] : []),
    ...(hidden > 1 ? [`${hidden} dishes match, but they don’t fit your diet or allergies.`] : []),
    ...nearest.map(nearestSentence),
  ];
  if (reasons.length > 0) return reasons.join(" ");
  const words = applied.words.join(" ");
  if (!words) return "Nothing here fits this search yet.";
  return applied.words.length > 1 && !missingWords(result)
    ? `No single dish matches “${words}”.`
    : `We can’t find “${words}” here yet.`;
}

export function groupMenu<T extends MenuView["dishes"][number]>(dishes: T[], filter: string) {
  const matches = dishes.filter((dish) =>
    dish.name.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const groups = new Map<string, T[]>();
  const blocked: T[] = [];
  for (const dish of matches) {
    if (!dish.orderable) {
      blocked.push(dish);
      continue;
    }
    const base = baseName(dish.name);
    const group = groups.get(base) ?? [];
    group.push(dish);
    groups.set(base, group);
  }
  for (const group of groups.values()) group.sort((a, b) => a.price - b.price);
  return { groups, blocked };
}

export function distinctMeals<T extends Pick<OrderView, "restaurant" | "items">>(orders: T[]) {
  const seen = new Set<string>();
  return orders.filter(({ restaurant, items }) => {
    const dishes = items.map(({ dish_id, quantity }) => [dish_id, quantity]).sort();
    const key = JSON.stringify([restaurant.restaurant_id, dishes]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
