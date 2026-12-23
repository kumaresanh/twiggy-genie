import { expect, test } from "vitest";
import {
  assertConfirmation,
  CONFIRMATION_TTL_MS,
  type Confirmation,
  needsSecondAsk,
  type OrderTerms,
} from "../../src/index.ts";

const now = new Date("2026-12-23T10:00:00Z");
const terms: OrderTerms = {
  userId: "asha",
  cartId: "cart-1",
  cartVersion: 3,
  total: 343,
  address: "12 MG Road",
  lat: 12.9716,
  lng: 77.5946,
};
const confirmation: Confirmation = {
  ...terms,
  expiresAt: new Date(now.getTime() + CONFIRMATION_TTL_MS),
  usedAt: null,
  isSecondAsk: false,
};

test("an unchanged, unexpired, unused confirmation is accepted", () => {
  expect(() => assertConfirmation(confirmation, terms, now)).not.toThrow();
});

test.each<[string, Confirmation | null, string]>([
  ["unknown id", null, "CONFIRMATION_INVALID"],
  ["another user's id", { ...confirmation, userId: "ravi" }, "CONFIRMATION_INVALID"],
  ["used id", { ...confirmation, usedAt: now }, "CONFIRMATION_USED"],
  ["id expiring this instant", { ...confirmation, expiresAt: now }, "CONFIRMATION_EXPIRED"],
  ["edited cart", { ...confirmation, cartVersion: 2 }, "CART_CHANGED"],
  ["another cart", { ...confirmation, cartId: "cart-0" }, "CART_CHANGED"],
  ["different total", { ...confirmation, total: 300 }, "CART_CHANGED"],
  ["different address", { ...confirmation, address: "221B Baker Street" }, "CART_CHANGED"],
])("%s is refused", (_case, candidate, code) => {
  expect(() => assertConfirmation(candidate, terms, now)).toThrow(
    expect.objectContaining({ code }),
  );
});

test("a large order needs an id from the second ask", () => {
  expect(needsSecondAsk({ isSecondAsk: false }, ["HIGH_VALUE"])).toBe(true);
  expect(needsSecondAsk({ isSecondAsk: true }, ["HIGH_VALUE"])).toBe(false);
  expect(needsSecondAsk({ isSecondAsk: false }, [])).toBe(false);
});
