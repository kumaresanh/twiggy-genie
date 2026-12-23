import { previewInput, previewView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const previewOrder = defineTool({
  name: "preview_order",
  title: "Preview order",
  effect: "write",
  description:
    "Check the cart and get a confirmation id that is valid for 5 minutes. Show the items, total and address to the user and wait for a yes. Any cart change makes the id useless.",
  input: previewInput,
  output: previewView,
  run: (commerce, userId, input) => commerce.previewOrder(userId, input),
});
