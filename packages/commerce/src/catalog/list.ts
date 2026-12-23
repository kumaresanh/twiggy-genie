import { type Dish, restrictionProblem, travelMinutes } from "@twiggy/core";
import type { Context } from "../context.ts";
import { catalogCustomer, type Reader, restrictionsFor } from "../profiles/customer.ts";
import { presentRestaurant } from "./present.ts";

function stats(menu: Dish[], fit: Dish[], travel: number) {
  const choices = fit.length ? fit : menu;
  const prep = choices.map((d) => d.prep_minutes);
  return {
    fit: fit.length,
    from: Math.min(...choices.map((d) => d.price)),
    fast: travel + Math.min(...prep),
    slow: travel + Math.max(...prep),
    names: [...new Set([...fit, ...menu].map((d) => d.name))],
  };
}

/** Fit describes food restrictions even when the kitchen is closed. */
export async function listRestaurants({ db, catalog }: Context, reader: Reader) {
  const [person, data] = await Promise.all([catalogCustomer(db, reader), catalog.get()]);
  const limits = restrictionsFor(person);
  return [...data.restaurants.values()]
    .filter((r) => r.city === person.city)
    .map((r) => {
      const menu = data.dishesByRestaurant.get(r.id) ?? [];
      const fit = menu.filter((d) => !restrictionProblem(d, limits));
      const travel = travelMinutes(r, person.location);
      const veg = fit.filter((d) => d.veg_type === "veg");
      return {
        ...presentRestaurant(r),
        descriptionFiltered: r.descriptionFiltered,
        total: menu.length,
        ...stats(menu, fit, travel),
        veg: veg.length ? stats(menu, veg, travel) : null,
      };
    });
}
