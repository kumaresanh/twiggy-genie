import { cartView, noInput } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const viewCart = defineTool({
  name: "view_cart",
  title: "View cart",
  effect: "read",
  description: "Items, total, delivery time and address of the user's cart.",
  input: noInput,
  output: cartView,
  run: (commerce, userId) => commerce.viewCart(userId),
});
