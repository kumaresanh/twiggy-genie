import { cartView, updateCartItemInput } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const updateCartItem = defineTool({
  name: "update_cart_item",
  title: "Change quantity",
  effect: "write",
  description: "Set the quantity of a dish that is already in the cart, or remove it with 0.",
  input: updateCartItemInput,
  output: cartView,
  run: (commerce, userId, input) => commerce.updateCartItem(userId, input),
});
