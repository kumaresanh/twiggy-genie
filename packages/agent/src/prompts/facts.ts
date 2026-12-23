import type { CartView, Diet, OrderView } from "@twiggy/core";
import type { ConversationState } from "../memory/state.ts";
import type { Usual } from "../memory/usual.ts";
import type { Unclear } from "../policy/clarify.ts";
import { cartSummary, dishLine, itemsLine } from "../tools/summary.ts";

/** The parts of a profile the model needs. The name, email and address are never sent. */
export interface GenieCustomer {
  city: string;
  diet: Diet;
  allergens: string[];
  budget: number | null;
}

interface Facts {
  customer: GenieCustomer;
  state: ConversationState;
  cart: CartView;
  usual: Usual | null;
  latestOrder: OrderView | null;
  unclear: Unclear | null;
  now: Date;
}

const ASK_FIRST: Record<Unclear, string> = {
  vague:
    "The user has not said what they want. Ask one short question about it. If they have a usual, offer that by name.",
  nothing_to_change:
    "The cart is empty and nothing was shown, so there is nothing to change. Ask which dish they mean.",
};

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "long",
  hour: "numeric",
  minute: "2-digit",
});

function limitsLine({ avoid, wishes }: ConversationState): string | null {
  const parts = [
    avoid.diet && `${avoid.diet} food`,
    avoid.allergens.length > 0 && `no ${avoid.allergens.join(", no ")}`,
    wishes.max_price && `up to ₹${wishes.max_price}${wishes.perPlate ? " each" : ""}`,
    wishes.max_eta_minutes && `within ${wishes.max_eta_minutes} minutes`,
    wishes.min_spice && "spicy",
    wishes.max_spice !== undefined && "mild",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
}

/** What is true right now, read by code just before the model runs. */
export function factsFor(facts: Facts): string {
  const { customer, state, cart, usual, latestOrder, unclear, now } = facts;
  const { city, diet, allergens, budget } = customer;
  const shown = state.known.filter(({ dish_id }) => state.shown.includes(dish_id));
  const limits = limitsLine(state);
  const lines = [
    `Time: ${clock.format(now)}`,
    `User: in ${city}, eats ${diet}${allergens.length > 0 ? `, avoids ${allergens.join(", ")}` : ""}${budget ? `, usual budget ₹${budget} an order` : ""}`,
    limits && `Asked for in this chat, already applied to every search: ${limits}`,
    `Cart: ${cartSummary(cart)}`,
    shown.length > 0 &&
      `Shown last: ${shown
        .slice(0, 15)
        .map((dish) => `${dishLine(dish)} (${dish.restaurant})`)
        .join("; ")}`,
    usual &&
      `Their usual, ordered ${usual.times}×: ${itemsLine(usual.order.items)} from ${usual.order.restaurant.name}`,
    latestOrder && `Latest order: ${latestOrder.order_id}, ${latestOrder.status}`,
    unclear && ASK_FIRST[unclear],
  ];
  return lines.filter(Boolean).join("\n");
}
