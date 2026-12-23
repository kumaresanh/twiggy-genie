import { expect, test } from "vitest";
import { readChoice } from "../../src/policy/choice.ts";

test.each([
  ["I'll take your first suggestion", 0],
  ["the 2nd one please", 1],
  ["pehla wala do", 0],
  ["dusra", 1],
  ["add the third", 2],
  ["not the first one", null],
  ["is the first one vegan", null],
  ["first one?", null],
  ["the first or the second?", null],
  ["for my first day at work I want something really special", null],
  ["masala dosa", null],
])("%j picks place %j", (text, place) => {
  expect(readChoice(text)).toBe(place);
});
