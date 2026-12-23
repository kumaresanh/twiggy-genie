import type { GenieMessage, GenieTools } from "@twiggy/agent/messages";
import { price } from "../../components/ui/food.ts";
import { stage } from "../orders/timing.ts";

type Part = GenieMessage["parts"][number];
type Step = Extract<Part, { type: `tool-${keyof GenieTools}` }>;
function steps(message: GenieMessage) {
  return message.parts.filter((p): p is Step => p.type.startsWith("tool-"));
}
export function textOf(message?: GenieMessage) {
  return (
    message?.parts
      .filter((p) => p.type === "text")
      .map((p) => p.text)
      .join("") ?? ""
  );
}
export function trace(part: Step) {
  if (part.state === "output-error") return `Stopped. ${part.errorText}`;
  if (part.state === "output-denied") return "This step was declined.";
  if (part.state !== "output-available") return "Checking…";
  switch (part.type) {
    case "tool-search_restaurants": {
      const { restaurants, hidden_by_restrictions: hidden, match } = part.output;
      const count = restaurants.reduce((n, r) => n + r.dishes.length, 0);
      const amount = part.input.max_price;
      const limit = amount ? ` up to ${price(amount)}` : "";
      return `Found ${count} ${match === "alternatives" ? "alternative " : ""}${count === 1 ? "dish" : "dishes"}${limit}, hid ${hidden} for diet or allergies`;
    }
    case "tool-get_menu":
      return `Checked ${part.output.dishes.length} dishes at ${part.output.restaurant.name}`;
    case "tool-add_to_cart":
      return (
        "Added " +
        (part.output.items.find((i) => i.dish_id === part.input.dish_id)?.name ?? "a dish")
      );
    case "tool-update_cart_item":
      return part.input.quantity ? `Changed quantity to ${part.input.quantity}` : "Removed a dish";
    case "tool-view_cart":
      return `Checked your cart, ${price(part.output.total)}`;
    case "tool-preview_order":
      return `Order checked, ${price(part.output.total)}. Waiting for your yes`;
    case "tool-place_order":
      return part.output.order
        ? "Order placed with your yes"
        : "Nothing ordered yet. This needs a second yes";
    case "tool-track_order":
      return `Checked your order. ${stage[part.output.status]}`;
    case "tool-cancel_order":
      return "Cancelled your order";
    case "tool-get_past_orders":
      return `Found ${part.output.orders.length} past orders`;
  }
}
export function summary(message: GenieMessage) {
  const calls = steps(message);
  const results = calls.filter((p) => p.state === "output-available");
  const search = results.findLast((p) => p.type === "tool-search_restaurants")?.output;
  const last = results.findLast(
    (p) => p.type === "tool-preview_order" || p.type === "tool-place_order",
  );
  const preview = last?.type === "tool-preview_order" ? last.output : null;
  const placed = last?.type === "tool-place_order" ? last.output : null;
  const cart = results.findLast((p) => "items" in p.output && "budget" in p.output);
  const change = calls.findLast((p) =>
    [
      "tool-add_to_cart",
      "tool-update_cart_item",
      "tool-place_order",
      "tool-preview_order",
    ].includes(p.type),
  );
  return {
    calls,
    search,
    preview,
    placed,
    valid: change === last,
    cart: cart && "budget" in cart.output ? { id: cart.toolCallId, value: cart.output } : null,
  };
}
