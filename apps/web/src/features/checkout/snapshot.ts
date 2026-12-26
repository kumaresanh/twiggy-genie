import type { CartView } from "@twiggy/core";

const seen = ({ restaurant, items, friends, total, address, eta_minutes, budget }: CartView) =>
  JSON.stringify([restaurant, items, friends, total, address, eta_minutes, budget]);

/** A yes counts only for the cart that is on the screen, with the dishes of friends in it. */
export const sameCart = (snapshot: CartView, cart: CartView | null) =>
  cart !== null && seen(snapshot) === seen(cart);
