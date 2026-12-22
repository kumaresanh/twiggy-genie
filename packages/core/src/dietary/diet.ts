import type { Dish } from "../catalog/schema.ts";

/** Ordered from strictest to loosest. Each diet allows everything the one before it allows. */
export const DIETS = ["jain", "veg", "eggetarian", "nonveg"] as const;

export type Diet = (typeof DIETS)[number];

const ALIASES = new Map<string, Diet>([
  ["vegetarian", "veg"],
  ["pureveg", "veg"],
  ["vegetarianwithegg", "eggetarian"],
  ["egg", "eggetarian"],
  ["nonvegetarian", "nonveg"],
]);

export function parseDiet(input: string): Diet | null {
  const key = input.toLowerCase().replace(/[^a-z]/g, "");
  return DIETS.find((diet) => diet === key) ?? ALIASES.get(key) ?? null;
}

export function fitsDiet(dish: Pick<Dish, "veg_type" | "jain_friendly">, diet: Diet): boolean {
  switch (diet) {
    case "jain":
      return dish.veg_type === "veg" && dish.jain_friendly;
    case "veg":
      return dish.veg_type === "veg";
    case "eggetarian":
      return dish.veg_type !== "nonveg";
    case "nonveg":
      return true;
  }
}

/** A message may tighten the saved diet but never loosen it. */
export function stricterDiet(a: Diet, b: Diet): Diet {
  return DIETS.indexOf(a) <= DIETS.indexOf(b) ? a : b;
}
