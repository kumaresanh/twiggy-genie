import { DomainError } from "../errors.ts";

/** Orders above this many rupees need a second yes. */
export const HIGH_VALUE_RUPEES = 2_000;
export const MAX_QUANTITY = 50;

export interface PricedLine {
  price: number;
  quantity: number;
}

export type ReconfirmReason = "HIGH_VALUE" | "OVER_BUDGET";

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

/** Reasons to ask the user again before placing an order of this size. */
export function reconfirmReasons(total: number, budget: number | null): ReconfirmReason[] {
  const reasons: ReconfirmReason[] = [];
  if (total > HIGH_VALUE_RUPEES) reasons.push("HIGH_VALUE");
  if (budget !== null && total > budget) reasons.push("OVER_BUDGET");
  return reasons;
}
