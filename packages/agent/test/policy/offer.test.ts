import { expect, test } from "vitest";
import { type Offer, platesOffered, wishesAfter } from "../../src/policy/offer.ts";

const costsMore: Offer = {
  dish_id: "D0020",
  quantity: 1,
  replace_cart: false,
  misses: { limit: "max_price", needed: 290 },
};

test("accepting an offer settles only the limit that it really misses", () => {
  expect(wishesAfter({ max_price: 200, diet: "veg" }, costsMore)).toEqual({ diet: "veg" });
  expect(wishesAfter({ max_price: 400 }, costsMore)).toEqual({ max_price: 400 });
  expect(wishesAfter({ max_eta_minutes: 30 }, costsMore)).toEqual({ max_eta_minutes: 30 });
  const milder: Offer = { ...costsMore, misses: { limit: "min_spice", needed: 2 } };
  expect(wishesAfter({ min_spice: 4 }, milder)).toEqual({});
});

test.each([
  "yes",
  "ok",
  "haan",
  "290 is fine",
  "ok 290",
  "₹290 chalega",
  "I’ll take your first suggestion",
])("%j takes the dish that costs ₹290", (text) => {
  expect(platesOffered(text, costsMore)).toBe(1);
});

test.each([
  "no",
  "ok thanks",
  "290 is too much",
  "not 290",
  "something under 290",
  "is it 290?",
  "take your time",
  "ok, show me pizza",
])("%j does not", (text) => {
  expect(platesOffered(text, costsMore)).toBeNull();
});

test("make it two takes two plates of the offered dish", () => {
  for (const two of ["make it two", "do plate kar do", "2 plates please"]) {
    expect(platesOffered(two, costsMore)).toBe(2);
  }
  expect(platesOffered("remove it", costsMore)).toBeNull();
});
