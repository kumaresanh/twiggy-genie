import { expect, test } from "vitest";
import { closestWords } from "../../src/language/spelling.ts";

const MENU = ["chicken", "fried", "masala", "idli", "chaat", "kadai", "biryani", "paneer"];

test.each([
  ["chiken", "chicken"],
  ["fride", "fried"],
  ["masla", "masala"],
  ["idly", "idli"],
  ["biriyani", "biryani"],
])("%j is read as %j", (typed, meant) => {
  expect(closestWords(typed, MENU)).toEqual([meant]);
});

test.each(["chaap", "adai", "frie", "pizza", "burger", "cake", "pasta", "chalo", "dedo"])(
  "%j is another word, and no typo",
  (word) => {
    expect(closestWords(word, MENU)).toEqual([]);
  },
);
