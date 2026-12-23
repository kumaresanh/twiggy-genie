import {
  type Coordinates,
  type Dish,
  DomainError,
  isDeliverable,
  type Restaurant,
  type Restrictions,
  restrictionProblem,
  type WantedLimits,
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

/** A price limit that holds for the cart as it is after a change, and at the preview. */
export function assertTotal(total: number, limit: number | undefined): void {
  if (limit !== undefined && total > limit) {
    throw new DomainError(
      "OVER_PRICE_LIMIT",
      `That makes the total ₹${total}, above the limit of ₹${limit}.`,
    );
  }
}

/** Reads today's price, time and spice, so an old search result cannot get around a wish. */
export function assertWanted(
  dish: Dish,
  cart: { total: number; etaMinutes: number | null },
  { max_total, max_eta_minutes, min_spice = 0, max_spice = 5 }: WantedLimits,
): void {
  const { name, spice_level } = dish;
  if (spice_level < min_spice || spice_level > max_spice) {
    const wish = spice_level > max_spice ? "milder than that" : "spicier than that";
    throw new DomainError(
      "OUTSIDE_SPICE_LIMIT",
      `${name} is ${spice_level} out of 5 for spice. The request was for something ${wish}.`,
    );
  }
  if (max_eta_minutes !== undefined && (cart.etaMinutes ?? 0) > max_eta_minutes) {
    throw new DomainError(
      "OVER_TIME_LIMIT",
      `With ${name} the order takes about ${cart.etaMinutes} minutes, longer than ${max_eta_minutes}.`,
    );
  }
  assertTotal(cart.total, max_total);
}
