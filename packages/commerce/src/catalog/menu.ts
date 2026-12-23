import { DomainError, type MenuView, restrictionProblem } from "@twiggy/core";
import type { Context } from "../context.ts";
import { restaurantProblem } from "../ordering/rules.ts";
import { loadCustomer, restrictionsFor, verificationNotes } from "../profiles/customer.ts";
import { presentDish, presentRestaurant } from "./present.ts";

/** The whole menu, with the reason beside each dish this user cannot order. */
export async function getMenu(
  { db, catalog }: Context,
  userId: string,
  restaurantId: string,
): Promise<MenuView> {
  const [customer, { restaurants, dishesByRestaurant }] = await Promise.all([
    loadCustomer(db, userId),
    catalog.get(),
  ]);
  const restaurant = restaurants.get(restaurantId);
  if (!restaurant) {
    throw new DomainError("RESTAURANT_NOT_FOUND", `There is no restaurant ${restaurantId}.`);
  }
  const restrictions = restrictionsFor(customer);
  const placeProblem = restaurantProblem(restaurant, customer.location);
  return {
    restaurant: presentRestaurant(restaurant),
    dishes: (dishesByRestaurant.get(restaurantId) ?? []).map((dish) => {
      const problem = placeProblem ?? restrictionProblem(dish, restrictions);
      return {
        ...presentDish(dish, restaurant, customer.location),
        jain_friendly: dish.jain_friendly,
        orderable: !problem,
        blocked_reason: problem?.message ?? null,
      };
    }),
    notes: verificationNotes(restrictions),
  };
}
