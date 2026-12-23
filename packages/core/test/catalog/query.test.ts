import { expect, test } from "vitest";
import { parseSearchQuery } from "../../src/index.ts";

test.each([
  ["thali under ₹1,000", "thali", { max_price: 1000 }],
  ["dosa under Rs. 300", "dosa", { max_price: 300 }],
  ["dosa below 300 rupees", "dosa", { max_price: 300 }],
  ["dosa under 300 in 30 mins", "dosa", { max_price: 300, max_eta_minutes: 30 }],
  ["curry, not too spicy", "curry,", { max_spice: 2 }],
  ["non-spicy curry", "curry", { max_spice: 2 }],
  ["dosa 200 ke andar", "dosa", { max_price: 200 }],
  ["biryani ₹300 se kam 30 minute mein", "biryani", { max_price: 300, max_eta_minutes: 30 }],
  ["idli within half an hour", "idli", { max_eta_minutes: 30 }],
  ["kuch teekha", "kuch", { min_spice: 3 }],
  ["kam teekha noodles", "noodles", { max_spice: 2 }],
  ["shakahari thali", "thali", { diet: "veg" }],
  ["rice in 2 boxes", "rice in 2 boxes", {}],
  ["order from Spice House 7", "order from Spice House 7", {}],
])("reads the limits in %j", (text, query, limits) => {
  expect(parseSearchQuery(text)).toEqual({ query, limits });
});

test.each([
  ["something hot, no peanuts, I am vegetarian", ["peanuts"]],
  ["no nuts or dairy please", ["nuts or dairy"]],
  ["a vegetarian dinner without dairy under 350", ["dairy"]],
  ["jain food, gluten free", ["gluten"]],
  ["chinese food, I am allergic to soy", ["soy"]],
  ["I have a tree nut allergy", ["tree nut"]],
  ["bina paneer ke sabzi", ["paneer"]],
  ["egg nahi chahiye", ["egg"]],
  ["I'm allergic to kiwi", ["kiwi"]],
  ["I can't eat shellfish, fish or egg", ["shellfish, fish or egg"]],
  ["no, fish curry instead", undefined],
  ["no problem, egg fried rice", undefined],
  ["paneer free delivery wala", ["paneer"]],
  ["peanut masala", undefined],
])("reads what to avoid in %j", (text, avoided) => {
  expect(parseSearchQuery(text).limits.exclude_allergens).toEqual(avoided);
});
