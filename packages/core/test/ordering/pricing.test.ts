import { expect, test } from "vitest";
import { assertQuantity, cartTotal, reconfirmReasons } from "../../src/index.ts";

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

test.each([0, -1, 1.5, 51, Number.NaN])("quantity %s is refused", (quantity) => {
  expect(() => assertQuantity(quantity)).toThrow("whole number from 1 to 50");
});

test("quantities at the edges are accepted", () => {
  expect(() => [1, 50].forEach(assertQuantity)).not.toThrow();
});
