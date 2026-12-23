import type { CartView } from "@twiggy/core";

export function sameCart(snapshot: CartView, cart: CartView | null) {
  return (
    cart !== null &&
    snapshot.restaurant?.restaurant_id === cart.restaurant?.restaurant_id &&
    snapshot.total === cart.total &&
    snapshot.address === cart.address &&
    snapshot.eta_minutes === cart.eta_minutes &&
    snapshot.budget === cart.budget &&
    snapshot.items.length === cart.items.length &&
    snapshot.items.every((item, index) => {
      const current = cart.items[index];
      return (
        item.dish_id === current?.dish_id &&
        item.quantity === current.quantity &&
        item.price === current.price &&
        item.line_total === current.line_total
      );
    })
  );
}
