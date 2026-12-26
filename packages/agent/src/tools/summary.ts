import type { CartView, MenuView, OrderView, PreviewView, SearchView } from "@twiggy/core";
import type { KnownDish } from "../memory/state.ts";

/**
 * What the model reads instead of the full JSON: about a tenth of the size, and without the
 * restaurants' own descriptions. The browser still gets the full result.
 */

const spice = (level: number | null) => (level === null ? "" : `, spice ${level}/5`);
const rated = (rating: number | undefined) => (rating === undefined ? "" : `, rated ${rating}`);
const minutes = (eta: number | null) => (eta === null ? "" : `, ${eta} min`);

export function dishLine(dish: KnownDish, detail = ""): string {
  const { dish_id, name, price, spice_level, eta_minutes, rating } = dish;
  return `${dish_id} ${name}: ₹${price}${minutes(eta_minutes)}${spice(spice_level)}${rated(rating)}${detail}`;
}

export function searchSummary(view: SearchView): string {
  const { restaurants, match, hidden_by_restrictions: hidden, closed_matches, notes } = view;
  const lines = restaurants.flatMap(({ restaurant_id, name, cuisine, rating, dishes }) => [
    `${restaurant_id} ${name} (${cuisine}, rated ${rating})`,
    ...dishes.map((dish) => `- ${dishLine({ ...dish, restaurant: name }, `, ${dish.veg_type}`)}`),
  ]);
  return [
    `match: ${match}`,
    ...lines,
    ...(hidden > 0 ? [`${hidden} matching dishes left out: diet or allergy`] : []),
    ...(closed_matches.length > 0 ? [`closed now: ${closed_matches.join(", ")}`] : []),
    ...notes,
  ].join("\n");
}

/** Best rated first, because a model that reads 25 dishes can miss the best one. */
export function menuSummary({ restaurant, dishes, notes }: MenuView): string {
  const line = (dish: MenuView["dishes"][number]) =>
    dish.orderable
      ? `- ${dishLine({ ...dish, restaurant: restaurant.name }, `, ${dish.veg_type}`)}`
      : `- not possible: ${dish.name}. ${dish.blocked_reason}`;
  return [
    `${restaurant.restaurant_id} ${restaurant.name} (${restaurant.cuisine}), best rated first`,
    ...dishes.toSorted((a, b) => b.rating - a.rating).map(line),
    ...notes,
  ].join("\n");
}

export function itemsLine(items: CartView["items"]): string {
  return items
    .map(
      ({ dish_id, name, quantity, line_total }) =>
        `${quantity} × ${dish_id} ${name} = ₹${line_total}`,
    )
    .join("; ");
}

export function cartSummary(cart: CartView): string {
  const { restaurant, items, friends, total, eta_minutes, notes } = cart;
  if (!restaurant || items.length === 0) return "empty";
  const theirs = friends.map((one) => `; their friend ${one.name}: ${itemsLine(one.items)}`);
  const lines = `from ${restaurant.restaurant_id} ${restaurant.name}: ${itemsLine(items)}${theirs.join("")}`;
  return [`${lines}. Total ₹${total}${minutes(eta_minutes)}`, ...notes].join("\n");
}

export function previewSummary(preview: PreviewView): string {
  return `The user now sees this preview and a yes button. ${cartSummary(preview)}`;
}

export function orderSummary(order: OrderView): string {
  const { order_id, status, restaurant, items, total } = order;
  return `${order_id} is ${status}: ${itemsLine(items)} from ${restaurant.name}, ₹${total}`;
}
