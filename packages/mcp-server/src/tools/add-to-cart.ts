import { addToCartInput, cartView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const addToCart = defineTool({
  name: "add_to_cart",
  title: "Add to cart",
  effect: "write",
  description:
    "Add a dish to the user's cart. If the dish is already there, the quantity is added to it. Dishes with the user's allergens or outside their diet are refused. Pass the limits the user stated, such as max_total or max_spice, and a dish that does not fit is refused too.",
  input: addToCartInput,
  output: cartView,
  run: (commerce, userId, input) => commerce.addToCart(userId, input),
});
