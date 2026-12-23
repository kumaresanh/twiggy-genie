import { placeOrderInput, placeOrderView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const placeOrder = defineTool({
  name: "place_order",
  title: "Place order",
  effect: "commit",
  description:
    "Place the previewed order. Call it only after the user has said yes to the preview. If the outcome is needs_second_yes, nothing was ordered: ask the user again first.",
  input: placeOrderInput,
  output: placeOrderView,
  run: (commerce, userId, { confirmation_id }) => commerce.placeOrder(userId, confirmation_id),
});
