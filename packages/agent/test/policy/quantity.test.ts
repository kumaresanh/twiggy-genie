import { expect, test } from "vitest";
import { readPlates } from "../../src/policy/quantity.ts";

test.each([
  ["order 10 paneer biryanis for the office", 10],
  ["chicken biryani for two", 2],
  ["biryani for 4 people", 4],
  ["do plate idli", 2],
  ["2 plates of idli", 2],
  ["2x idli", 2],
  ["masala dosa x3", 3],
  ["max 2 dosas", 2],
  ["half dozen vada", 6],
  ["plan a dinner for 4 people", 4],
  ["snacks for a party of 10", 10],
  ["one more masala dosa", 1],
  ["a masala dosa", 1],
  ["idli under 50", 1],
  ["idli in 30 minutes", 1],
  ["order from Spice House 7, whatever they recommend", 1],
  ["from Spice House 7 chicken biryani", 1],
])("%j asks for %i plates", (text, plates) => {
  expect(readPlates(text, "Spice House 7")).toBe(plates);
});
