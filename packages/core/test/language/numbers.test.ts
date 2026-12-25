import { expect, test } from "vitest";
import { wordsToDigits } from "../../src/index.ts";

test.each([
  ["under 3 hundred", "under 300"],
  ["under two hundred and fifty", "under 250"],
  ["do sau pachaas ke andar", "250 ke andar"],
  ["dhai sau", "250"],
  ["dedh sau", "150"],
  ["sava sau", "125"],
  ["saadhe teen sau", "350"],
  ["paune do sau", "175"],
  ["two dozen idli", "24 idli"],
  ["half a dozen idli", "6 idli"],
  ["under one fifty", "under 150"],
  ["order kar do sau rupaye tak", "order kar do 100 rupaye tak"],
  ["1.5k budget", "1500 budget"],
  ["ek hazaar do sau", "1200"],
  ["a thousand rupees", "1000 rupees"],
  ["in thirty five minutes", "in 35 minutes"],
  ["twenty rupees", "20 rupees"],
])("%j becomes %j", (text, digits) => {
  expect(wordsToDigits(text)).toBe(digits);
});

test.each(["hundred hundred", "teen saadhe sau", "under one two"])(
  "%j does not add up, so no part of it counts",
  (text) => {
    expect(wordsToDigits(text)).not.toMatch(/\d/);
  },
);

test.each([
  "chicken biryani for two",
  "make it two",
  "kuch khila do",
  "paneer ke saath naan",
  "a minute please",
  "k",
  "Spice House 7",
  "dosa one fifty",
])("%j is no amount", (text) => {
  expect(wordsToDigits(text)).toBe(text);
});
