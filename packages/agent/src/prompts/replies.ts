import type { OrderView, PlaceOrderView, SearchView } from "@twiggy/core";
import type { Unclear } from "../policy/clarify.ts";

/** Sentences written by code, for moments that must be right every time. */

export const BROKEN = "Something went wrong on our side. Your cart is safe. Please try again.";
export const CHECK_ORDERS =
  "I could not confirm that order. Please look at your orders before trying again.";
export const NOT_ORDERED =
  "Okay, nothing was ordered. Your cart is still here if you want to change it.";
export const SEE_ABOVE = "Here is what I found. Tell me which one you want.";

export const PLAIN_SEARCH: Record<SearchView["match"], string> = {
  exact:
    "The AI service is busy, so this is a plain search for your words. You can add a dish from here.",
  alternatives:
    "The AI service is busy, and a plain search found nothing with those exact words. These other dishes fit your diet and limits.",
  none: "The AI service is busy, and a plain search found nothing that fits your diet and limits. Try a higher price or a longer time.",
};

export const QUESTION: Record<Unclear, string> = {
  vague:
    "What are you in the mood for: something spicy, something light, or a cuisine like Chinese or South Indian?",
  nothing_to_change:
    "Your cart is empty, so I am not sure what to change. Which dish would you like?",
};

export const STALE = {
  CONFIRMATION_EXPIRED:
    "That preview was more than 5 minutes old, so nothing was ordered. Here is a fresh one. Say yes to place it.",
  CART_CHANGED:
    "The order changed after that preview, so nothing was ordered. Here is how it looks now. Say yes to place it.",
} as const;

const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

export function placed({ items, restaurant, total, eta_minutes }: OrderView): string {
  const dishes = items.map(({ name, quantity }) => `${quantity} × ${name}`).join(", ");
  return `Order placed: ${dishes} from ${restaurant.name}, ${rupees(total)}. It should arrive in about ${eta_minutes} minutes. I will post updates here.`;
}

export function askAgain(
  { total, asks_again_because }: NonNullable<PlaceOrderView["second_confirmation"]>,
  budget: number | null,
): string {
  const reasons = asks_again_because.map((reason) =>
    reason === "HIGH_VALUE" ? "above ₹2,000" : `over your ${rupees(budget ?? 0)} budget`,
  );
  return `Nothing is ordered yet. The total is ${rupees(total)}, which is ${reasons.join(" and ")}. Shall I still place it?`;
}

export const notPlaced = (reason: string) => `Nothing was ordered. ${reason}`;
export const notReady = (reason: string) => `This cart cannot be ordered yet. ${reason}`;
