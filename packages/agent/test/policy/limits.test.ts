import { searchInput } from "@twiggy/core";
import { expect, test } from "vitest";
import {
  addAvoid,
  addWishes,
  limitSearch,
  readLimits,
  wishProblem,
} from "../../src/policy/limits.ts";

const dosa = {
  dish_id: "D0001",
  name: "Masala Dosa",
  price: 200,
  spice_level: 2,
  eta_minutes: 35,
  restaurant: "Dosa Junction",
};

test("allergies stay for the whole chat, and a newer diet word replaces the older one", () => {
  const first = readLimits("veg food, no dairy").avoid;
  const later = readLimits("jain, no peanuts").avoid;
  expect(addAvoid(first, later)).toEqual({ diet: "jain", allergens: ["dairy", "peanuts"] });
  expect(addAvoid(first, readLimits("a coke").avoid)).toEqual({
    diet: "veg",
    allergens: ["dairy"],
  });
});

test("a new spice wish replaces the old one and leaves the price alone", () => {
  const before = readLimits("something spicy under 300").wishes;
  const now = readLimits("less spicy").wishes;
  expect(addWishes(before, now)).toEqual({ max_price: 300, perPlate: false, max_spice: 2 });
});

test("the model can tighten a limit but not loosen or drop it", () => {
  const { avoid, wishes } = readLimits("veg under 300 in 30 minutes, no peanuts");
  const limits = { avoid, wishes };
  const loose = searchInput.parse({ query: "dosa", max_price: 900, diet: "nonveg" });
  expect(limitSearch(loose, limits)).toMatchObject({
    query: "dosa",
    max_price: 300,
    max_eta_minutes: 30,
    diet: "veg",
    exclude_allergens: ["peanuts"],
  });
  const tight = searchInput.parse({ max_price: 150, diet: "jain" });
  expect(limitSearch(tight, limits)).toMatchObject({ max_price: 150, diet: "jain" });
});

test("a price covers everything the message adds, unless it is per plate", () => {
  const forAll = readLimits("dosa under 300").wishes;
  const each = readLimits("dosa under 300 each").wishes;
  expect(wishProblem(dosa, 1, 0, forAll)).toBeNull();
  expect(wishProblem(dosa, 2, 0, forAll)).toContain("₹400");
  expect(wishProblem(dosa, 1, 150, forAll)).toContain("₹350");
  expect(wishProblem(dosa, 2, 0, each)).toBeNull();
  expect(wishProblem(dosa, 1, 0, readLimits("under 150 each").wishes)).toContain("₹200");
});

test("a dish that is too slow is refused, and an unknown time is not", () => {
  const { wishes } = readLimits("in 30 minutes");
  expect(wishProblem(dosa, 1, 0, wishes)).toContain("35 minutes");
  expect(wishProblem({ ...dosa, eta_minutes: null }, 1, 0, wishes)).toBeNull();
});
