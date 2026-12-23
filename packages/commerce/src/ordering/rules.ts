import {
  type Coordinates,
  type Dish,
  DomainError,
  isDeliverable,
  type Restaurant,
  type Restrictions,
  restrictionProblem,
} from "@twiggy/core";

export function restaurantProblem(
  restaurant: Pick<Restaurant, "name" | "is_open" | "lat" | "lng">,
  address: Coordinates,
): DomainError | null {
  if (!restaurant.is_open) {
    return new DomainError("RESTAURANT_CLOSED", `${restaurant.name} is closed right now.`);
  }
  if (!isDeliverable(restaurant, address)) {
    return new DomainError(
      "OUT_OF_DELIVERY_AREA",
      `${restaurant.name} is too far away to deliver.`,
    );
  }
  return null;
}

/** The one check every cart write, preview and order goes through. */
export function assertOrderable(
  dish: Dish,
  restaurant: Restaurant,
  address: Coordinates,
  restrictions: Restrictions,
): void {
  const problem = restaurantProblem(restaurant, address) ?? restrictionProblem(dish, restrictions);
  if (problem) throw problem;
}
