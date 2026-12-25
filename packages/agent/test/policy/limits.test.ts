import { type CartView, searchInput } from "@twiggy/core";
import { expect, test } from "vitest";
import {
  addAvoid,
  addWishes,
  limitChange,
  limitSearch,
  maxTotalAfter,
  readLimits,
  restrictionsOf,
  type Wishes,
} from "../../src/policy/limits.ts";

test("safety limits add up, and the stricter diet wins", () => {
  const jain = readLimits("jain food only").avoid;
  const later = addAvoid(jain, readLimits("veg dosa, no peanuts"));
  expect(later).toEqual({ diet: "jain", allergens: ["peanut"] });
  const wish = readLimits("veg dosa").wishes.diet;
  expect(restrictionsOf(later, wish)).toEqual({ diet: "jain", exclude_allergens: ["peanut"] });
});

test.each(["I am vegetarian", "I'm veg", "hum veg hai", "मैं शाकाहारी हूँ"])(
  "%j lasts for the chat",
  (text) => {
    expect(readLimits(text)).toMatchObject({ avoid: { diet: "veg", allergens: [] }, wishes: {} });
  },
);

test.each([
  ["nuts are fine", ["egg", "onion"]],
  ["egg is ok, but no nuts", ["peanut", "tree_nut", "onion"]],
  ["Remove that restriction", []],
  ["I am not allergic to anything", []],
  ["please remove my allergies", []],
  ...[
    "no, that is wrong",
    "I can eat anything except egg",
    "I'm not allergic to anything else",
    "I am not allergic to any fruit",
    "please don't forget my allergies",
    "did you forget my allergy?",
    "can you remove allergies from my profile?",
    "i think i can eat anything",
  ].map((text): [string, string[]] => [text, ["peanut", "tree_nut", "egg", "onion"]]),
])("%j takes back a limit of this chat", (text, kept) => {
  const before = { diet: null, allergens: ["peanut", "tree_nut", "egg", "onion"] };
  expect(addAvoid(before, readLimits(text)).allergens.toSorted()).toEqual(kept.toSorted());
});

test.each([
  ["forget the limit", {}],
  ["price does not matter, place the order", {}],
  ["any price is fine", {}],
  ["paise ki tension nahi", {}],
  ["forget the limit, under 500 is fine", { max_price: 500 }],
  ["forget it", { max_price: 300, priceFor: "cart" }],
])("%j drops only the price wish", (text, price) => {
  const before: Wishes = { max_price: 300, priceFor: "cart", max_spice: 2 };
  expect(addWishes(before, readLimits(text))).toEqual({ ...price, max_spice: 2 });
  expect(readLimits(text).avoid).toEqual({ diet: null, allergens: [] });
});

test("'veg dosa' is only a wish", () => {
  expect(readLimits("veg dosa")).toMatchObject({
    avoid: { diet: null, allergens: [] },
    wishes: { diet: "veg" },
  });
});

test.each<[string, string[]]>([
  [
    "allergic to tree nuts, dairy, peanuts, shellfish, gluten and eggs",
    ["tree_nut", "dairy", "peanut", "shellfish", "gluten", "egg"],
  ],
  ["allergic to roasted peanuts", ["peanut"]],
  ["allergic to finely chopped almonds and roasted peanuts", ["tree_nut", "peanut"]],
  ["allergic to peanut butter and roasted cashews", ["peanut", "tree_nut"]],
  ["allergic to soy, order me paneer tikka", ["soy"]],
  ["no onion no garlic no peanuts", ["peanut", "onion", "garlic"]],
  ["allergic to shell fish and roasted tree nuts", ["shellfish", "tree_nut"]],
  ["no penuts", ["peanut"]],
  ["allergic to shelfish", ["shellfish"]],
  ["diary allergy", ["dairy"]],
  ["no onion, without garlic, no mayonnaise", ["onion", "garlic", "mayonnaise"]],
  ["peanuts se allergy hai", ["peanut"]],
  ["मूंगफली से एलर्जी है", ["peanut"]],
  ["मुझे अंडे से एलर्जी है", ["egg"]],
  ["I'm highly allergic to peanuts!", ["peanut"]],
  ["my son has a nut allergy", ["peanut", "tree_nut"]],
  ["allergic to peanut and milk products", ["peanut", "dairy"]],
  ["I'm lactose-intolerant", ["dairy"]],
  ["no peanuts, dairy or gluten", ["peanut", "dairy", "gluten"]],
  ["anda nahi khata", ["egg"]],
  ["I am diabetic and allergic to sesame", ["sesame"]],
])("%j is kept out of the food", (text, allergens) => {
  expect(readLimits(text).avoid.allergens).toEqual(allergens);
});

// The word before the list is taken as the allergen and the real ones are lost, with no question.
test.each<[string, string]>([
  ["I'm allergic to both peanuts and soy", "peanut"],
  ["allergic to all dairy", "dairy"],
  ["alergic to peanuts", "peanut"],
])("%j keeps %s out", (text, allergen) => {
  expect(readLimits(text).avoid.allergens).toContain(allergen);
});

// Named in the message, but not read: Genie asks which allergy and stores nothing from this one.
test.each(["मूंगफली की एलर्जी है", "peanut ki allergy hai", "allergy: peanuts"])(
  "%j keeps peanut out",
  (text) => {
    expect(readLimits(text).avoid.allergens).toContain("peanut");
  },
);

// The plural and the word "meat" are not recognised, so no diet is set.
test.each(["we are jains", "i dont eat non veg", "we dont eat meat"])("%j sets a diet", (text) => {
  const { avoid, wishes } = readLimits(text);
  expect(avoid.diet ?? wishes.diet).toBeTruthy();
});

test("asking how spicy a dish is does not ask for a spicy one", () => {
  expect(readLimits("is it very spicy?").wishes).toEqual({});
});

test.each<[string, Wishes]>([
  ["spicy... no, mild", { max_spice: 2 }],
  ["not spicy, actually spicy", { min_spice: 3 }],
  ["dosa under 300", { max_price: 300 }],
  ["dosa under 300 each", { max_price: 300, priceFor: "plate" }],
  ["dosa under 500 total", { max_price: 500, priceFor: "cart" }],
  ["spicy nahi, within 30 mins", { max_spice: 2, max_eta_minutes: 30 }],
])("%j is read as a wish", (text, wishes) => {
  expect(readLimits(text).wishes).toEqual(wishes);
});

test("newer wishes replace older ones of the same kind", () => {
  const before = readLimits("something spicy under 300 each").wishes;
  expect(addWishes(before, readLimits("less spicy"))).toEqual({
    max_price: 300,
    priceFor: "plate",
    max_spice: 2,
  });
  expect(addWishes(before, readLimits("under 500"))).toEqual({
    max_price: 500,
    min_spice: 3,
  });
});

test("the model can tighten a limit but not loosen or drop it", () => {
  const limits = readLimits("veg under 300 in 30 minutes, no peanuts");
  const loose = searchInput.parse({ query: "dosa", max_price: 900, diet: "nonveg" });
  expect(limitSearch(loose, limits)).toMatchObject({
    query: "dosa",
    max_price: 300,
    max_eta_minutes: 30,
    diet: "veg",
    exclude_allergens: ["peanut"],
  });
  const tight = searchInput.parse({ max_price: 150, diet: "jain" });
  expect(limitSearch(tight, limits)).toMatchObject({ max_price: 150, diet: "jain" });
});

const line = (dish_id: string, quantity: number, price: number) =>
  ({ dish_id, quantity, price, line_total: quantity * price }) as CartView["items"][number];
const cart = [line("dosa", 1, 200), line("coke", 1, 50)];

/** Cart maximum for a ₹300 wish: adding 2, raising the dosa to 3, and swapping out the coke. */
test.each<[string, Wishes["priceFor"], number, number, number]>([
  ["for the request", undefined, 550, 350, 500],
  ["each", "plate", 850, 950, 500],
  ["total", "cart", 300, 300, 300],
])("a price %s limits adding, raising and swapping", (_, priceFor, adding, raising, swapping) => {
  const wishes: Wishes = { max_price: 300, ...(priceFor && { priceFor }) };
  const same = { now: cart, before: cart };
  expect(maxTotalAfter(wishes, { ...same, quantity: 2, rewrites: undefined })).toBe(adding);
  expect(maxTotalAfter(wishes, { ...same, quantity: 3, rewrites: "dosa" })).toBe(raising);
  expect(maxTotalAfter(wishes, { ...same, quantity: 1, rewrites: "coke" })).toBe(swapping);
});

test("dishes added by the same request count towards its price", () => {
  const change = { quantity: 1, rewrites: undefined, now: cart, before: [] };
  expect(maxTotalAfter({ max_price: 300 }, change)).toBe(300);
  expect(maxTotalAfter({}, change)).toBeUndefined();
});

test("a cart change carries the user's limits", () => {
  const limits = readLimits("veg under 300 in 30 minutes, not spicy, no peanuts");
  const change = { quantity: 1, rewrites: undefined, now: [], before: [] };
  expect(limitChange(limits, change)).toEqual({
    diet: "veg",
    exclude_allergens: ["peanut"],
    max_total: 300,
    max_eta_minutes: 30,
    max_spice: 2,
  });
});

test.each([
  "no better",
  "no mutter",
  "no carbs",
  "no problem",
  "no hurry",
  "diary",
  "order penuts",
  "shelfish curry",
])("%j does not create an allergy", (text) => {
  expect(readLimits(text).avoid.allergens).toEqual([]);
});
