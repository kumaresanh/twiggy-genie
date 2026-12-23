import { placeOrderInput, placeOrderView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const placeOrder = defineTool({
  name: "place_order",
  title: "Place order",
  effect: "commit",
  description:
    "Call only after a yes to the preview. For needs_second_yes, explain why and ask again. If the reply is lost, retry the same id. CONFIRMATION_USED with an order_id means that order was already placed.",
  input: placeOrderInput,
  output: placeOrderView,
  run: (commerce, userId, { confirmation_id }) => commerce.placeOrder(userId, confirmation_id),
});
