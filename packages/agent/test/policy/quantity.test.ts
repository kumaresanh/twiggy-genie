import { expect, test } from "vitest";
import { readNewQuantity, readPlates } from "../../src/policy/quantity.ts";

test.each<[string, number]>([
  ["make it two", 2],
  ["make it 3", 3],
  ["ok make it two", 2],
  ["no make it two", 2],
  ["can you make it two", 2],
  ["change that to 3", 3],
  ["make it six", 6],
  ["make it २", 2],
  ["do kar do", 2],
  ["haan do kar do", 2],
  ["इसे तीन कर दो", 3],
  ["paanch kar do", 5],
])("%j sets the quantity to %i", (text, quantity) => {
  expect(readNewQuantity(text)).toBe(quantity);
});

test.each([
  "don't make it two",
  "mat do kar do",
  "nahi do kar do",
  "make it two of them",
  "make the dosa two",
  "make it one and add coke",
  "make it half",
  "make it spicy",
  "make it 100",
  "make it 0",
  "order kar do",
  "cancel kar do",
  "kar do",
  "add one more",
])("%j is not clear enough to change a quantity", (text) => {
  expect(readNewQuantity(text)).toBeNull();
});

// Punctuation and emoji are thrown away, so a question or a thumbs down still changes the cart.
test.each(["make it two?", "make it two 👎"])("%j does not change a quantity", (text) => {
  expect(readNewQuantity(text)).toBeNull();
});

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
  ["one more masala dosa", 1],
  ["a masala dosa", 1],
  ["idli under 50", 1],
  ["idli in 30 minutes", 1],
  ["order from Spice House 7, whatever they recommend", 1],
  ["from Spice House 7 chicken biryani", 1],
])("%j asks for %i plates", (text, plates) => {
  expect(readPlates(text, "Spice House 7")).toBe(plates);
});
