import { expect, test } from "vitest";
import { createSpeech } from "../../src/policy/speech.ts";

/** Says the text in pieces of 1 to 5 characters, as a stream does. */
function say(text: string, { mayClaim = false, hasPreview = false } = {}) {
  const speech = createSpeech(() => mayClaim);
  let shown = "";
  for (let at = 0, size = 1; at < text.length; at += size, size = (size % 5) + 1) {
    shown += speech.hear(text.slice(at, at + size));
  }
  shown += speech.pause();
  return { shown, held: speech.end(hasPreview) };
}

test.each([
  "Here are two dosas. The masala dosa is ₹120.",
  "Total is ₹1,200. Delivery takes 30.5 minutes.",
  "Total: ₹1,200.",
  "1. Dosa ₹99.50\n2. Idli ₹60\n\nBoth are veg.",
  "आपका डोसा ₹120 का है। 30 मिनट लगेंगे।",
  "Your order is not placed yet.",
  "Say yes and your order will be placed.",
])("%j comes through unchanged", (text) => {
  expect(say(text)).toEqual({ shown: text, held: "" });
});

const CLAIMS = [
  "Your order is placed!",
  "I've ordered it",
  "I’ve placed it.",
  "ऑर्डर हो गया",
  "ऑर्डर कर दिया है।",
  "Order placed.",
  "**Order placed!**",
  "I have now cancelled your order.",
  "Aapka order ho gaya hai.",
];

test.each(CLAIMS)("the false claim %j is dropped", (claim) => {
  expect(say(`Sure. ${claim}`)).toEqual({ shown: "Sure. ", held: "" });
});

test.each(CLAIMS)("%j is said when it happened", (claim) => {
  expect(say(claim, { mayClaim: true }).shown).toBe(claim);
});

const asked = "Found it. Shall I add it? It is ₹120.";

test("a question and what follows it wait until the end", () => {
  expect(say(asked)).toEqual({ shown: "Found it. ", held: "Shall I add it? It is ₹120." });
});

test("a preview drops the questions but not the rest", () => {
  expect(say(asked, { hasPreview: true })).toEqual({ shown: "Found it. ", held: "It is ₹120." });
});

// These all announce a result that did not happen, in words the rule does not list.
test.each([
  "Your order has been successfully placed.",
  "We've placed your order.",
  "Great, I've gone ahead and placed it.",
  "Your order #12 is confirmed.",
  "Your dosa is ordered.",
  "Cancel kar diya.",
  "आपका ऑर्डर रद्द कर दिया गया है।",
])("the false claim %j is dropped", (claim) => {
  expect(say(claim).shown).toBe("");
});

// "When it is confirmed" describes what will happen, and is lost.
test("a sentence about what happens after confirming is kept", () => {
  const text = "Once it is confirmed, it takes 30 minutes.";
  expect(say(text).shown).toBe(text);
});
