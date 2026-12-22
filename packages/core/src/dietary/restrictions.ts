import type { Dish } from "../catalog/schema.ts";
import { DomainError } from "../errors.ts";
import { type AllergenProfile, allergensIn } from "./allergens.ts";
import { type Diet, fitsDiet } from "./diet.ts";

export interface Restrictions {
  diet: Diet;
  allergens: AllergenProfile;
}

type RestrictedDish = Pick<Dish, "name" | "allergens" | "veg_type" | "jain_friendly">;

/** Why this user must not get this dish, or null when it is fine. Allergens come first. */
export function restrictionProblem(
  dish: RestrictedDish,
  { diet, allergens }: Restrictions,
): DomainError | null {
  const present = allergensIn(dish);
  const name = dish.name.toLowerCase();
  const matches = [
    ...allergens.known.filter((allergen) => present.has(allergen)),
    ...allergens.unverified.filter((word) => name.includes(word)),
  ];
  if (matches.length > 0) {
    const list = matches.join(", ").replaceAll("_", " ");
    return new DomainError("ALLERGEN_BLOCKED", `${dish.name} contains ${list}.`);
  }
  if (!fitsDiet(dish, diet)) {
    return new DomainError("DIET_BLOCKED", `${dish.name} does not fit a ${diet} diet.`);
  }
  return null;
}
