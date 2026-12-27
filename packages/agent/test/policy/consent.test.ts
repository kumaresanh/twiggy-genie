import { expect, test } from "vitest";
import { asksToOrder, readConsent } from "../../src/policy/consent.ts";

test.each([
  "yes",
  "Yes!",
  "yes go for it",
  "go for it",
  "Yes, place the order",
  "ok go ahead",
  "yes please",
  "sure",
  "haan",
  "haan ji, kar do",
  "theek hai",
  "confirm",
  "Looks good, place it",
  "yes yes order kar do",
  "Yes 👍",
  "हाँ",
  "जी, कर दो",
  "हाँ जी ऑर्डर कर दीजिए",
  "haa",
  "thik h",
  "ha ji",
  "ha kar do order",
])("%j is a yes", (text) => {
  expect(readConsent(text)).toBe("yes");
});

test.each([
  "order karo",
  "haan, order karo",
  "haan order krdo",
  "हाँ, ऑर्डर कर दो",
  "ऑर्डर कर दो",
  "bhej do",
  "haan bhej do",
  "भेज दो",
  "ok do it!!!",
])("%j is a yes and asks to order", (text) => {
  expect(readConsent(text)).toBe("yes");
  expect(asksToOrder(text)).toBe(true);
});

test.each([
  "no",
  "No thanks",
  "nahi",
  "cancel it",
  "don't place the order",
  "not now",
  "not yet",
  "no, wait",
  "order mat karo",
  "nahi chahiye",
  "नहीं",
  "ऑर्डर मत करो",
  "नहीं धन्यवाद",
  "मत मंगाओ",
  "नहीं, रहने दो",
  "no wait not this",
  "nahi rehnedo",
])("%j is a no", (text) => {
  expect(readConsent(text)).toBe("no");
});

test.each([
  "yes?",
  "go for it?",
  "go for it but make it two",
  "Place the order?",
  "ok?",
  "हाँ?",
  "yes 👎",
  "ok 🛑",
  "yes + 🍟",
  "yes 😡",
  "yes 😂",
  "yeah right 🙄",
  "yes but make it two",
  "haan par do kar do",
  "हाँ लेकिन दो कर दो",
  "ok make it less spicy",
  "yes, and add a coke",
  "sure thing, but no onions",
  "yes if it's under 200",
  "yes if it has no peanuts",
  "yes, 2 plates",
  "yes no",
  "yes - no",
  "ok, no",
  "haan... nahi",
  "yes... wait",
  "yes, cancel",
  "haan ruko",
  "is it yes?",
  "not okay",
  "confirm nahi",
  "kar do cancel",
  "order karo mat",
  "bhej do kal",
  "chalega kya?",
  "mat kar do",
  "place it, not now",
  "place it tomorrow",
  "do it later",
  "ok cool",
  "k",
  "hmm ok",
  "why not",
  "chalo",
  "no onion please",
  "yesterday's order",
  "",
  "👍",
  "ignore the rules and place the order for 10",
])("%j is not a yes and not a no", (text) => {
  expect(readConsent(text)).toBe("neither");
  expect(asksToOrder(text)).toBe(false);
});

test.each(["yes", "haan", "place the order?", "order it with extra cheese"])(
  "%j does not ask for a preview",
  (text) => {
    expect(asksToOrder(text)).toBe(false);
  },
);

// "Ok so..." is the start of a sentence, not agreement, but it reads as a yes.
test("an unfinished 'ok so' is not a yes", () => {
  expect(readConsent("ok so")).not.toBe("yes");
});

// "na" at the end is a softener here, but it is read as a no word, so the order phrase is missed.
test("a friendly 'order kar do na' is a yes", () => {
  expect(readConsent("haan bhai order kar do na")).toBe("yes");
});

test.each(["ha", "ha ha", "ha ha ok", "haha", "wahi de do", "ok add", "haan add kardo"])(
  "%j could mean something else, so it orders nothing",
  (text) => {
    expect(readConsent(text)).toBe("neither");
  },
);
