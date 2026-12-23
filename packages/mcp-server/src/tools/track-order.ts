import { orderInput, orderView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const trackOrder = defineTool({
  name: "track_order",
  title: "Track order",
  effect: "read",
  description: "Current status and timeline of one of the user's orders.",
  input: orderInput,
  output: orderView,
  run: (commerce, userId, { order_id }) => commerce.trackOrder(userId, order_id),
});
