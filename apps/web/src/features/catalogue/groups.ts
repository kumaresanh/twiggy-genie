import type { MenuView, OrderView } from "@twiggy/core";
import { baseName } from "../../components/ui/food.ts";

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
