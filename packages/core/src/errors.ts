/** Stable codes shared by the REST API, the MCP tools and the agent. */
export const ERROR_CODES = [
  "ALLERGEN_BLOCKED",
  "DIET_BLOCKED",
  "DISH_NOT_FOUND",
  "RESTAURANT_NOT_FOUND",
  "RESTAURANT_CLOSED",
  "OUT_OF_DELIVERY_AREA",
  "INVALID_INPUT",
  "INVALID_QUANTITY",
  "CART_EMPTY",
  "CART_RESTAURANT_CONFLICT",
  "OVER_PRICE_LIMIT",
  "OVER_TIME_LIMIT",
  "OUTSIDE_SPICE_LIMIT",
  "CONFIRMATION_INVALID",
  "CONFIRMATION_EXPIRED",
  "CONFIRMATION_USED",
  "CART_CHANGED",
  "ORDER_NOT_FOUND",
  "ORDERING_DISABLED",
  "OVER_SPENDING_LIMIT",
  "GROUP_NOT_FOUND",
  "GROUP_ORDER",
  "CANCEL_TOO_LATE",
  "PROFILE_REQUIRED",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** A rule said no. The message is safe to show to the user. */
export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly orderId?: string;

  constructor(code: ErrorCode, message: string, orderId?: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    if (orderId) this.orderId = orderId;
  }
}
