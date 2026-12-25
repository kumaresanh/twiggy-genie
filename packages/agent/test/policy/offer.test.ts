import { expect, test } from "vitest";
import { acceptsOffer, type Offer } from "../../src/policy/offer.ts";

const costsMore: Offer = {
  dish_id: "D0020",
  quantity: 1,
  replace_cart: false,
  misses: { limit: "max_price", needed: 290 },
};

test.each([
  "yes",
  "ok",
  "haan",
  "290 is fine",
  "ok 290",
  "₹290 chalega",
  "I’ll take your first suggestion",
])("%j takes the dish that costs ₹290", (text) => {
  expect(acceptsOffer(text, costsMore)).toBe(true);
});

test.each([
  "no",
  "ok thanks",
  "290 is too much",
  "not 290",
  "something under 290",
  "is it 290?",
  "make it two",
  "take your time",
  "ok, show me pizza",
])("%j does not", (text) => {
  expect(acceptsOffer(text, costsMore)).toBe(false);
});
