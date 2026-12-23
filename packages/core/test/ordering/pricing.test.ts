import { expect, test } from "vitest";
import {
  assertQuantity,
  cartTotal,
  explainReconfirmation,
  reconfirmReasons,
} from "../../src/index.ts";

test("the total is the sum of the lines", () => {
  expect(cartTotal([])).toBe(0);
  expect(
    cartTotal([
      { price: 343, quantity: 2 },
      { price: 92, quantity: 1 },
    ]),
  ).toBe(778);
});

test("asks again only above the limits, not at them", () => {
  expect(reconfirmReasons(2_000, null)).toEqual([]);
  expect(reconfirmReasons(2_001, null)).toEqual(["HIGH_VALUE"]);
  expect(reconfirmReasons(500, 500)).toEqual([]);
  expect(reconfirmReasons(501, 500)).toEqual(["OVER_BUDGET"]);
  expect(reconfirmReasons(2_500, 400)).toEqual(["HIGH_VALUE", "OVER_BUDGET"]);
});

test("the second question explains every reason, including the actual overage", () => {
  const reasons = reconfirmReasons(2340, 2300, true);
  expect(reasons).toEqual(["HIGH_VALUE", "OVER_BUDGET", "SAME_ORDER_AGAIN"]);
  const why = explainReconfirmation({ total: 2340, budget: 2300, asks_again_because: reasons });
  expect(why).toContain("₹2,340, above ₹2,000");
  expect(why).toContain("₹40 over your budget of ₹2,300");
  expect(why).toContain("ordered exactly this");
  const repeat = explainReconfirmation({
    total: 300,
    budget: null,
    asks_again_because: ["SAME_ORDER_AGAIN"],
  });
  expect(repeat).not.toContain("budget");
});

test.each([0, -1, 1.5, 51, Number.NaN])("quantity %s is refused", (quantity) => {
  expect(() => assertQuantity(quantity)).toThrow("1 to 50 of the same dish");
});

test("quantities at the edges are accepted", () => {
  expect(() => [1, 50].forEach(assertQuantity)).not.toThrow();
});
