import type { Coordinates } from "../delivery/cities.ts";
import { DomainError } from "../errors.ts";
import type { ReconfirmReason } from "./pricing.ts";

export const CONFIRMATION_TTL_MS = 5 * 60 * 1_000;

/** What the user saw in the preview. An order is placed only if all of it is still true. */
export interface OrderTerms extends Coordinates {
  userId: string;
  cartId: string;
  cartVersion: number;
  total: number;
  address: string;
}

export interface Confirmation extends Omit<OrderTerms, keyof Coordinates> {
  lat: number | null;
  lng: number | null;
  expiresAt: Date;
  usedAt: Date | null;
  /** True when this id was issued after asking the user a second time. */
  isSecondAsk: boolean;
}

/**
 * Throws unless the confirmation allows exactly this order right now.
 * Another user's id gets the same answer as an unknown one, so ids cannot be probed.
 */
export function assertConfirmation(
  confirmation: Confirmation | null,
  current: OrderTerms,
  now: Date,
  orderId?: string | null,
): asserts confirmation is Confirmation {
  if (!confirmation || confirmation.userId !== current.userId) {
    throw new DomainError("CONFIRMATION_INVALID", "Unknown confirmation id. Preview the order.");
  }
  if (confirmation.usedAt) {
    throw new DomainError(
      "CONFIRMATION_USED",
      orderId
        ? `This confirmation already placed order ${orderId}. Nothing new was ordered.`
        : "This confirmation only led to the second question. Nothing was ordered yet.",
      orderId ?? undefined,
    );
  }
  if (now >= confirmation.expiresAt) {
    throw new DomainError("CONFIRMATION_EXPIRED", "The preview expired. Preview the order again.");
  }
  if (!sameOrderTerms(confirmation, current)) {
    throw new DomainError("CART_CHANGED", "The order changed after the preview. Preview it again.");
  }
}

export function sameOrderTerms(confirmation: Confirmation, current: OrderTerms): boolean {
  return (
    confirmation.userId === current.userId &&
    confirmation.cartId === current.cartId &&
    confirmation.cartVersion === current.cartVersion &&
    confirmation.total === current.total &&
    confirmation.address === current.address &&
    confirmation.lat === current.lat &&
    confirmation.lng === current.lng
  );
}

/** When several reasons apply, one second yes covers them all. */
export function needsSecondAsk(
  confirmation: Pick<Confirmation, "isSecondAsk">,
  reasons: readonly ReconfirmReason[],
): boolean {
  return reasons.length > 0 && !confirmation.isSecondAsk;
}
