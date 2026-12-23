import { DomainError, restrictionProblem } from "@twiggy/core";
import type { Context } from "../context.ts";
import { restaurantProblem } from "../ordering/rules.ts";
import {
  catalogCustomer,
  type Reader,
  restrictionsFor,
  verificationNotes,
} from "../profiles/customer.ts";
import { presentDish, presentRestaurant } from "./present.ts";

/** The whole menu, with the reason beside each dish this user cannot order. */
export async function getMenu({ db, catalog }: Context, reader: Reader, restaurantId: string) {
  const [customer, { restaurants, dishesByRestaurant }] = await Promise.all([
    catalogCustomer(db, reader),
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
        prep_minutes: dish.prep_minutes,
        orderable: !problem,
        blocked_reason: problem?.message ?? null,
      };
    }),
    notes: verificationNotes(restrictions),
  };
}
