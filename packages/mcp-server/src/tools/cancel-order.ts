import { orderInput, orderView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const cancelOrder = defineTool({
  name: "cancel_order",
  title: "Cancel order",
  effect: "commit",
  description: "Cancel an order. This works only until the restaurant starts preparing it.",
  input: orderInput,
  output: orderView,
  run: (commerce, userId, { order_id }) => commerce.cancelOrder(userId, order_id),
});
