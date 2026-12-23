import { noInput, pastOrdersView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const getPastOrders = defineTool({
  name: "get_past_orders",
  title: "Past orders",
  effect: "read",
  description:
    "The user's most recent orders, newest first. Useful for requests such as 'my usual'.",
  input: noInput,
  output: pastOrdersView,
  run: (commerce, userId) => commerce.listOrders(userId),
});
