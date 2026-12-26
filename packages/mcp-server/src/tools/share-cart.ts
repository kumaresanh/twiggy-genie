import { noInput, shareView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const shareCart = defineTool({
  name: "share_cart",
  title: "Order with friends",
  effect: "write",
  description:
    "Turns the cart into a group order and returns a link. Friends open it and add their own dishes, checked against their own diet and allergies.",
  input: noInput,
  output: shareView,
  run: (commerce, userId) => commerce.shareCart(userId),
});
