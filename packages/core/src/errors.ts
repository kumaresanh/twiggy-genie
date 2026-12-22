/** Stable codes shared by the REST API, the MCP tools and the agent. */
export const ERROR_CODES = [
  "ALLERGEN_BLOCKED",
  "DIET_BLOCKED",
  "RESTAURANT_CLOSED",
  "OUT_OF_DELIVERY_AREA",
  "INVALID_QUANTITY",
  "CONFIRMATION_INVALID",
  "CONFIRMATION_EXPIRED",
  "CONFIRMATION_USED",
  "CART_CHANGED",
  "CANCEL_TOO_LATE",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** A rule said no. The message is safe to show to the user. */
export class DomainError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}
