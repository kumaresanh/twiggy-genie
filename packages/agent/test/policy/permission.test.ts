import { expect, test } from "vitest";
import {
  asksToCancel,
  mayCancel,
  mayRemoveDish,
  mayReplaceCart,
} from "../../src/policy/permission.ts";

test.each([
  "cancel my order",
  "mera order रद्द कर दो",
  "can you cancel it",
  "cancel it please",
  "order cancel kardo",
  "ऑर्डर कैंसल कर दो",
  "call it off",
  "no, cancel it",
])("%j allows cancelling", (text) => {
  expect(asksToCancel(text)).toBe(true);
  expect(mayCancel(text, false)).toBe(true);
});

test.each([
  "don't cancel it",
  "please do not cancel",
  "cancel mat karo",
  "cancel nahi karna",
  "रद्द मत करो",
  "कैंसल नहीं करना",
  "I'm not going to cancel",
  "can I cancel?",
  "what happens if I cancel?",
])("%j does not allow cancelling, even after Genie asked which order", (text) => {
  expect(mayCancel(text, false)).toBe(false);
  expect(mayCancel(text, true)).toBe(false);
});

test.each(["the dosa one", "the first one", "dosa wala"])(
  "%j allows cancelling only as the answer to which order",
  (text) => {
    expect(mayCancel(text, true)).toBe(true);
    expect(mayCancel(text, false)).toBe(false);
  },
);

test.each(["no", "nahi", "never mind", "leave it", "rehne do", "stop", "wait"])(
  "%j after Genie asked which order cancels nothing",
  (text) => {
    expect(mayCancel(text, true)).toBe(false);
  },
);

test("a long message is a new request, not the answer to which order", () => {
  expect(mayCancel("show me some good biryani places near my office please", true)).toBe(false);
});

// Hinglish and English refusals that put the negation where the rule does not look.
test.each(["mat cancel karo", "cancel karna mat", "i won't cancel", "don't call it off"])(
  "%j does not allow cancelling",
  (text) => {
    expect(mayCancel(text, false)).toBe(false);
  },
);

// Questions about a cancellation are read as requests to cancel.
test.each([
  "why was my order cancelled?",
  "did you cancel it?",
  "is it cancelled?",
  "what is the cancellation fee?",
  "should I cancel?",
  "how to cancel",
])("the question %j does not allow cancelling", (text) => {
  expect(mayCancel(text, false)).toBe(false);
});

// Removing one dish is not cancelling an order.
test("removing a dish from the cart does not allow cancelling an order", () => {
  expect(mayCancel("cancel the coke from my cart", false)).toBe(false);
});

// Any short message that is not a plain no counts as naming the order.
test.each(["keep it", "none", "कुछ नहीं", "where is my order?"])(
  "%j after Genie asked which order cancels nothing",
  (text) => {
    expect(mayCancel(text, true)).toBe(false);
  },
);

test.each(["replace it", "clear my cart", "start over", "cart hata do", "badal do"])(
  "%j allows emptying the cart",
  (text) => {
    expect(mayReplaceCart(text, false)).toBe(true);
  },
);

test.each(["don't replace", "keep it, don't clear", "mat hatao", "yes?", "no", "add a coke"])(
  "%j does not allow emptying the cart",
  (text) => {
    expect(mayReplaceCart(text, false)).toBe(false);
    expect(mayReplaceCart(text, true)).toBe(false);
  },
);

test.each(["yes", "haan", "ok"])("%j allows it only after Genie offered to", (text) => {
  expect(mayReplaceCart(text, true)).toBe(true);
  expect(mayReplaceCart(text, false)).toBe(false);
});

// A single word such as "clear", "new order" or "instead" is enough, whatever the sentence means.
test.each([
  "veg clear soup",
  "where is my new order",
  "paneer instead of chicken",
  "what happens if I clear the cart?",
])("%j does not allow emptying the cart", (text) => {
  expect(mayReplaceCart(text, false)).toBe(false);
});

test.each([
  "Swap the paneer for something less spicy",
  "make that a veg biryani",
  "make it a dosa",
  "replace the rice",
  "idli instead",
  "change my dosa",
  "remove it",
  "dosa hata do",
  "badal do",
  "paneer ki jagah rice",
  "डोसा हटा दो",
])("%j allows removing a dish", (text) => {
  expect(mayRemoveDish(text, "")).toBe(true);
});

test.each([
  "add a coke",
  "don't swap it",
  "should I remove it?",
  "no change",
  "make it two",
  "change the quantity",
  "swap mat karo",
  "yes",
])("%j does not allow removal", (text) => {
  expect(mayRemoveDish(text, "I can swap it. Want a drink?")).toBe(false);
});
