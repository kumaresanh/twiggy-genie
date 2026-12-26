import type { GenieMessage, GenieTools } from "@twiggy/agent/messages";
import type { OrderView } from "@twiggy/core";
import { price } from "../../components/ui/food.ts";
import { stage } from "../orders/timing.ts";

type Part = GenieMessage["parts"][number];
export type Step = Extract<Part, { type: `tool-${keyof GenieTools}` }>;

function steps(message: GenieMessage) {
  return message.parts.filter((part): part is Step => part.type.startsWith("tool-"));
}

export function textOf(message?: GenieMessage) {
  return (
    message?.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n\n") ?? ""
  );
}

const inputLabels: Record<string, string> = {
  query: "Search",
  cuisine: "Cuisine",
  veg: "Vegetarian only",
  diet: "Diet",
  max_price: "Price up to",
  max_total: "Total up to",
  min_rating: "Rating from",
  max_eta_minutes: "Minutes to deliver",
  min_spice: "Spice from",
  max_spice: "Spice up to",
  quantity: "Quantity",
  replace_cart: "Replace cart",
  limit: "Restaurant limit",
};

export function inputLines(input: Step["input"]) {
  return Object.entries(input ?? {}).flatMap(([key, value]) => {
    const label = inputLabels[key];
    if (!label) return [];
    if (typeof value === "boolean") return [`${label} · ${value ? "Yes" : "No"}`];
    if (typeof value === "number") {
      const amount = key === "max_price" || key === "max_total";
      return [`${label} · ${amount ? price(value) : value}`];
    }
    if (typeof value !== "string" || !value.trim()) return [];
    return [`${label} · ${value.trim().replaceAll("_", " ")}`];
  });
}

export function trace(part: Step) {
  if (part.state === "output-error") return `Stopped. ${part.errorText}`;
  if (part.state === "output-denied") return "This step was declined.";
  if (part.state !== "output-available") return "Checking…";
  switch (part.type) {
    case "tool-search_restaurants": {
      const { restaurants, hidden_by_restrictions: hidden, match } = part.output;
      const count = restaurants.reduce((total, restaurant) => total + restaurant.dishes.length, 0);
      const amount = part.input.max_price;
      const limit = amount ? ` up to ${price(amount)}` : "";
      const excluded = hidden > 0 ? `, hid ${hidden} for diet or allergies` : "";
      return `Found ${count} ${match === "alternatives" ? "alternative " : ""}${count === 1 ? "dish" : "dishes"}${limit}${excluded}`;
    }
    case "tool-get_menu":
      return `Checked ${part.output.dishes.length} dishes at ${part.output.restaurant.name}`;
    case "tool-add_to_cart":
      return (
        "Added " +
        (part.output.items.find((item) => item.dish_id === part.input.dish_id)?.name ?? "a dish")
      );
    case "tool-update_cart_item":
      return part.input.quantity ? `Changed quantity to ${part.input.quantity}` : "Removed a dish";
    case "tool-view_cart":
      return `Checked your cart, ${price(part.output.total)}`;
    case "tool-share_cart":
      return "Made a link for your friends";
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

/** The newest state of an order that Genie's steps have seen, so that its own cancel shows at once. */
export function newest(messages: GenieMessage[], order: OrderView): OrderView {
  const views = messages.flatMap(steps).flatMap((part) => {
    if (part.type !== "tool-cancel_order" && part.type !== "tool-track_order") return [];
    return part.state === "output-available" ? [part.output] : [];
  });
  return views.findLast((view) => view.order_id === order.order_id) ?? order;
}

/** Who wrote the reply: a model with its time, or the rules alone. */
export function writtenBy({ metadata }: GenieMessage): string {
  if (!metadata) return "";
  const { model, latencyMs, leftOut } = metadata;
  if (!model) return "Answered by Twiggy’s rules, without an AI model";
  const checked =
    leftOut > 0
      ? `. ${leftOut} of its sentences ${leftOut === 1 ? "was" : "were"} left out, because code tells the facts`
      : "";
  return `AI model ${model}, ${(latencyMs / 1000).toFixed(1)} seconds${checked}`;
}

export function summary(message: GenieMessage) {
  const calls = steps(message);
  const results = calls.filter((part) => part.state === "output-available");
  const search = results.findLast((part) => part.type === "tool-search_restaurants")?.output;
  const last = results.findLast(
    (part) => part.type === "tool-preview_order" || part.type === "tool-place_order",
  );
  const preview = last?.type === "tool-preview_order" ? last.output : null;
  const placed = last?.type === "tool-place_order" ? last.output : null;
  const cart = results.findLast((part) => "items" in part.output && "budget" in part.output);
  const change = calls.findLast((part) =>
    [
      "tool-add_to_cart",
      "tool-update_cart_item",
      "tool-place_order",
      "tool-preview_order",
    ].includes(part.type),
  );
  return {
    calls,
    group: results.findLast((part) => part.type === "tool-share_cart")?.output,
    search: last ? undefined : search,
    preview,
    placed,
    valid: change === last,
    cart: cart && "budget" in cart.output ? { id: cart.toolCallId, value: cart.output } : null,
  };
}
