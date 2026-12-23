import { DomainError } from "../errors.ts";

/** Orders above this many rupees need a second yes. */
export const HIGH_VALUE_RUPEES = 2_000;
export const MAX_QUANTITY = 50;

export interface PricedLine {
  price: number;
  quantity: number;
}

export const RECONFIRM_REASONS = ["HIGH_VALUE", "OVER_BUDGET", "SAME_ORDER_AGAIN"] as const;
export type ReconfirmReason = (typeof RECONFIRM_REASONS)[number];
export const REPEAT_WINDOW_MINUTES = 2;

export function assertQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new DomainError(
      "INVALID_QUANTITY",
      `One order can have 1 to ${MAX_QUANTITY} of the same dish, in whole numbers.`,
    );
  }
}

/** Dish prices only. There are no hidden fees, so "under ₹300" means exactly that. */
export function cartTotal(lines: readonly PricedLine[]): number {
  return lines.reduce((total, line) => total + line.price * line.quantity, 0);
}

export function reconfirmReasons(
  total: number,
  budget: number | null,
  repeated = false,
): ReconfirmReason[] {
  const reasons: ReconfirmReason[] = [];
  if (total > HIGH_VALUE_RUPEES) reasons.push("HIGH_VALUE");
  if (budget !== null && total > budget) reasons.push("OVER_BUDGET");
  if (repeated) reasons.push("SAME_ORDER_AGAIN");
  return reasons;
}

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

const WHY: Record<ReconfirmReason, (total: number, budget: number) => string> = {
  HIGH_VALUE: (total) => `The total is ${rupees(total)}, above ${rupees(HIGH_VALUE_RUPEES)}.`,
  OVER_BUDGET: (total, budget) =>
    `This is ${rupees(total - budget)} over your budget of ${rupees(budget)}.`,
  SAME_ORDER_AGAIN: () =>
    `You ordered exactly this from the same restaurant in the last ${REPEAT_WINDOW_MINUTES} minutes.`,
};

/** The same words for the website, other assistants and Genie. Empty when one yes is enough. */
export function explainReconfirmation(order: {
  asks_again_because: readonly ReconfirmReason[];
  total: number;
  budget: number | null;
}): string {
  const { asks_again_because, total, budget } = order;
  return asks_again_because.map((reason) => WHY[reason](total, budget ?? 0)).join(" ");
}
