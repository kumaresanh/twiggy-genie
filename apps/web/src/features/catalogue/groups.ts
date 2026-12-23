import type { MenuView } from "@twiggy/core";
import { baseName } from "../../components/ui/food.ts";
export function groupMenu<T extends MenuView["dishes"][number]>(dishes: T[], filter: string) {
  const matches = dishes.filter((d) => d.name.toLowerCase().includes(filter.trim().toLowerCase()));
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
