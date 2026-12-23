import { expect, test } from "vitest";
import { whatIsUnclear } from "../../src/policy/clarify.ts";

const start = { earlier: [], hasLimits: false, hasDishes: false };

test.each([
  "I'm hungry",
  "I’m hungry",
  "order something nice",
  "kuch accha khana hai",
  "Hi Genie",
  "🍕",
  "मुझे भूख लगी है",
  "कुछ अच्छा खिलाओ",
])("%j needs a question first", (text) => {
  expect(whatIsUnclear(text, start)).toBe("vague");
});

test.each(["order a masala dosa", "something spicy", "chinese for two", "dinner"])(
  "%j is enough to act on",
  (text) => {
    expect(whatIsUnclear(text, start)).toBeNull();
  },
);

test.each([
  "make it two",
  "make it 3",
  "can you make it two",
  "make it six",
  "add one more",
  "add the second one",
  "इसे दो कर दो",
])("%j needs something to change", (text) => {
  expect(whatIsUnclear(text, start)).toBe("nothing_to_change");
  expect(whatIsUnclear(text, { ...start, hasDishes: true })).toBeNull();
});

test("a limit is something to search for", () => {
  expect(whatIsUnclear("something good", { ...start, hasLimits: true })).toBeNull();
});

test("a greeting earlier in the chat does not stop the question", () => {
  expect(whatIsUnclear("I'm hungry", { ...start, earlier: ["hi", "good morning"] })).toBe("vague");
});

test.each(["I'm hungry", "make it two"])("%j is not asked about once a chat is going", (text) => {
  expect(whatIsUnclear(text, { ...start, earlier: ["show me dosas"] })).toBeNull();
});

test("an allergy that could not be read is asked about at any point", () => {
  const later = { earlier: ["show me dosas"], hasLimits: true, hasDishes: true };
  expect(whatIsUnclear("I have a bad allergy", later)).toBe("which_allergy");
});

test.each(["I am allergic to pnuts", "no garlic, I also have a food allergy"])(
  "%j still needs clarification",
  (text) => {
    expect(whatIsUnclear(text, start)).toBe("which_allergy");
  },
);
