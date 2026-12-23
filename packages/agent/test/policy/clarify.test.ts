import { expect, test } from "vitest";
import { whatIsUnclear } from "../../src/policy/clarify.ts";

const start = { hasLimits: false, hasDishes: false };

test.each(["I'm hungry", "order something nice", "kuch accha khana hai", "Hi Genie", "🍕"])(
  "%j needs a question first",
  (text) => {
    expect(whatIsUnclear(text, start)).toBe("vague");
  },
);

test.each(["order a masala dosa", "something spicy", "chinese for two", "dinner"])(
  "%j is enough to act on",
  (text) => {
    expect(whatIsUnclear(text, start)).toBeNull();
  },
);

test("a limit is something to search for", () => {
  expect(whatIsUnclear("something good", { ...start, hasLimits: true })).toBeNull();
});

test("a change needs something to change", () => {
  expect(whatIsUnclear("make it two", start)).toBe("nothing_to_change");
  expect(whatIsUnclear("make it 3", start)).toBe("nothing_to_change");
  expect(whatIsUnclear("make it two", { ...start, hasDishes: true })).toBeNull();
});
