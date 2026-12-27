import type { Commerce } from "@twiggy/commerce";
import { CITIES, type SearchView } from "@twiggy/core";

/** The other cities where this search finds something, with the same diet and allergies. */
export async function citiesWith(
  commerce: Commerce,
  userId: string | undefined,
  query: string,
  { match, applied }: SearchView,
) {
  if (match === "exact" || !query) return [];
  // A friend in a group order can only choose from the restaurant of the group.
  if (userId && (await commerce.viewCart(userId)).group?.role === "friend") return [];
  const { diet, avoided: exclude_allergens } = applied;
  const others = CITIES.filter((city) => city !== applied.city);
  const found = await Promise.all(
    others.map((guest) =>
      commerce.searchRestaurants({ guest }, { query, limit: 1, diet, exclude_allergens }),
    ),
  );
  return others.filter((_, index) => found[index]?.match === "exact");
}
