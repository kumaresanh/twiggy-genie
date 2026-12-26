import {
  type Dish,
  DomainError,
  isDeliverable,
  type Restaurant,
  type Restrictions,
  restrictionProblem,
  type WantedLimits,
} from "@twiggy/core";
import type { Customer } from "../profiles/customer.ts";

type Destination = Pick<Customer, "location" | "group">;

export function restaurantProblem(
  restaurant: Pick<Restaurant, "id" | "name" | "is_open" | "lat" | "lng">,
  { location, group }: Destination,
): DomainError | null {
  if (group && group.restaurantId !== restaurant.id) {
    return new DomainError(
      "GROUP_ORDER",
      `You are in ${group.host}’s group order, so your dishes come from the restaurant ${group.host} chose. Leave the group to order from ${restaurant.name}.`,
    );
  }
  if (!restaurant.is_open) {
    return new DomainError("RESTAURANT_CLOSED", `${restaurant.name} is closed right now.`);
  }
  if (!isDeliverable(restaurant, location)) {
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
  destination: Destination,
  restrictions: Restrictions,
): void {
  const problem =
    restaurantProblem(restaurant, destination) ?? restrictionProblem(dish, restrictions);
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
