import { previewInput, previewView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const previewOrder = defineTool({
  name: "preview_order",
  title: "Preview order",
  effect: "write",
  description:
    "Check the cart and get a confirmation id valid for up to 5 minutes. Show the items, total and address and follow next_step. Any cart change invalidates the id.",
  input: previewInput,
  output: previewView,
  run: (commerce, userId, input) => commerce.previewOrder(userId, input),
});
